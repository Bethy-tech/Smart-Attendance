import { NextResponse } from "next/server";

import { getPublicEnvStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const envStatus = getPublicEnvStatus();

  return NextResponse.json({
    ok: true,
    service: "smart-attendance",
    phase: "phase-0-foundation",
    supabaseConfigured: envStatus.isSupabaseConfigured,
    timestamp: new Date().toISOString(),
  });
}
