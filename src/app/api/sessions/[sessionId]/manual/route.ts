import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnvStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { manualAttendanceSchema } from "@/lib/validation/attendance";
import { formatZodError, uuidSchema } from "@/lib/validation/common";

export async function POST(
  request: NextRequest,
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "BAD_JSON", message: "Invalid JSON payload." },
      { status: 400 },
    );
  }

  const parsed = manualAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(formatZodError(parsed.error), { status: 400 });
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

  const { data: recordId, error } = await supabase.rpc("mark_manual_attendance", {
    p_session_id: sessionId,
    p_student_user_id: parsed.data.studentUserId,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, code: "MANUAL_MARK_ERROR", message: error.message },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, data: { recordId } });
}
