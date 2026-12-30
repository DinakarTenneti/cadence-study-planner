import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { deleteTaskForUser, updateTaskForUser } from "@/lib/store";

export const dynamic = "force-dynamic";

const patchTaskSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  subjectId: z.string().min(1).optional(),
  type: z.enum(["assignment", "exam", "project", "reading", "lab", "revision"]).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  status: z.enum(["todo", "in_progress", "completed"]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  estimatedHours: z.number().min(0.25).max(100).optional(),
  actualHours: z.number().min(0).max(200).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  weightPercent: z.number().min(0).max(100).optional().nullable(),
  notes: z.string().max(2000).optional(),
  subtasks: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().min(1).max(200),
        done: z.boolean(),
      })
    )
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await updateTaskForUser(user.id, id, {
      ...parsed.data,
      subtasks: parsed.data.subtasks?.map((st) => ({
        id: st.id || "",
        title: st.title,
        done: st.done,
      })),
    });

    if (result === "invalid_subject") {
      return NextResponse.json({ error: "Selected course not found" }, { status: 404 });
    }
    if (result === "not_found") {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const tasks = await deleteTaskForUser(user.id, id);
    if (!tasks) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json({ deletedId: id, tasks });
  } catch {
    return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
