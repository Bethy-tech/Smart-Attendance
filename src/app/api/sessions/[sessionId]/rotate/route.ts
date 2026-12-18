import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";

import {
  encodeQrPayload,
  generateOpaqueQrToken,
  hashQrToken,
} from "@/lib/attendance/qr-token";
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

  const opaqueToken = generateOpaqueQrToken();
  const tokenHash = hashQrToken(opaqueToken);

  const { data: rotatedAt, error } = await db.rpc("rotate_session_qr_token", {
    p_session_id: sessionId,
    p_new_token_hash: tokenHash,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, code: "ROTATE_ERROR", message: error.message },
      { status: 400 },
    );
  }

  const qrPayload = encodeQrPayload(sessionId, opaqueToken);
  const qrSvg = await QRCode.toString(qrPayload, {
    type: "svg",
    margin: 2,
    width: 280,
    errorCorrectionLevel: "M",
  });

  return NextResponse.json({
    ok: true,
    data: {
      qrSvg,
      qrPayload,
      rotatedAt,
    },
  });
}
