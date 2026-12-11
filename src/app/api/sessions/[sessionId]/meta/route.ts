import { NextResponse, type NextRequest } from "next/server";

import { getEnvStatus } from "@/lib/env";
import { createServerClient } from "@/lib/neon/server";
import { uuidSchema } from "@/lib/validation/common";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  if (!getEnvStatus().isDatabaseConfigured) {
    return NextResponse.json(
      { ok: false, code: "DATABASE_NOT_CONFIGURED", message: "The database is not configured." },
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
    .from("attendance_sessions")
    .select("id, title, status, closes_at, require_pin, require_geofence")
    .eq("id", sessionId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, code: "NOT_FOUND", message: "Attendance session not accessible." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: {
      id: data.id,
      title: data.title,
      status: data.status,
      closesAt: data.closes_at,
      requirePin: data.require_pin,
      requireGeofence: data.require_geofence,
    },
  });
}
