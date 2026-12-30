import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

const isProd = process.env.NODE_ENV === "production";

function getTrustedOrigins(): string[] | undefined {
  if (!isProd) {
    return [
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
      "http://localhost:3003",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
      "http://127.0.0.1:3002",
    ];
  }
  const origins = new Set<string>();
  if (process.env.BETTER_AUTH_URL) origins.add(process.env.BETTER_AUTH_URL.replace(/\/$/, ""));
  if (process.env.VERCEL_URL) origins.add(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return origins.size > 0 ? Array.from(origins) : undefined;
}

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret && isProd) {
    throw new Error(
      "BETTER_AUTH_SECRET is not configured. Generate a 32-byte random secret and set it in your environment."
    );
  }

  return betterAuth({
    secret: secret || "dev-only-insecure-secret-change-me-in-env-local-32bytes",
    baseURL: process.env.BETTER_AUTH_URL || undefined,
    trustedOrigins: getTrustedOrigins(),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        rateLimit: schema.rateLimit,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh expiry daily on activity
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60, // 5-minute signed cookie cache to reduce DB reads
      },
    },
    rateLimit: {
      enabled: true,
      window: 60, // seconds
      max: 60,
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: isProd ? 10 : 30 },
        "/sign-up/email": { window: 60, max: isProd ? 6 : 20 },
      },
    },
    advanced: {
      useSecureCookies: isProd,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
      },
    },
    plugins: [nextCookies()], // must remain last
  });
}

let cachedAuth: ReturnType<typeof createAuth> | null = null;

/**
 * Lazy Better Auth instance so Next.js build-time module evaluation succeeds
 * before DATABASE_URL / BETTER_AUTH_SECRET are configured.
 */
export function getAuth() {
  if (!cachedAuth) {
    cachedAuth = createAuth();
  }
  return cachedAuth;
}

export type AppAuth = ReturnType<typeof createAuth>;
