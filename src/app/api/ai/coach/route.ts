import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { askStudyCoachWithAI } from "@/lib/ai";
import { getUserState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const coachReqSchema = z.object({
  question: z.string().min(3).max(500),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = coachReqSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a question (3–500 chars)." }, { status: 400 });
    }

    const state = await getUserState(user.id, user.name);
    const response = await askStudyCoachWithAI(parsed.data.question, state);
    return NextResponse.json(response);
  } catch {
    return NextResponse.json({ error: "Study coach unavailable" }, { status: 500 });
  }
}
