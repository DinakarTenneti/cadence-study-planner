import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { createSessionForUser, listSessions } from "@/lib/store";

export const dynamic = "force-dynamic";

const createSessionSchema = z.object({
  taskId: z.string().optional(),
  subjectId: z.string().optional(),
  title: z.string().min(1).max(160),
  durationMinutes: z.number().int().min(1).max(240),
  mode: z.enum(["focus", "short_break", "long_break"]).default("focus"),
  notes: z.string().max(500).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const sessions = await listSessions(user.id);
    return NextResponse.json({ sessions });
  } catch {
    return NextResponse.json({ error: "Failed to load sessions" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = createSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid session payload" }, { status: 400 });
    }

    const result = await createSessionForUser(user.id, parsed.data);
    if (result === "invalid_ref") {
      return NextResponse.json(
        { error: "Referenced task or course not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to log study session" }, { status: 500 });
  }
}
