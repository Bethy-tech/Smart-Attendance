// @vitest-environment node
import { describe, expect, it } from "vitest";

import { evaluateSoftAnomalies, haversineDistanceMeters } from "@/lib/attendance/geofence";
import {
  encodeQrPayload,
  generateOpaqueQrToken,
  generateRoomPin,
  hashQrToken,
  parseQrPayload,
} from "@/lib/attendance/qr-token";
import { checkRateLimit } from "@/lib/security/rate-limit";

describe("Smart QR Attendance crypto, geofence & rate limiter", () => {
  it("encodes, parses, and hashes opaque session QR tokens safely", () => {
    const sessionId = "11111111-1111-4111-8111-111111111111";
    const token = generateOpaqueQrToken();
    const payload = encodeQrPayload(sessionId, token);

    const parsed = parseQrPayload(payload);
    expect(parsed).toEqual({ sessionId, opaqueToken: token });
    expect(hashQrToken(token)).toHaveLength(64);
    expect(hashQrToken(token)).not.toBe(token);
    expect(parseQrPayload("invalid-qr-text")).toBeNull();
  });

  it("generates 4-digit classroom PINs", () => {
    const pin = generateRoomPin();
    expect(pin).toMatch(/^\d{4}$/);
  });

  it("computes Haversine distance and soft anomaly flags accurately without hard-blocking", () => {
    // ~111m latitude delta ~ 0.001 deg
    const distance = haversineDistanceMeters(
      { lat: 8.885, lng: 38.809 },
      { lat: 8.886, lng: 38.809 },
    );
    expect(distance).toBeGreaterThan(90);
    expect(distance).toBeLessThan(130);

    const flags = evaluateSoftAnomalies({
      requireGeofence: true,
      geofenceCenter: { lat: 8.885, lng: 38.809 },
      geofenceRadiusMeters: 60,
      studentCoordinates: { lat: 8.888, lng: 38.809 },
      closesAtIso: new Date(Date.now() + 10_000).toISOString(),
    });

    expect(flags.map((f) => f.code)).toEqual([
      "geofence_outside_radius",
      "submitted_near_window_close",
    ]);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rate-${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit(key, 3, 60_000, 1000 + i).allowed).toBe(true);
    }
    const blocked = checkRateLimit(key, 3, 60_000, 1005);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});
