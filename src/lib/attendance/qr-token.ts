import crypto from "node:crypto";

const TOKEN_PREFIX = "sa1";

export interface ParsedQrPayload {
  sessionId: string;
  opaqueToken: string;
}

/**
 * Generates an unpredictable 192-bit URL-safe session token.
 */
export function generateOpaqueQrToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/**
 * Computes a deterministic SHA-256 hex digest for storing and verifying session tokens.
 * Raw tokens are never stored in PostgreSQL.
 */
export function hashQrToken(opaqueToken: string): string {
  return crypto.createHash("sha256").update(opaqueToken, "utf8").digest("hex");
}

/**
 * Generates a human-readable 4-digit classroom verification PIN when enabled.
 */
export function generateRoomPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

/**
 * Encodes a compact, PII-free QR payload optimized for rapid mobile camera decoding.
 */
export function encodeQrPayload(sessionId: string, opaqueToken: string): string {
  return `${TOKEN_PREFIX}.${sessionId}.${opaqueToken}`;
}

/**
 * Parses a scanned QR string into sessionId and opaqueToken, or returns null if malformed.
 */
export function parseQrPayload(raw: string): ParsedQrPayload | null {
  const trimmed = raw.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    return null;
  }

  const sessionId = parts[1] ?? "";
  const opaqueToken = parts[2] ?? "";

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(sessionId) || opaqueToken.length < 16 || opaqueToken.length > 128) {
    return null;
  }

  return { sessionId, opaqueToken };
}
