import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";

import {
  encodeQrPayload,
  generateOpaqueQrToken,
  generateRoomPin,
  hashQrToken,
} from "@/lib/attendance/qr-token";
import { getEnvStatus } from "@/lib/env";
import { createServerClient } from "@/lib/neon/server";
import { openSessionSchema } from "@/lib/validation/attendance";
import { formatZodError } from "@/lib/validation/common";

export async function POST(request: NextRequest) {
  if (!getEnvStatus().isDatabaseConfigured) {
    return NextResponse.json(
      { ok: false, code: "DATABASE_NOT_CONFIGURED", message: "The database is not configured." },
      { status: 503 },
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

  const parsed = openSessionSchema.safeParse(body);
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

  const opaqueToken = generateOpaqueQrToken();
  const tokenHash = hashQrToken(opaqueToken);
  const roomPin = parsed.data.requirePin ? generateRoomPin() : null;

  const { data: sessionId, error } = await db.rpc("open_attendance_session", {
    p_course_offering_id: parsed.data.courseOfferingId ?? null,
    p_event_id: parsed.data.eventId ?? null,
    p_title: parsed.data.title,
    p_window_minutes: parsed.data.windowMinutes,
    p_qr_rotation_seconds: parsed.data.qrRotationSeconds,
    p_initial_token_hash: tokenHash,
    p_require_pin: parsed.data.requirePin,
    p_room_pin_code: roomPin,
    p_require_geofence: parsed.data.requireGeofence,
    p_geofence_lat: parsed.data.geofenceLat ?? null,
    p_geofence_lng: parsed.data.geofenceLng ?? null,
    p_geofence_radius_meters: parsed.data.geofenceRadiusMeters ?? null,
  });

  if (error || !sessionId) {
    return NextResponse.json(
      { ok: false, code: "SESSION_OPEN_ERROR", message: error?.message ?? "Could not open session." },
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
      sessionId,
      qrSvg,
      qrPayload,
      roomPin,
      rotationSeconds: parsed.data.qrRotationSeconds,
    },
  });
}
