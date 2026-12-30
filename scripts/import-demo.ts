/**
 * Safe, idempotent demo data importer.
 *
 * Reads existing `data/db.json` (WITHOUT modifying or deleting it) and imports
 * subjects, tasks, latest study plan, study sessions, and preferences into a
 * single registered student account in Neon PostgreSQL.
 *
 * Usage:
 *   npx dotenv -e .env.local -- npx tsx scripts/import-demo.ts --email you@example.com
 */

import { promises as fs } from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import * as schema from "../src/db/schema";
import type { DatabaseState } from "../src/lib/types";

function parseEmailArg(): string {
  const args = process.argv.slice(2);
  const idx = args.indexOf("--email");
  if (idx !== -1 && args[idx + 1]) return args[idx + 1].trim().toLowerCase();
  const inline = args.find((a) => a.startsWith("--email="));
  if (inline) return inline.slice("--email=".length).trim().toLowerCase();
  throw new Error("Missing required argument: --email <registered-user-email>");
}

async function main() {
  const email = parseEmailArg();
  const dbPath = path.join(process.cwd(), "data", "db.json");

  const raw = await fs.readFile(dbPath, "utf-8");
  const data = JSON.parse(raw) as DatabaseState;

  const db = getDb();
  const users = await db
    .select({ id: schema.user.id, name: schema.user.name, email: schema.user.email })
    .from(schema.user)
    .where(eq(schema.user.email, email))
    .limit(1);

  const owner = users[0];
  if (!owner) {
    throw new Error(
      `No registered user found with email "${email}". Register in the app first, then re-run this script.`
    );
  }

  console.log(`Importing data/db.json safely into account ${owner.email} (${owner.id})...`);

  // Prefix imported IDs with a short owner tag so multiple imports never collide globally
  const tag = owner.id.slice(0, 8);
  const subIdMap = new Map<string, string>();
  const taskIdMap = new Map<string, string>();

  let subCount = 0;
  for (const sub of data.subjects ?? []) {
    const id = `${sub.id}_${tag}`;
    subIdMap.set(sub.id, id);
    const inserted = await db
      .insert(schema.subjects)
      .values({
        id,
        userId: owner.id,
        name: sub.name,
        code: sub.code,
        color: sub.color,
        credits: String(sub.credits),
        instructor: sub.instructor ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: schema.subjects.id });
    if (inserted.length > 0) subCount++;
  }

  let taskCount = 0;
  for (const task of data.tasks ?? []) {
    const subjectId = subIdMap.get(task.subjectId);
    if (!subjectId) continue;
    const id = `${task.id}_${tag}`;
    taskIdMap.set(task.id, id);
    const inserted = await db
      .insert(schema.tasks)
      .values({
        id,
        userId: owner.id,
        title: task.title,
        subjectId,
        type: task.type,
        priority: task.priority,
        status: task.status,
        dueDate: task.dueDate,
        estimatedHours: String(task.estimatedHours),
        actualHours: String(task.actualHours),
        difficulty: task.difficulty,
        weightPercent: task.weightPercent !== undefined ? String(task.weightPercent) : null,
        notes: task.notes ?? "",
        subtasks: task.subtasks ?? [],
        createdAt: task.createdAt ? new Date(task.createdAt) : new Date(),
        updatedAt: task.updatedAt ? new Date(task.updatedAt) : new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: schema.tasks.id });
    if (inserted.length > 0) taskCount++;
  }

  let sessCount = 0;
  for (const sess of data.sessions ?? []) {
    const id = `${sess.id}_${tag}`;
    const inserted = await db
      .insert(schema.studySessions)
      .values({
        id,
        userId: owner.id,
        taskId: sess.taskId ? (taskIdMap.get(sess.taskId) ?? null) : null,
        subjectId: sess.subjectId ? (subIdMap.get(sess.subjectId) ?? null) : null,
        title: sess.title,
        durationMinutes: sess.durationMinutes,
        mode: sess.mode,
        notes: sess.notes ?? null,
        completedAt: sess.completedAt ? new Date(sess.completedAt) : new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: schema.studySessions.id });
    if (inserted.length > 0) sessCount++;
  }

  let planImported = false;
  if (data.plan) {
    const planId = `${data.plan.id}_${tag}`;
    const remappedBlocks = (data.plan.blocks ?? [])
      .map((b) => {
        const subjectId = subIdMap.get(b.subjectId);
        const taskId = taskIdMap.get(b.taskId);
        if (!subjectId || !taskId) return null;
        return { ...b, subjectId, taskId };
      })
      .filter((b): b is NonNullable<typeof b> => b !== null);

    const inserted = await db
      .insert(schema.studyPlans)
      .values({
        id: planId,
        userId: owner.id,
        engine: data.plan.engine,
        model: data.plan.model ?? null,
        summary: data.plan.summary,
        warnings: data.plan.warnings ?? [],
        totalPlannedHours: String(data.plan.totalPlannedHours),
        daysAhead: data.plan.daysAhead,
        dailyHours: String(data.plan.dailyHours),
        weekendHours: String(data.plan.weekendHours),
        startHour: data.plan.startHour,
        blocks: remappedBlocks,
        generatedAt: data.plan.generatedAt ? new Date(data.plan.generatedAt) : new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: schema.studyPlans.id });
    planImported = inserted.length > 0;
  }

  if (data.preferences) {
    await db
      .insert(schema.preferences)
      .values({
        userId: owner.id,
        studentName: owner.name || data.preferences.studentName,
        semester: data.preferences.semester,
        dailyStudyHours: String(data.preferences.dailyStudyHours),
        weekendStudyHours: String(data.preferences.weekendStudyHours),
        preferredStartHour: data.preferences.preferredStartHour,
        focusMinutes: data.preferences.focusMinutes,
        shortBreakMinutes: data.preferences.shortBreakMinutes,
        longBreakMinutes: data.preferences.longBreakMinutes,
        breakBetweenBlocksMinutes: data.preferences.breakBetweenBlocksMinutes,
      })
      .onConflictDoNothing();
  }

  console.log(
    `Done (non-destructive). Inserted: ${subCount} subjects, ${taskCount} tasks, ${sessCount} sessions, plan=${planImported}. Existing data/db.json was untouched.`
  );
}

main().catch((err) => {
  console.error("Import failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
