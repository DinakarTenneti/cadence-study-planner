import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { estimateTaskEffortWithAI } from "@/lib/ai";
import { listSubjects } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const estimateRequestSchema = z.object({
  title: z.string().min(2).max(160),
  type: z.enum(["assignment", "exam", "project", "reading", "lab", "revision"]),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subjectId: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = estimateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid estimate request" }, { status: 400 });
    }

    const subjects = await listSubjects(user.id);
    const subjectName = subjects.find((s) => s.id === parsed.data.subjectId)?.name;

    const estimate = await estimateTaskEffortWithAI({
      title: parsed.data.title,
      type: parsed.data.type,
      dueDate: parsed.data.dueDate,
      subjectName,
      notes: parsed.data.notes,
    });

    return NextResponse.json({ estimate });
  } catch {
    return NextResponse.json({ error: "Failed to estimate task effort" }, { status: 500 });
  }
}
