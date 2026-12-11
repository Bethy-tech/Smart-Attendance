import { NextResponse, type NextRequest } from "next/server";

import { evaluateSoftAnomalies } from "@/lib/attendance/geofence";
import { hashQrToken, parseQrPayload } from "@/lib/attendance/qr-token";
import { getEnvStatus } from "@/lib/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createServerClient } from "@/lib/neon/server";
import { qrCheckInSchema } from "@/lib/validation/attendance";
import { formatZodError } from "@/lib/validation/common";
import type { Json } from "@/types/database";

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

  const parsed = qrCheckInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(formatZodError(parsed.error), { status: 400 });
  }

  const qr = parseQrPayload(parsed.data.qrPayload);
  if (!qr) {
    return NextResponse.json(
      { ok: false, code: "INVALID_QR", message: "Unrecognized Smart Attendance QR code." },
      { status: 400 },
    );
  }

  const db = await createServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, code: "UNAUTHENTICATED", message: "Sign in to record attendance." },
      { status: 401 },
    );
  }

  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`checkin:${user.id}:${clientIp}`, 12, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        code: "RATE_LIMITED",
        message: `Too many check-in attempts. Wait ${rate.retryAfterSeconds}s and try again.`,
      },
      { status: 429 },
    );
  }

  const { data: sessionMeta } = await db
    .from("attendance_sessions")
    .select("id, closes_at, require_geofence, geofence_lat, geofence_lng, geofence_radius_meters")
    .eq("id", qr.sessionId)
    .maybeSingle();

  const anomalyFlags = sessionMeta
    ? evaluateSoftAnomalies({
        requireGeofence: sessionMeta.require_geofence,
        geofenceCenter:
          sessionMeta.geofence_lat !== null && sessionMeta.geofence_lng !== null
            ? { lat: sessionMeta.geofence_lat, lng: sessionMeta.geofence_lng }
            : null,
        geofenceRadiusMeters: sessionMeta.geofence_radius_meters,
        studentCoordinates:
          typeof parsed.data.lat === "number" && typeof parsed.data.lng === "number"
            ? { lat: parsed.data.lat, lng: parsed.data.lng }
            : null,
        closesAtIso: sessionMeta.closes_at,
      })
    : [];

  const tokenHash = hashQrToken(qr.opaqueToken);
  const { data, error } = await db.rpc("submit_qr_attendance", {
    p_session_id: qr.sessionId,
    p_token_hash: tokenHash,
    p_pin_code: parsed.data.pinCode ?? null,
    p_anomaly_flags: anomalyFlags as unknown as Json,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, code: "CHECK_IN_REJECTED", message: error.message },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    data,
    anomaliesDetected: anomalyFlags.length,
  });
}
