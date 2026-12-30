import { z } from "zod";
import {
  CoachResponse,
  DatabaseState,
  PlanOptions,
  StudyBlock,
  StudyPlan,
  TaskEstimateResult,
  TaskPriority,
  TaskType,
} from "./types";
import { generateLocalStudyPlan } from "./planner-local";
import { addDays, daysUntil, todayKey, uid } from "./utils";
import { computePriority } from "./scoring";

function getGeminiModel(): string {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash";
}

async function callGeminiJSON<T>(prompt: string, schema: z.ZodType<T>): Promise<T | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = getGeminiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      console.warn(`[Cadence AI] Gemini returned HTTP ${res.status}; falling back to local engine.`);
      return null;
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "");
    const parsed = JSON.parse(cleaned);
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      console.warn("[Cadence AI] Gemini JSON failed schema validation; falling back to local engine.");
      return null;
    }
    return validated.data;
  } catch (err) {
    const reason = err instanceof Error ? err.name : "UnknownError";
    console.warn(`[Cadence AI] Gemini request failed (${reason}); falling back to local engine.`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const geminiPlanSchema = z.object({
  summary: z.string().min(10),
  warnings: z.array(z.string()).default([]),
  blocks: z
    .array(
      z.object({
        taskId: z.string(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        durationMinutes: z.number().min(20).max(180),
        focusTip: z.string().min(4),
      })
    )
    .min(1),
});

export async function generateStudyPlanWithAI(
  state: DatabaseState,
  options: PlanOptions = {}
): Promise<StudyPlan> {
  const activeTasks = state.tasks.filter((t) => t.status !== "completed");
  if (activeTasks.length === 0 || !process.env.GEMINI_API_KEY) {
    return generateLocalStudyPlan(state, options);
  }

  const daysAhead = Math.min(14, Math.max(1, options.daysAhead ?? 7));
  const dailyHours = Math.min(12, Math.max(1, options.dailyHours ?? state.preferences.dailyStudyHours));
  const weekendHours = Math.min(
    14,
    Math.max(1, options.weekendHours ?? state.preferences.weekendStudyHours)
  );
  const startHour = Math.min(20, Math.max(5, options.startHour ?? state.preferences.preferredStartHour));
  const breakMinutes = Math.min(
    30,
    Math.max(0, options.breakMinutes ?? state.preferences.breakBetweenBlocksMinutes)
  );

  const startDate = todayKey();
  const endDate = addDays(startDate, daysAhead - 1);
  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const taskMap = new Map(activeTasks.map((t) => [t.id, t]));

  const taskSummary = activeTasks.map((t) => ({
    id: t.id,
    title: t.title,
    subject: subjectMap.get(t.subjectId)?.code ?? t.subjectId,
    type: t.type,
    priority: t.priority,
    dueDate: t.dueDate,
    daysUntilDue: daysUntil(t.dueDate),
    remainingHours: Math.max(0.5, Math.round((t.estimatedHours - t.actualHours) * 10) / 10),
    difficulty: t.difficulty,
    weightPercent: t.weightPercent ?? null,
    aiPriorityScore: computePriority(t).score,
  }));

  const prompt = `You are an expert academic study planner. Build an optimal, realistic, burnout-free study schedule.

Planning window: ${startDate} to ${endDate} (${daysAhead} days).
Weekday capacity: ${dailyHours} hours/day. Weekend capacity: ${weekendHours} hours/day.
Preferred start time: ${String(startHour).padStart(2, "0")}:00. Break between blocks: ${breakMinutes} minutes.
${options.focusGoal ? `Student's specific goal: ${options.focusGoal}` : ""}

Active tasks (JSON):
${JSON.stringify(taskSummary, null, 2)}

Rules:
- Use ONLY valid taskId values from the list above.
- Keep each study block between 45 and 90 minutes (never schedule giant marathon blocks).
- Prioritize overdue tasks, exams, high weightPercent, and imminent deadlines BEFORE their dueDate.
- Interleave different subjects within a day to reduce cognitive fatigue.
- Never exceed daily capacity on any day.
- Flag overlapping deadlines, overload, or tight timelines in "warnings".
- Give a crisp, specific, actionable "focusTip" for every block.

Return strictly valid JSON with this exact shape:
{
  "summary": "2-3 sentence overview of the plan strategy",
  "warnings": ["optional warning string"],
  "blocks": [
    {
      "taskId": "exact task id",
      "date": "YYYY-MM-DD",
      "startTime": "HH:MM",
      "endTime": "HH:MM",
      "durationMinutes": 60,
      "focusTip": "short practical tip"
    }
  ]
}`;

  const aiResult = await callGeminiJSON(prompt, geminiPlanSchema);
  if (!aiResult) {
    return generateLocalStudyPlan(state, options);
  }

  const validBlocks: StudyBlock[] = aiResult.blocks
    .filter((b) => taskMap.has(b.taskId) && b.date >= startDate && b.date <= endDate)
    .map((b) => {
      const task = taskMap.get(b.taskId)!;
      return {
        id: uid("blk"),
        taskId: task.id,
        subjectId: task.subjectId,
        title: task.title,
        type: task.type,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        durationMinutes: Math.round(b.durationMinutes),
        completed: false,
        focusTip: b.focusTip,
      };
    })
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

  if (validBlocks.length === 0) {
    return generateLocalStudyPlan(state, options);
  }

  const totalMinutes = validBlocks.reduce((acc, b) => acc + b.durationMinutes, 0);

  return {
    id: uid("plan"),
    generatedAt: new Date().toISOString(),
    engine: "gemini",
    model: getGeminiModel(),
    summary: aiResult.summary,
    warnings: aiResult.warnings ?? [],
    totalPlannedHours: Math.round((totalMinutes / 60) * 10) / 10,
    daysAhead,
    dailyHours,
    weekendHours,
    startHour,
    blocks: validBlocks,
  };
}

const estimateSchema = z.object({
  estimatedHours: z.number().min(0.5).max(40),
  difficulty: z.number().min(1).max(5),
  priority: z.enum(["low", "medium", "high", "critical"]),
  suggestedSubtasks: z.array(z.string()).max(5),
  rationale: z.string(),
});

function estimateLocally(input: {
  title: string;
  type: TaskType;
  dueDate: string;
  notes?: string;
}): TaskEstimateResult {
  const days = daysUntil(input.dueDate);
  const titleLower = `${input.title} ${input.notes ?? ""}`.toLowerCase();

  const baseHours: Record<TaskType, number> = {
    exam: 5,
    project: 6,
    assignment: 3,
    lab: 3,
    reading: 1.5,
    revision: 2,
  };
  let est = baseHours[input.type] ?? 2.5;
  if (/final|midterm|capstone|thesis|comprehensive/.test(titleLower)) est += 2.5;
  else if (/quiz|short|summary|chapter/.test(titleLower)) est = Math.max(1, est - 1);
  if (/proof|algorithm|dynamic programming|neural|kernel|distributed/.test(titleLower)) est += 1;

  const difficulty =
    input.type === "exam"
      ? 4
      : input.type === "project"
      ? 4
      : /final|midterm|proof|dynamic|compiler|kernel/.test(titleLower)
      ? 5
      : input.type === "reading"
      ? 2
      : 3;

  let priority: TaskPriority = "medium";
  if (days <= 1 || (days <= 2 && input.type === "exam")) priority = "critical";
  else if (days <= 4 || input.type === "exam" || input.type === "project") priority = "high";
  else if (days >= 10 && input.type === "reading") priority = "low";

  const subtasksByType: Record<TaskType, string[]> = {
    exam: [
      "Audit syllabus topics and flag weak areas",
      "Create active-recall summary sheet",
      "Complete timed past paper / problem set",
    ],
    project: [
      "Break deliverable into core milestones",
      "Build working prototype / first draft",
      "Test, polish, and write final summary",
    ],
    assignment: [
      "Read rubric and list required outputs",
      "Draft full solution with clear workings",
      "Proofread and submit before deadline",
    ],
    lab: [
      "Review lab manual and expected test cases",
      "Implement core logic and run verification",
      "Document results and clean up submission",
    ],
    reading: [
      "Skim headings, diagrams, and summary first",
      "Annotate key definitions and write 3 takeaways",
    ],
    revision: [
      "Recall main ideas from memory before checking notes",
      "Re-solve 2–3 representative problems",
    ],
  };

  return {
    estimatedHours: Math.round(est * 2) / 2,
    difficulty,
    priority,
    suggestedSubtasks: subtasksByType[input.type],
    rationale: `Heuristic estimate based on ${input.type} workload, title complexity, and ${
      days < 0 ? "overdue status" : `${days}d remaining`
    }.`,
    engine: "local",
  };
}

export async function estimateTaskEffortWithAI(input: {
  title: string;
  type: TaskType;
  dueDate: string;
  subjectName?: string;
  notes?: string;
}): Promise<TaskEstimateResult> {
  if (!process.env.GEMINI_API_KEY) {
    return estimateLocally(input);
  }

  const prompt = `Estimate realistic student study effort for this academic task.
Title: ${input.title}
Subject: ${input.subjectName ?? "General"}
Type: ${input.type}
Due date: ${input.dueDate} (${daysUntil(input.dueDate)} days from today)
Notes: ${input.notes || "None"}

Return strictly valid JSON:
{
  "estimatedHours": number (0.5 to 40, step 0.5),
  "difficulty": integer (1 to 5),
  "priority": "low" | "medium" | "high" | "critical",
  "suggestedSubtasks": ["3 concise concrete steps"],
  "rationale": "1 sentence explanation"
}`;

  const result = await callGeminiJSON(prompt, estimateSchema);
  if (!result) return estimateLocally(input);

  return {
    estimatedHours: Math.round(result.estimatedHours * 2) / 2,
    difficulty: Math.round(result.difficulty),
    priority: result.priority,
    suggestedSubtasks: result.suggestedSubtasks,
    rationale: result.rationale,
    engine: "gemini",
  };
}

const coachSchema = z.object({
  answer: z.string(),
  recommendations: z.array(z.string()).max(4),
});

export async function askStudyCoachWithAI(
  question: string,
  state: DatabaseState
): Promise<CoachResponse> {
  const active = state.tasks
    .filter((t) => t.status !== "completed")
    .map((t) => ({
      ...t,
      score: computePriority(t).score,
      days: daysUntil(t.dueDate),
      rem: Math.max(0.25, t.estimatedHours - t.actualHours),
    }))
    .sort((a, b) => b.score - a.score);

  if (process.env.GEMINI_API_KEY) {
    const prompt = `You are Cadence, a calm, pragmatic AI study coach for university students.
Student name: ${state.preferences.studentName}. Daily capacity: ${state.preferences.dailyStudyHours}h/weekday, ${state.preferences.weekendStudyHours}h/weekend.
Current active tasks:
${JSON.stringify(
  active.map((t) => ({
    title: t.title,
    type: t.type,
    dueInDays: t.days,
    remainingHours: Math.round(t.rem * 10) / 10,
    priorityScore: t.score,
    weightPercent: t.weightPercent ?? null,
    difficulty: t.difficulty,
  })),
  null,
  2
)}

Student question: "${question}"

Give concise, actionable, realistic prioritization advice tied directly to their tasks above. Avoid fluff.
Return strictly JSON:
{
  "answer": "2-4 crisp sentences directly answering the question",
  "recommendations": ["2 to 4 concrete bullet actions referencing exact task names"]
}`;

    const ai = await callGeminiJSON(prompt, coachSchema);
    if (ai) {
      return { ...ai, engine: "gemini", model: getGeminiModel() };
    }
  }

  // Context-aware local advisor
  if (active.length === 0) {
    return {
      answer: "Your plate is completely clear right now! Take a break or add upcoming exams and assignments to map out next week.",
      recommendations: ["Add upcoming exams early to spread revision over multiple days."],
      engine: "local",
    };
  }

  const top = active.slice(0, 3);
  const dueSoon = active.filter((t) => t.days <= 3);
  const totalRemSoon = dueSoon.reduce((s, t) => s + t.rem, 0);
  const capacitySoon = state.preferences.dailyStudyHours * 3;
  const overloaded = totalRemSoon > capacitySoon;

  const recs = top.map(
    (t) =>
      `Prioritize "${t.title}" (${t.rem.toFixed(1)}h left, due ${
        t.days < 0 ? `${Math.abs(t.days)}d ago` : t.days === 0 ? "today" : `in ${t.days}d`
      }) — score ${t.score}/100.`
  );
  if (overloaded) {
    recs.push(
      `Defer lower-stakes reading/revision items briefly: next 3 days need ${totalRemSoon.toFixed(
        1
      )}h vs ${capacitySoon}h planned capacity.`
    );
  } else {
    recs.push("Use 25–50 minute focus blocks and switch subjects every 2 blocks to stay sharp.");
  }

  return {
    answer: overloaded
      ? `You have ${totalRemSoon.toFixed(1)}h of work due within 3 days against ~${capacitySoon}h of weekday capacity. Focus strictly on high-weight exams and imminent deadlines first, and finish "${top[0].title}" before starting lower-priority items.`
      : `Your top leverage move right now is "${top[0].title}", followed by "${
          top[1]?.title ?? top[0].title
        }". Your workload is manageable (${totalRemSoon.toFixed(1)}h due in the next 3 days), so stick to steady daily blocks instead of cramming.`,
    recommendations: recs,
    engine: "local",
  };
}
