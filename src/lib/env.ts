import { z } from "zod";

/**
 * Environment configuration for the Neon stack:
 *   - Neon Auth (managed Better Auth)  -> NEON_AUTH_BASE_URL + NEON_AUTH_COOKIE_SECRET
 *   - Neon Data API (PostgREST + RLS)  -> NEON_DATA_API_URL
 * All of these are server-only. Nothing secret is ever sent to the browser.
 */
const neonEnvSchema = z.object({
  NEON_AUTH_BASE_URL: z.string().url(),
  NEON_AUTH_COOKIE_SECRET: z.string().min(32),
  NEON_DATA_API_URL: z.string().url(),
});

export interface EnvStatus {
  isDatabaseConfigured: boolean;
  appUrl: string;
  missingKeys: string[];
}

export class ConfigurationError extends Error {
  public readonly missingKeys: string[];

  constructor(message: string, missingKeys: string[] = []) {
    super(message);
    this.name = "ConfigurationError";
    this.missingKeys = missingKeys;
  }
}

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return (
    trimmed.length === 0 ||
    trimmed.includes("your-project") ||
    trimmed.includes("your-neon-") ||
    trimmed.includes("replace-with-")
  );
}

const REQUIRED_KEYS = ["NEON_AUTH_BASE_URL", "NEON_AUTH_COOKIE_SECRET", "NEON_DATA_API_URL"] as const;

/**
 * Reports configuration readiness without throwing, so static builds and
 * pre-provisioning checks keep working. Server-side only: the Neon variables
 * are not exposed to the browser.
 */
export function getEnvStatus(): EnvStatus {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const missingKeys = REQUIRED_KEYS.filter((key) => isPlaceholder(process.env[key])) as string[];

  const parsed = neonEnvSchema.safeParse({
    NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL,
    NEON_AUTH_COOKIE_SECRET: process.env.NEON_AUTH_COOKIE_SECRET,
    NEON_DATA_API_URL: process.env.NEON_DATA_API_URL,
  });

  return {
    isDatabaseConfigured: missingKeys.length === 0 && parsed.success,
    appUrl: !isPlaceholder(appUrl) && z.string().url().safeParse(appUrl).success ? (appUrl as string) : "http://localhost:3000",
    missingKeys,
  };
}

/**
 * Returns validated Neon credentials or throws an actionable ConfigurationError.
 * Throws immediately if invoked in a browser context.
 */
export function requireNeonEnv(): {
  authBaseUrl: string;
  cookieSecret: string;
  dataApiUrl: string;
} {
  if (typeof window !== "undefined") {
    throw new Error("Security violation: server-only environment credentials cannot be accessed in the browser.");
  }

  const status = getEnvStatus();
  if (!status.isDatabaseConfigured) {
    throw new ConfigurationError(
      `Neon environment variables are not configured (${status.missingKeys.join(", ") || "invalid values"}). Copy .env.example to .env.local and add your Neon Auth and Data API values.`,
      status.missingKeys,
    );
  }

  return {
    authBaseUrl: process.env.NEON_AUTH_BASE_URL as string,
    cookieSecret: process.env.NEON_AUTH_COOKIE_SECRET as string,
    dataApiUrl: process.env.NEON_DATA_API_URL as string,
  };
}

/** Server-only secret used to derive attendance QR tokens (32+ chars). Optional. */
export function getAttendanceTokenSecret(): string | undefined {
  const value = process.env.ATTENDANCE_TOKEN_SECRET;
  return isPlaceholder(value) || (value as string).length < 32 ? undefined : value;
}
