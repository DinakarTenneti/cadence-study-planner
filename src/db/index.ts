import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function createDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Add your pooled Neon PostgreSQL connection string to .env.local or Vercel Environment Variables."
    );
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

let cachedDb: ReturnType<typeof createDb> | null = null;

/**
 * Lazy database getter so Next.js build-time evaluation never crashes when
 * DATABASE_URL is not yet present in the build environment.
 */
export function getDb() {
  if (!cachedDb) {
    cachedDb = createDb();
  }
  return cachedDb;
}

export type AppDatabase = ReturnType<typeof createDb>;
