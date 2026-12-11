import { NextResponse, type NextRequest } from "next/server";

import { getEnvStatus } from "@/lib/env";
import { createServerClient } from "@/lib/neon/server";
import { uuidSchema } from "@/lib/validation/common";

export async function POST(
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

  const { data, error } = await db.rpc("close_attendance_session", {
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
