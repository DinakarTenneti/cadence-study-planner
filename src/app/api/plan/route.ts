import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { clearPlansForUser, getLatestPlan, togglePlanBlockForUser } from "@/lib/store";

export const dynamic = "force-dynamic";

const patchPlanSchema = z.object({
  action: z.enum(["toggle_block", "clear"]),
  blockId: z.string().optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const plan = await getLatestPlan(user.id);
    return NextResponse.json({ plan });
  } catch {
    return NextResponse.json({ error: "Failed to load study plan" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = patchPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid plan action" }, { status: 400 });
    }

    if (parsed.data.action === "clear") {
      await clearPlansForUser(user.id);
      return NextResponse.json({ plan: null });
    }

    if (!parsed.data.blockId) {
      return NextResponse.json({ error: "Missing blockId" }, { status: 400 });
    }

    const plan = await togglePlanBlockForUser(user.id, parsed.data.blockId);
    if (!plan) {
      return NextResponse.json({ error: "Study block not found" }, { status: 404 });
    }
    return NextResponse.json({ plan });
  } catch {
    return NextResponse.json({ error: "Failed to update study plan" }, { status: 500 });
  }
}
