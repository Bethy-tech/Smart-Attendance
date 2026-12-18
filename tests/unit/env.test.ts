// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import { getAttendanceTokenSecret, getEnvStatus, requireNeonEnv } from "@/lib/env";

const KEYS = [
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_COOKIE_SECRET",
  "NEON_DATA_API_URL",
  "ATTENDANCE_TOKEN_SECRET",
] as const;

describe("Environment validation (server runtime)", () => {
  const original = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

  afterEach(() => {
    for (const key of KEYS) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });

  it("reports missing keys safely without throwing", () => {
    for (const key of KEYS) delete process.env[key];

    const status = getEnvStatus();
    expect(status.isDatabaseConfigured).toBe(false);
    expect(status.missingKeys).toEqual([
      "NEON_AUTH_BASE_URL",
      "NEON_AUTH_COOKIE_SECRET",
      "NEON_DATA_API_URL",
    ]);
  });

  it("rejects placeholder template values", () => {
    process.env.NEON_AUTH_BASE_URL = "https://your-project.neon.tech/neondb/auth";
    process.env.NEON_AUTH_COOKIE_SECRET = "replace-with-a-random-secret-of-at-least-32-characters";
    process.env.NEON_DATA_API_URL = "https://your-project.apirest.neon.tech/neondb/rest/v1";

    expect(getEnvStatus().isDatabaseConfigured).toBe(false);
    expect(() => requireNeonEnv()).toThrow(/not configured/i);
  });

  it("accepts valid Neon credentials", () => {
    process.env.NEON_AUTH_BASE_URL = "https://ep-abc-123.neonauth.us-east-2.aws.neon.tech/neondb/auth";
    process.env.NEON_AUTH_COOKIE_SECRET = "a".repeat(32);
    process.env.NEON_DATA_API_URL = "https://ep-abc-123.apirest.us-east-2.aws.neon.tech/neondb/rest/v1";

    expect(getEnvStatus().isDatabaseConfigured).toBe(true);
    expect(requireNeonEnv().dataApiUrl).toContain("/rest/v1");
  });

  it("rejects a cookie secret shorter than 32 characters", () => {
    process.env.NEON_AUTH_BASE_URL = "https://ep-abc-123.neonauth.us-east-2.aws.neon.tech/neondb/auth";
    process.env.NEON_AUTH_COOKIE_SECRET = "too-short-but-not-a-placeholder";
    process.env.NEON_DATA_API_URL = "https://ep-abc-123.apirest.us-east-2.aws.neon.tech/neondb/rest/v1";

    expect(getEnvStatus().isDatabaseConfigured).toBe(false);
    expect(() => requireNeonEnv()).toThrow(/not configured/i);
  });

  it("only returns the attendance token secret when it is long enough", () => {
    process.env.ATTENDANCE_TOKEN_SECRET = "short";
    expect(getAttendanceTokenSecret()).toBeUndefined();
    process.env.ATTENDANCE_TOKEN_SECRET = "b".repeat(64);
    expect(getAttendanceTokenSecret()).toHaveLength(64);
  });

  it("blocks access to server-only credentials when window is defined", () => {
    (globalThis as unknown as { window?: object }).window = {};
    try {
      expect(() => requireNeonEnv()).toThrow(/cannot be accessed in the browser/i);
    } finally {
      delete (globalThis as unknown as { window?: object }).window;
    }
  });
});
