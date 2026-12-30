import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "./auth";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}

/**
 * Verifies the real server-managed session against PostgreSQL (never trusts
 * client-supplied user IDs). Returns null when unauthenticated.
 */
export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  try {
    const auth = getAuth();
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user?.id) return null;
    return {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    };
  } catch {
    return null;
  }
}

export function unauthorizedResponse() {
  return NextResponse.json(
    { error: "Authentication required. Please sign in." },
    { status: 401 }
  );
}

/**
 * Admin allowlist check for sensitive maintenance operations such as /api/reset.
 * Comma-separated emails in ADMIN_EMAILS env var. Disabled by default when unset.
 */
export function isAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS;
  if (!raw) return false;
  const allowlist = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(email.trim().toLowerCase());
}
