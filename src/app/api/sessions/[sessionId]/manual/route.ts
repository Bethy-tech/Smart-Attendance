import { NextResponse, type NextRequest } from "next/server";

import { getEnvStatus } from "@/lib/env";
import { createServerClient } from "@/lib/neon/server";
import { manualAttendanceSchema } from "@/lib/validation/attendance";
import { formatZodError, uuidSchema } from "@/lib/validation/common";

export async function POST(
  request: NextRequest,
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

  const { data: recordId, error } = await db.rpc("mark_manual_attendance", {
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
