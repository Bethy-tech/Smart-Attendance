import { NextResponse } from "next/server";

import { getEnvStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const envStatus = getEnvStatus();

  return NextResponse.json({
    ok: true,
    service: "smart-attendance",
    phase: "phase-0-foundation",
    databaseConfigured: envStatus.isDatabaseConfigured,
    timestamp: new Date().toISOString(),
  });
}
