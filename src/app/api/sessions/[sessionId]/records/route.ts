import { NextResponse, type NextRequest } from "next/server";

import { getEnvStatus } from "@/lib/env";
import { createServerClient } from "@/lib/neon/server";
import { uuidSchema } from "@/lib/validation/common";

/**
 * Polled by the live session console.
 * Runs under the caller's JWT, so RLS decides which records are visible.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  if (!getEnvStatus().isDatabaseConfigured) {
    return NextResponse.json(
      { ok: false, code: "DATABASE_NOT_CONFIGURED", message: "Database is not configured." },
      { status: 503 },
    );
  }

  const { sessionId } = await context.params;
  if (!uuidSchema.safeParse(sessionId).success) {
    return NextResponse.json(
      { ok: false, code: "INVALID_ID", message: "Invalid session ID." },
      { status: 400 },
    );
  }

  const db = await createServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, code: "UNAUTHENTICATED", message: "Authentication required." },
      { status: 401 },
    );
  }

  const { data, error } = await db
    .from("attendance_records")
    .select("user_id, status, method, recorded_at, manual_reason, anomaly_flags")
    .eq("session_id", sessionId);

  if (error) {
    return NextResponse.json(
      { ok: false, code: "QUERY_ERROR", message: "Could not load attendance records." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, data: data ?? [] });
}
