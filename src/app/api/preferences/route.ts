import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { getPreferencesForUser, updatePreferencesForUser } from "@/lib/store";

export const dynamic = "force-dynamic";

const prefsSchema = z.object({
  studentName: z.string().min(1).max(80).optional(),
  semester: z.string().min(1).max(60).optional(),
  dailyStudyHours: z.number().min(1).max(12).optional(),
  weekendStudyHours: z.number().min(1).max(14).optional(),
  preferredStartHour: z.number().int().min(5).max(20).optional(),
  focusMinutes: z.number().int().min(10).max(90).optional(),
  shortBreakMinutes: z.number().int().min(2).max(20).optional(),
  longBreakMinutes: z.number().int().min(5).max(45).optional(),
  breakBetweenBlocksMinutes: z.number().int().min(0).max(30).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const preferences = await getPreferencesForUser(user.id, user.name);
    return NextResponse.json({ preferences });
  } catch {
    return NextResponse.json({ error: "Failed to load preferences" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = prefsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preferences" }, { status: 400 });
    }
    const preferences = await updatePreferencesForUser(user.id, parsed.data, user.name);
    return NextResponse.json({ preferences });
  } catch {
    return NextResponse.json({ error: "Failed to update preferences" }, { status: 500 });
  }
}
