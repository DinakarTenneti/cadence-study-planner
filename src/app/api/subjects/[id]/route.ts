import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import {
  deleteSubjectForUser,
  getLatestPlan,
  listSubjects,
  listTasks,
  updateSubjectForUser,
} from "@/lib/store";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  code: z.string().min(1).max(20).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  credits: z.number().min(0.5).max(12).optional(),
  instructor: z.string().max(100).optional(),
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
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid subject update" }, { status: 400 });
    }

    const subjects = await updateSubjectForUser(user.id, id, parsed.data);
    if (!subjects) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }
    return NextResponse.json({ subjects });
  } catch {
    return NextResponse.json({ error: "Failed to update subject" }, { status: 500 });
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
    const ok = await deleteSubjectForUser(user.id, id);
    if (!ok) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }
    const [subjects, tasks, plan] = await Promise.all([
      listSubjects(user.id),
      listTasks(user.id),
      getLatestPlan(user.id),
    ]);
    return NextResponse.json({ subjects, tasks, plan });
  } catch {
    return NextResponse.json({ error: "Failed to delete subject" }, { status: 500 });
  }
}
