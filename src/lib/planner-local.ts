import { DatabaseState, PlanOptions, StudyBlock, StudyPlan, Task } from "./types";
import {
  addDays,
  daysUntil,
  isWeekend,
  minutesToHHMM,
  todayKey,
  uid,
} from "./utils";
import { computePriority } from "./scoring";

function buildFocusTip(task: Task, blockIndex: number, totalBlocks: number): string {
  if (task.type === "exam") {
    return blockIndex === 0
      ? "Active recall first: summarize key concepts without peeking at notes."
      : blockIndex === totalBlocks - 1
      ? "Simulate exam pressure with 2–3 timed practice problems."
      : "Drill weak spots and verify edge cases on paper.";
  }
  if (task.type === "project") {
    return blockIndex === 0
      ? "Define the smallest working milestone before writing code or prose."
      : "Test one module end-to-end and commit clean notes before stopping.";
  }
  if (task.type === "lab") {
    return "Reproduce baseline behavior first, then debug incrementally.";
  }
  if (task.type === "reading") {
    return "Skim headings first, then write 3 bullet takeaways in your own words.";
  }
  if (task.type === "revision") {
    return "Use spaced recall: turn headings into questions and answer aloud.";
  }
  return blockIndex === totalBlocks - 1
    ? "Final pass: verify formatting, edge cases, and submission checklist."
    : "Work in focused bursts; park unrelated doubts on a scratchpad.";
}

export function generateLocalStudyPlan(
  state: DatabaseState,
  options: PlanOptions = {}
): StudyPlan {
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
  const activeTasks = state.tasks
    .filter((t) => t.status !== "completed")
    .map((t) => ({
      task: t,
      remainingMinutes: Math.max(30, Math.round((t.estimatedHours - t.actualHours) * 60)),
      score: computePriority(t).score,
      dueOffset: Math.max(0, daysUntil(t.dueDate)),
      scheduledBlocks: 0,
    }))
    .sort((a, b) => {
      if (a.dueOffset !== b.dueOffset) return a.dueOffset - b.dueOffset;
      return b.score - a.score;
    });

  const blocks: StudyBlock[] = [];
  const warnings: string[] = [];
  const remainingMap = new Map<string, number>();
  for (const item of activeTasks) {
    remainingMap.set(item.task.id, item.remainingMinutes);
  }

  // Track total blocks per task for tips
  const expectedBlocksCount = new Map<string, number>();
  for (const item of activeTasks) {
    expectedBlocksCount.set(item.task.id, Math.max(1, Math.ceil(item.remainingMinutes / 60)));
  }

  // Check overlapping deadlines
  const byDate = new Map<string, Task[]>();
  for (const item of activeTasks) {
    const d = item.task.dueDate;
    byDate.set(d, [...(byDate.get(d) ?? []), item.task]);
  }
  for (const [dateKey, list] of byDate.entries()) {
    if (list.length >= 2 && daysUntil(dateKey) >= 0 && daysUntil(dateKey) <= daysAhead) {
      warnings.push(
        `${list.length} deadlines overlap on ${dateKey} (${list.map((t) => t.type).join(", ")}). Study blocks were front-loaded.`
      );
    }
  }

  // Detect overdue tasks
  const overdue = activeTasks.filter((i) => daysUntil(i.task.dueDate) < 0);
  if (overdue.length > 0) {
    warnings.push(
      `${overdue.length} overdue task${overdue.length > 1 ? "s" : ""} prioritized into today's earliest slots.`
    );
  }

  // Fill each day with smart interleaved blocks (45–90 min chunks)
  for (let d = 0; d < daysAhead; d++) {
    const dateKey = addDays(startDate, d);
    const dayCapacityMin = Math.round((isWeekend(dateKey) ? weekendHours : dailyHours) * 60);
    let usedMin = 0;
    let cursorMin = startHour * 60;
    let lastSubjectId = "";

    while (usedMin + 30 <= dayCapacityMin) {
      const candidates = activeTasks.filter((item) => (remainingMap.get(item.task.id) ?? 0) >= 30);
      if (candidates.length === 0) break;

      // Prefer due soonest, not exceeding deadline, and interleave different subjects
      const eligible = candidates.sort((a, b) => {
        const aUrgent = a.dueOffset <= d + 1 ? 1 : 0;
        const bUrgent = b.dueOffset <= d + 1 ? 1 : 0;
        if (aUrgent !== bUrgent) return bUrgent - aUrgent;

        const aSameSub = a.task.subjectId === lastSubjectId ? 1 : 0;
        const bSameSub = b.task.subjectId === lastSubjectId ? 1 : 0;
        if (aSameSub !== bSameSub) return aSameSub - bSameSub;

        if (d === 0 && a.task.difficulty !== b.task.difficulty) {
          // Slightly favor harder tasks earlier in the day
          if (cursorMin < 13 * 60) return b.task.difficulty - a.task.difficulty;
        }

        if (Math.abs(a.dueOffset - b.dueOffset) >= 2) return a.dueOffset - b.dueOffset;
        return b.score - a.score;
      });

      const chosen = eligible[0];
      const rem = remainingMap.get(chosen.task.id) ?? 0;
      const room = dayCapacityMin - usedMin;

      // Ideal focus chunk: 60–90 min for exams/projects, 45–60 min for others
      const preferredChunk = chosen.task.type === "exam" || chosen.task.type === "project" ? 75 : 60;
      let chunk = Math.min(rem, room, preferredChunk);
      if (chunk > 60 && rem - chunk > 0 && rem - chunk < 30) {
        chunk = Math.min(room, rem);
      }
      if (chunk < 30) break;

      // Round nicely to 15-min increments when possible
      if (chunk > 30 && chunk % 15 !== 0) {
        chunk = Math.floor(chunk / 15) * 15;
      }

      const startTime = minutesToHHMM(cursorMin);
      const endTime = minutesToHHMM(cursorMin + chunk);
      const blockIdx = chosen.scheduledBlocks;
      const totalExp = expectedBlocksCount.get(chosen.task.id) ?? 1;

      blocks.push({
        id: uid("blk"),
        taskId: chosen.task.id,
        subjectId: chosen.task.subjectId,
        title: chosen.task.title,
        type: chosen.task.type,
        date: dateKey,
        startTime,
        endTime,
        durationMinutes: chunk,
        completed: false,
        focusTip: buildFocusTip(chosen.task, blockIdx, totalExp),
      });

      remainingMap.set(chosen.task.id, rem - chunk);
      chosen.scheduledBlocks += 1;
      lastSubjectId = chosen.task.subjectId;
      usedMin += chunk + breakMinutes;
      cursorMin += chunk + breakMinutes;
    }
  }

  // Check for unscheduled overflow or tasks scheduled past deadline
  let overflowMin = 0;
  for (const item of activeTasks) {
    const left = remainingMap.get(item.task.id) ?? 0;
    if (left >= 30) overflowMin += left;
  }
  if (overflowMin > 0) {
    warnings.push(
      `Capacity overload: ~${(overflowMin / 60).toFixed(1)}h of work did not fit in this ${daysAhead}-day window. Consider increasing daily study hours or trimming low-priority tasks.`
    );
  }

  const lateTasks = activeTasks.filter((item) => {
    const taskBlocks = blocks.filter((b) => b.taskId === item.task.id);
    if (taskBlocks.length === 0) return false;
    const latestDate = taskBlocks[taskBlocks.length - 1].date;
    return latestDate > item.task.dueDate;
  });
  if (lateTasks.length > 0) {
    warnings.push(
      `${lateTasks.length} task${lateTasks.length > 1 ? "s extend" : " extends"} past due date under your current ${dailyHours}h/day cap.`
    );
  }

  const totalMinutes = blocks.reduce((acc, b) => acc + b.durationMinutes, 0);
  const totalPlannedHours = Math.round((totalMinutes / 60) * 10) / 10;
  const activeTaskCount = activeTasks.length;

  const summary =
    blocks.length === 0
      ? "All active tasks are complete! Enjoy a breather or add upcoming exams and assignments."
      : `Built a balanced ${daysAhead}-day schedule covering ${blocks.length} focused blocks (${totalPlannedHours}h total) across ${activeTaskCount} active tasks. High-stakes exams and tight deadlines are front-loaded with subject interleaving to prevent burnout.`;

  return {
    id: uid("plan"),
    generatedAt: new Date().toISOString(),
    engine: "local",
    model: "Cadence Smart Scheduler v1",
    summary,
    warnings,
    totalPlannedHours,
    daysAhead,
    dailyHours,
    weekendHours,
    startHour,
    blocks,
  };
}
