import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";

import {
  encodeQrPayload,
  generateOpaqueQrToken,
  hashQrToken,
} from "@/lib/attendance/qr-token";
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

  const opaqueToken = generateOpaqueQrToken();
  const tokenHash = hashQrToken(opaqueToken);

  const { data: rotatedAt, error } = await supabase.rpc("rotate_session_qr_token", {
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
