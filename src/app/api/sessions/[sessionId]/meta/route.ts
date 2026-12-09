import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnvStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  if (!getPublicEnvStatus().isSupabaseConfigured) {
    return NextResponse.json(
      { ok: false, code: "SUPABASE_NOT_CONFIGURED", message: "Hosted Supabase is not configured." },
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

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, code: "UNAUTHENTICATED", message: "Authentication required." },
      { status: 401 },
    );
  }

  const { data, error } = await supabase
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
