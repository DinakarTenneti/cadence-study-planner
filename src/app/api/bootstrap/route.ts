import { NextResponse } from "next/server";
import { getSessionUser, isAdminEmail, unauthorizedResponse } from "@/lib/session";
import { getStorageInfo, getUserState } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const state = await getUserState(user.id, user.name);
    return NextResponse.json({
      ...state,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        isAdmin: isAdminEmail(user.email),
      },
      meta: getStorageInfo(),
    });
  } catch (err) {
    console.error("[bootstrap] Error loading user state:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load workspace data" }, { status: 500 });
  }
}
