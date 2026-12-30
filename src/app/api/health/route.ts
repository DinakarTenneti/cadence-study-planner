import { NextResponse } from "next/server";
import { getStorageInfo } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const info = getStorageInfo();
  return NextResponse.json({
    ok: true,
    storageMode: info.mode,
    databaseConfigured: info.hasDatabaseUrl,
    aiConfigured: info.hasGeminiKey,
    geminiModel: info.geminiModel,
    timestamp: new Date().toISOString(),
  });
}
