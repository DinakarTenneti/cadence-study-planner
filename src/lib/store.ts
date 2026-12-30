import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { createSeedState } from "./seed";
import { scoreAllTasks } from "./scoring";
import { generateLocalStudyPlan } from "./planner-local";
import type {
  AiEngine,
  DatabaseState,
  Preferences,
  SessionMode,
  StudyPlan,
  StudySession,
  Subject,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
} from "./types";
import { uid } from "./utils";

// ---------------------------------------------------------------------------
// Row mappers (DB numeric/timestamp -> clean app types)
// ---------------------------------------------------------------------------

function mapSubject(row: typeof schema.subjects.$inferSelect): Subject {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    color: row.color,
    credits: Number(row.credits),
    instructor: row.instructor ?? undefined,
  };
}

function mapTask(row: typeof schema.tasks.$inferSelect): Task {
  return {
    id: row.id,
    title: row.title,
    subjectId: row.subjectId,
    type: row.type as TaskType,
    priority: row.priority as TaskPriority,
    status: row.status as TaskStatus,
    dueDate: row.dueDate,
    estimatedHours: Number(row.estimatedHours),
    actualHours: Number(row.actualHours),
    difficulty: row.difficulty,
    weightPercent: row.weightPercent !== null ? Number(row.weightPercent) : undefined,
    notes: row.notes,
    subtasks: Array.isArray(row.subtasks) ? row.subtasks : [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPlan(row: typeof schema.studyPlans.$inferSelect): StudyPlan {
  return {
    id: row.id,
    generatedAt: row.generatedAt.toISOString(),
    engine: row.engine as AiEngine,
    model: row.model ?? undefined,
    summary: row.summary,
    warnings: Array.isArray(row.warnings) ? row.warnings : [],
    totalPlannedHours: Number(row.totalPlannedHours),
    daysAhead: row.daysAhead,
    dailyHours: Number(row.dailyHours),
    weekendHours: Number(row.weekendHours),
    startHour: row.startHour,
    blocks: Array.isArray(row.blocks) ? row.blocks : [],
  };
}

function mapSession(row: typeof schema.studySessions.$inferSelect): StudySession {
  return {
    id: row.id,
    taskId: row.taskId ?? undefined,
    subjectId: row.subjectId ?? undefined,
    title: row.title,
    durationMinutes: row.durationMinutes,
    mode: row.mode as SessionMode,
    completedAt: row.completedAt.toISOString(),
    notes: row.notes ?? undefined,
  };
}

function mapPreferences(row: typeof schema.preferences.$inferSelect): Preferences {
  return {
    studentName: row.studentName,
    semester: row.semester,
    dailyStudyHours: Number(row.dailyStudyHours),
    weekendStudyHours: Number(row.weekendStudyHours),
    preferredStartHour: row.preferredStartHour,
    focusMinutes: row.focusMinutes,
    shortBreakMinutes: row.shortBreakMinutes,
    longBreakMinutes: row.longBreakMinutes,
    breakBetweenBlocksMinutes: row.breakBetweenBlocksMinutes,
  };
}

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------

export async function getPreferencesForUser(
  userId: string,
  fallbackName = "Student"
): Promise<Preferences> {
  const db = getDb();
  const existing = await db
    .select()
    .from(schema.preferences)
    .where(eq(schema.preferences.userId, userId))
    .limit(1);

  if (existing[0]) return mapPreferences(existing[0]);

  // First login for this student: create isolated default preferences row
  await db
    .insert(schema.preferences)
    .values({
      userId,
      studentName: fallbackName,
    })
    .onConflictDoNothing();

  const created = await db
    .select()
    .from(schema.preferences)
    .where(eq(schema.preferences.userId, userId))
    .limit(1);

  if (created[0]) return mapPreferences(created[0]);

  return {
    studentName: fallbackName,
    semester: "Spring 2027",
    dailyStudyHours: 4,
    weekendStudyHours: 6,
    preferredStartHour: 9,
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    breakBetweenBlocksMinutes: 10,
  };
}

export async function updatePreferencesForUser(
  userId: string,
  partial: Partial<Preferences>,
  fallbackName = "Student"
): Promise<Preferences> {
  const db = getDb();
  const current = await getPreferencesForUser(userId, fallbackName);
  const next = { ...current, ...partial };

  await db
    .insert(schema.preferences)
    .values({
      userId,
      studentName: next.studentName,
      semester: next.semester,
      dailyStudyHours: String(next.dailyStudyHours),
      weekendStudyHours: String(next.weekendStudyHours),
      preferredStartHour: next.preferredStartHour,
      focusMinutes: next.focusMinutes,
      shortBreakMinutes: next.shortBreakMinutes,
      longBreakMinutes: next.longBreakMinutes,
      breakBetweenBlocksMinutes: next.breakBetweenBlocksMinutes,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.preferences.userId,
      set: {
        studentName: next.studentName,
        semester: next.semester,
        dailyStudyHours: String(next.dailyStudyHours),
        weekendStudyHours: String(next.weekendStudyHours),
        preferredStartHour: next.preferredStartHour,
        focusMinutes: next.focusMinutes,
        shortBreakMinutes: next.shortBreakMinutes,
        longBreakMinutes: next.longBreakMinutes,
        breakBetweenBlocksMinutes: next.breakBetweenBlocksMinutes,
        updatedAt: new Date(),
      },
    });

  return next;
}

// ---------------------------------------------------------------------------
// Subjects (strictly user-scoped)
// ---------------------------------------------------------------------------

export async function listSubjects(userId: string): Promise<Subject[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.subjects)
    .where(eq(schema.subjects.userId, userId))
    .orderBy(schema.subjects.createdAt);
  return rows.map(mapSubject);
}

export async function subjectBelongsToUser(userId: string, subjectId: string): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ id: schema.subjects.id })
    .from(schema.subjects)
    .where(and(eq(schema.subjects.id, subjectId), eq(schema.subjects.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function createSubjectForUser(
  userId: string,
  input: Omit<Subject, "id">
): Promise<{ subject: Subject; subjects: Subject[] }> {
  const db = getDb();
  const id = uid("sub");
  const [inserted] = await db
    .insert(schema.subjects)
    .values({
      id,
      userId,
      name: input.name,
      code: input.code,
      color: input.color,
      credits: String(input.credits),
      instructor: input.instructor ?? null,
    })
    .returning();

  const subjects = await listSubjects(userId);
  return { subject: mapSubject(inserted), subjects };
}

export async function updateSubjectForUser(
  userId: string,
  id: string,
  partial: Partial<Omit<Subject, "id">>
): Promise<Subject[] | null> {
  const db = getDb();
  const patch: Partial<typeof schema.subjects.$inferInsert> = {};
  if (partial.name !== undefined) patch.name = partial.name;
  if (partial.code !== undefined) patch.code = partial.code;
  if (partial.color !== undefined) patch.color = partial.color;
  if (partial.credits !== undefined) patch.credits = String(partial.credits);
  if (partial.instructor !== undefined) patch.instructor = partial.instructor ?? null;

  const updated = await db
    .update(schema.subjects)
    .set(patch)
    .where(and(eq(schema.subjects.id, id), eq(schema.subjects.userId, userId)))
    .returning({ id: schema.subjects.id });

  if (updated.length === 0) return null;
  return listSubjects(userId);
}

export async function deleteSubjectForUser(userId: string, id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(schema.subjects)
    .where(and(eq(schema.subjects.id, id), eq(schema.subjects.userId, userId)))
    .returning({ id: schema.subjects.id });

  if (deleted.length === 0) return false;

  // Strip blocks referencing deleted subject from the latest study plan
  const plan = await getLatestPlan(userId);
  if (plan) {
    const filteredBlocks = plan.blocks.filter((b) => b.subjectId !== id);
    if (filteredBlocks.length !== plan.blocks.length) {
      const totalMin = filteredBlocks.reduce((acc, b) => acc + b.durationMinutes, 0);
      await db
        .update(schema.studyPlans)
        .set({
          blocks: filteredBlocks,
          totalPlannedHours: String(Math.round((totalMin / 60) * 10) / 10),
        })
        .where(and(eq(schema.studyPlans.id, plan.id), eq(schema.studyPlans.userId, userId)));
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Tasks (strictly user-scoped + ownership checked on subjectId)
// ---------------------------------------------------------------------------

export async function listTasks(userId: string): Promise<Task[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.userId, userId))
    .orderBy(desc(schema.tasks.createdAt));
  return scoreAllTasks(rows.map(mapTask));
}

export async function taskBelongsToUser(userId: string, taskId: string): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ id: schema.tasks.id })
    .from(schema.tasks)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function createTaskForUser(
  userId: string,
  input: Omit<Task, "id" | "createdAt" | "updatedAt" | "aiPriorityScore" | "aiRationale">
): Promise<{ task: Task; tasks: Task[] } | null> {
  const ownsSubject = await subjectBelongsToUser(userId, input.subjectId);
  if (!ownsSubject) return null;

  const db = getDb();
  const id = uid("task");
  const now = new Date();
  await db.insert(schema.tasks).values({
    id,
    userId,
    title: input.title,
    subjectId: input.subjectId,
    type: input.type,
    priority: input.priority,
    status: input.status,
    dueDate: input.dueDate,
    estimatedHours: String(input.estimatedHours),
    actualHours: String(input.actualHours),
    difficulty: input.difficulty,
    weightPercent: input.weightPercent !== undefined ? String(input.weightPercent) : null,
    notes: input.notes,
    subtasks: input.subtasks.map((st) => ({
      id: st.id || uid("st"),
      title: st.title,
      done: st.done,
    })),
    createdAt: now,
    updatedAt: now,
  });

  const tasks = await listTasks(userId);
  const saved = tasks.find((t) => t.id === id);
  if (!saved) return null;
  return { task: saved, tasks };
}

export async function updateTaskForUser(
  userId: string,
  id: string,
  partial: Partial<
    Omit<Task, "id" | "createdAt" | "updatedAt" | "aiPriorityScore" | "aiRationale" | "weightPercent">
  > & { weightPercent?: number | null }
): Promise<{ task: Task; tasks: Task[] } | "not_found" | "invalid_subject"> {
  if (partial.subjectId !== undefined) {
    const ownsSubject = await subjectBelongsToUser(userId, partial.subjectId);
    if (!ownsSubject) return "invalid_subject";
  }

  const db = getDb();
  const patch: Partial<typeof schema.tasks.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (partial.title !== undefined) patch.title = partial.title;
  if (partial.subjectId !== undefined) patch.subjectId = partial.subjectId;
  if (partial.type !== undefined) patch.type = partial.type;
  if (partial.priority !== undefined) patch.priority = partial.priority;
  if (partial.status !== undefined) patch.status = partial.status;
  if (partial.dueDate !== undefined) patch.dueDate = partial.dueDate;
  if (partial.estimatedHours !== undefined) patch.estimatedHours = String(partial.estimatedHours);
  if (partial.actualHours !== undefined) patch.actualHours = String(partial.actualHours);
  if (partial.difficulty !== undefined) patch.difficulty = partial.difficulty;
  if (partial.weightPercent === null) patch.weightPercent = null;
  else if (partial.weightPercent !== undefined) patch.weightPercent = String(partial.weightPercent);
  if (partial.notes !== undefined) patch.notes = partial.notes;
  if (partial.subtasks !== undefined) {
    patch.subtasks = partial.subtasks.map((st) => ({
      id: st.id || uid("st"),
      title: st.title,
      done: st.done,
    }));
  }

  const updated = await db
    .update(schema.tasks)
    .set(patch)
    .where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId)))
    .returning({ id: schema.tasks.id });

  if (updated.length === 0) return "not_found";

  const tasks = await listTasks(userId);
  const task = tasks.find((t) => t.id === id);
  if (!task) return "not_found";
  return { task, tasks };
}

export async function deleteTaskForUser(userId: string, id: string): Promise<Task[] | null> {
  const db = getDb();
  const deleted = await db
    .delete(schema.tasks)
    .where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId)))
    .returning({ id: schema.tasks.id });

  if (deleted.length === 0) return null;
  return listTasks(userId);
}

// ---------------------------------------------------------------------------
// Study Plans (strictly user-scoped)
// ---------------------------------------------------------------------------

export async function getLatestPlan(userId: string): Promise<StudyPlan | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.studyPlans)
    .where(eq(schema.studyPlans.userId, userId))
    .orderBy(desc(schema.studyPlans.generatedAt))
    .limit(1);
  return rows[0] ? mapPlan(rows[0]) : null;
}

export async function savePlanForUser(userId: string, plan: StudyPlan): Promise<StudyPlan> {
  const db = getDb();
  // Replace previous active plan for this user only
  await db.delete(schema.studyPlans).where(eq(schema.studyPlans.userId, userId));

  const [inserted] = await db
    .insert(schema.studyPlans)
    .values({
      id: plan.id,
      userId,
      engine: plan.engine,
      model: plan.model ?? null,
      summary: plan.summary,
      warnings: plan.warnings,
      totalPlannedHours: String(plan.totalPlannedHours),
      daysAhead: plan.daysAhead,
      dailyHours: String(plan.dailyHours),
      weekendHours: String(plan.weekendHours),
      startHour: plan.startHour,
      blocks: plan.blocks,
      generatedAt: new Date(plan.generatedAt),
    })
    .returning();

  return mapPlan(inserted);
}

export async function clearPlansForUser(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(schema.studyPlans).where(eq(schema.studyPlans.userId, userId));
}

export async function togglePlanBlockForUser(
  userId: string,
  blockId: string
): Promise<StudyPlan | null> {
  const plan = await getLatestPlan(userId);
  if (!plan) return null;

  let found = false;
  const nextBlocks = plan.blocks.map((b) => {
    if (b.id !== blockId) return b;
    found = true;
    return { ...b, completed: !b.completed };
  });
  if (!found) return null;

  const db = getDb();
  await db
    .update(schema.studyPlans)
    .set({ blocks: nextBlocks })
    .where(and(eq(schema.studyPlans.id, plan.id), eq(schema.studyPlans.userId, userId)));

  return { ...plan, blocks: nextBlocks };
}

// ---------------------------------------------------------------------------
// Study Sessions (strictly user-scoped + ownership verified on taskId/subjectId)
// ---------------------------------------------------------------------------

export async function listSessions(userId: string): Promise<StudySession[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.studySessions)
    .where(eq(schema.studySessions.userId, userId))
    .orderBy(desc(schema.studySessions.completedAt));
  return rows.map(mapSession);
}

export async function createSessionForUser(
  userId: string,
  input: Omit<StudySession, "id" | "completedAt">
): Promise<{ session: StudySession; sessions: StudySession[]; tasks: Task[] } | "invalid_ref"> {
  if (input.taskId && !(await taskBelongsToUser(userId, input.taskId))) {
    return "invalid_ref";
  }
  if (input.subjectId && !(await subjectBelongsToUser(userId, input.subjectId))) {
    return "invalid_ref";
  }

  const db = getDb();
  const id = uid("sess");
  const now = new Date();
  const [inserted] = await db
    .insert(schema.studySessions)
    .values({
      id,
      userId,
      taskId: input.taskId ?? null,
      subjectId: input.subjectId ?? null,
      title: input.title,
      durationMinutes: input.durationMinutes,
      mode: input.mode,
      notes: input.notes ?? null,
      completedAt: now,
    })
    .returning();

  // If this was a focus session linked to an owned task, update its logged hours
  if (input.mode === "focus" && input.taskId) {
    const existingTask = await db
      .select()
      .from(schema.tasks)
      .where(and(eq(schema.tasks.id, input.taskId), eq(schema.tasks.userId, userId)))
      .limit(1);

    if (existingTask[0]) {
      const nextHours =
        Math.round((Number(existingTask[0].actualHours) + input.durationMinutes / 60) * 100) / 100;
      const nextStatus = existingTask[0].status === "todo" ? "in_progress" : existingTask[0].status;
      await db
        .update(schema.tasks)
        .set({
          actualHours: String(nextHours),
          status: nextStatus,
          updatedAt: now,
        })
        .where(and(eq(schema.tasks.id, input.taskId), eq(schema.tasks.userId, userId)));
    }
  }

  const [sessions, tasks] = await Promise.all([listSessions(userId), listTasks(userId)]);
  return { session: mapSession(inserted), sessions, tasks };
}

export async function deleteSessionForUser(
  userId: string,
  id: string
): Promise<StudySession[] | null> {
  const db = getDb();
  const deleted = await db
    .delete(schema.studySessions)
    .where(and(eq(schema.studySessions.id, id), eq(schema.studySessions.userId, userId)))
    .returning({ id: schema.studySessions.id });

  if (deleted.length === 0) return null;
  return listSessions(userId);
}

// ---------------------------------------------------------------------------
// Aggregate state for /api/bootstrap and AI engines
// ---------------------------------------------------------------------------

export async function getUserState(
  userId: string,
  fallbackName = "Student"
): Promise<DatabaseState> {
  const [subjects, tasks, plan, sessions, preferences] = await Promise.all([
    listSubjects(userId),
    listTasks(userId),
    getLatestPlan(userId),
    listSessions(userId),
    getPreferencesForUser(userId, fallbackName),
  ]);

  return { subjects, tasks, plan, sessions, preferences };
}

// ---------------------------------------------------------------------------
// Admin-only workspace seed reset (scoped strictly to the target userId)
// ---------------------------------------------------------------------------

export async function resetUserDemoData(
  userId: string,
  studentName: string
): Promise<DatabaseState> {
  const db = getDb();

  // Delete ONLY this user's records (cascades tasks -> subjects)
  await db.delete(schema.studySessions).where(eq(schema.studySessions.userId, userId));
  await db.delete(schema.studyPlans).where(eq(schema.studyPlans.userId, userId));
  await db.delete(schema.tasks).where(eq(schema.tasks.userId, userId));
  await db.delete(schema.subjects).where(eq(schema.subjects.userId, userId));

  const seed = createSeedState();
  const subjectIdMap = new Map<string, string>();
  const taskIdMap = new Map<string, string>();

  // Assign user-unique IDs so multiple accounts can safely hold seeded items
  for (const sub of seed.subjects) {
    const newId = uid("sub");
    subjectIdMap.set(sub.id, newId);
    await db.insert(schema.subjects).values({
      id: newId,
      userId,
      name: sub.name,
      code: sub.code,
      color: sub.color,
      credits: String(sub.credits),
      instructor: sub.instructor ?? null,
    });
  }

  for (const task of seed.tasks) {
    const newId = uid("task");
    taskIdMap.set(task.id, newId);
    await db.insert(schema.tasks).values({
      id: newId,
      userId,
      title: task.title,
      subjectId: subjectIdMap.get(task.subjectId)!,
      type: task.type,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate,
      estimatedHours: String(task.estimatedHours),
      actualHours: String(task.actualHours),
      difficulty: task.difficulty,
      weightPercent: task.weightPercent !== undefined ? String(task.weightPercent) : null,
      notes: task.notes,
      subtasks: task.subtasks,
    });
  }

  for (const sess of seed.sessions) {
    await db.insert(schema.studySessions).values({
      id: uid("sess"),
      userId,
      taskId: sess.taskId ? (taskIdMap.get(sess.taskId) ?? null) : null,
      subjectId: sess.subjectId ? (subjectIdMap.get(sess.subjectId) ?? null) : null,
      title: sess.title,
      durationMinutes: sess.durationMinutes,
      mode: sess.mode,
      notes: sess.notes ?? null,
      completedAt: new Date(sess.completedAt),
    });
  }

  await updatePreferencesForUser(userId, { ...seed.preferences, studentName }, studentName);

  const hydrated = await getUserState(userId, studentName);
  const plan = generateLocalStudyPlan(hydrated, {
    daysAhead: 7,
    dailyHours: hydrated.preferences.dailyStudyHours,
    weekendHours: hydrated.preferences.weekendStudyHours,
    startHour: hydrated.preferences.preferredStartHour,
    breakMinutes: hydrated.preferences.breakBetweenBlocksMinutes,
  });
  await savePlanForUser(userId, plan);
  return getUserState(userId, studentName);
}

export function getStorageInfo() {
  return {
    mode: "neon-postgres",
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  };
}
