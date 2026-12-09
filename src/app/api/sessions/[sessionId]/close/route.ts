import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnvStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";

export async function POST(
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

  const { data, error } = await supabase.rpc("close_attendance_session", {
    p_session_id: sessionId,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, code: "CLOSE_ERROR", message: error.message },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, data });
}
