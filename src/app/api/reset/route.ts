import { NextResponse } from "next/server";
import { getSessionUser, isAdminEmail, unauthorizedResponse } from "@/lib/session";
import { getStorageInfo, resetUserDemoData } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Admin-only demo seed reset. Public access is disabled; only users whose
 * email is listed in ADMIN_EMAILS may reset their own workspace with demo data.
 */
export async function POST() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  if (!isAdminEmail(user.email)) {
    return NextResponse.json(
      { error: "Forbidden: demo reset is restricted to administrators." },
      { status: 403 }
    );
  }

  try {
    const state = await resetUserDemoData(user.id, user.name);
    return NextResponse.json({
      ...state,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        isAdmin: true,
      },
      meta: getStorageInfo(),
    });
  } catch {
    return NextResponse.json({ error: "Failed to reset workspace" }, { status: 500 });
  }
}
