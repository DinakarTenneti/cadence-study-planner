import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { createTaskForUser, listTasks } from "@/lib/store";

export const dynamic = "force-dynamic";

const subtaskSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(200),
  done: z.boolean().default(false),
});

const createTaskSchema = z.object({
  title: z.string().min(1).max(160),
  subjectId: z.string().min(1),
  type: z.enum(["assignment", "exam", "project", "reading", "lab", "revision"]).default("assignment"),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  status: z.enum(["todo", "in_progress", "completed"]).default("todo"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  estimatedHours: z.number().min(0.25).max(100).default(2),
  actualHours: z.number().min(0).max(200).default(0),
  difficulty: z.number().int().min(1).max(5).default(3),
  weightPercent: z.number().min(0).max(100).optional(),
  notes: z.string().max(2000).default(""),
  subtasks: z.array(subtaskSchema).default([]),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const tasks = await listTasks(user.id);
    return NextResponse.json({ tasks });
  } catch {
    return NextResponse.json({ error: "Failed to load tasks" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await createTaskForUser(user.id, {
      ...parsed.data,
      subtasks: parsed.data.subtasks.map((st) => ({
        id: st.id || "",
        title: st.title,
        done: st.done,
      })),
    });

    if (!result) {
      return NextResponse.json({ error: "Selected course not found" }, { status: 404 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
