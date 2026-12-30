import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { StudyBlock, Subtask } from "@/lib/types";

// ---------------------------------------------------------------------------
// Better Auth core tables (matches better-auth v1 Drizzle adapter defaults)
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("idx_session_user_id").on(table.userId)]
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_account_user_id").on(table.userId)]
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_verification_identifier").on(table.identifier)]
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---------------------------------------------------------------------------
// Study Planner tables — strictly owned by user_id
// ---------------------------------------------------------------------------

export const subjects = pgTable(
  "subjects",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    color: text("color").notNull().default("#0F5C56"),
    credits: numeric("credits", { precision: 4, scale: 1 }).notNull().default("3"),
    instructor: text("instructor"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_subjects_user_id").on(table.userId)]
);

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // assignment | exam | project | reading | lab | revision
    priority: text("priority").notNull(), // low | medium | high | critical
    status: text("status").notNull().default("todo"), // todo | in_progress | completed
    dueDate: date("due_date", { mode: "string" }).notNull(),
    estimatedHours: numeric("estimated_hours", { precision: 5, scale: 2 }).notNull().default("2"),
    actualHours: numeric("actual_hours", { precision: 5, scale: 2 }).notNull().default("0"),
    difficulty: integer("difficulty").notNull().default(3),
    weightPercent: numeric("weight_percent", { precision: 5, scale: 2 }),
    notes: text("notes").notNull().default(""),
    subtasks: jsonb("subtasks").$type<Subtask[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_tasks_user_id").on(table.userId),
    index("idx_tasks_user_due_date").on(table.userId, table.dueDate),
    index("idx_tasks_user_status").on(table.userId, table.status),
  ]
);

export const studyPlans = pgTable(
  "study_plans",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    engine: text("engine").notNull(), // gemini | local
    model: text("model"),
    summary: text("summary").notNull(),
    warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
    totalPlannedHours: numeric("total_planned_hours", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    daysAhead: integer("days_ahead").notNull().default(7),
    dailyHours: numeric("daily_hours", { precision: 4, scale: 1 }).notNull().default("4"),
    weekendHours: numeric("weekend_hours", { precision: 4, scale: 1 }).notNull().default("6"),
    startHour: integer("start_hour").notNull().default(9),
    blocks: jsonb("blocks").$type<StudyBlock[]>().notNull().default([]),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_study_plans_user_generated").on(table.userId, table.generatedAt)]
);

export const studySessions = pgTable(
  "study_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    subjectId: text("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    mode: text("mode").notNull().default("focus"), // focus | short_break | long_break
    notes: text("notes"),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_sessions_user_completed").on(table.userId, table.completedAt)]
);

export const preferences = pgTable("preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  studentName: text("student_name").notNull().default("Student"),
  semester: text("semester").notNull().default("Spring 2027"),
  dailyStudyHours: numeric("daily_study_hours", { precision: 4, scale: 1 }).notNull().default("4"),
  weekendStudyHours: numeric("weekend_study_hours", { precision: 4, scale: 1 })
    .notNull()
    .default("6"),
  preferredStartHour: integer("preferred_start_hour").notNull().default(9),
  focusMinutes: integer("focus_minutes").notNull().default(25),
  shortBreakMinutes: integer("short_break_minutes").notNull().default(5),
  longBreakMinutes: integer("long_break_minutes").notNull().default(15),
  breakBetweenBlocksMinutes: integer("break_between_blocks_minutes").notNull().default(10),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
