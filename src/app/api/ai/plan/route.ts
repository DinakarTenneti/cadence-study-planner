import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { generateStudyPlanWithAI } from "@/lib/ai";
import { getUserState, savePlanForUser } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const optionsSchema = z.object({
  daysAhead: z.number().int().min(1).max(14).optional(),
  dailyHours: z.number().min(1).max(12).optional(),
  weekendHours: z.number().min(1).max(14).optional(),
  startHour: z.number().int().min(5).max(20).optional(),
  breakMinutes: z.number().int().min(0).max(30).optional(),
  focusGoal: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = optionsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid planner options" }, { status: 400 });
    }

    const state = await getUserState(user.id, user.name);
    const plan = await generateStudyPlanWithAI(state, parsed.data);
    const saved = await savePlanForUser(user.id, plan);
    return NextResponse.json({ plan: saved });
  } catch {
    return NextResponse.json({ error: "Failed to generate study plan" }, { status: 500 });
  }
}
