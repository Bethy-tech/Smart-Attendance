import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
});

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  ATTENDANCE_TOKEN_SECRET: z.string().min(32).optional(),
});

export interface PublicEnvStatus {
  isSupabaseConfigured: boolean;
  appUrl: string;
  missingPublicKeys: string[];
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
    trimmed.includes("your-project-ref") ||
    trimmed.includes("your-supabase-") ||
    trimmed.includes("replace-with-")
  );
}

/**
 * Reports public configuration readiness without throwing during static builds
 * or pre-provisioning Phase 0 checks.
 */
export function getPublicEnvStatus(): PublicEnvStatus {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  const missingPublicKeys: string[] = [];
  if (isPlaceholder(url)) missingPublicKeys.push("NEXT_PUBLIC_SUPABASE_URL");
  if (isPlaceholder(anonKey)) missingPublicKeys.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: isPlaceholder(appUrl) ? undefined : appUrl,
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  });

  return {
    isSupabaseConfigured: missingPublicKeys.length === 0 && parsed.success,
    appUrl: parsed.success && parsed.data.NEXT_PUBLIC_APP_URL ? parsed.data.NEXT_PUBLIC_APP_URL : "http://localhost:3000",
    missingPublicKeys,
  };
}

/**
 * Returns validated public Supabase credentials or throws an actionable ConfigurationError.
 */
export function requirePublicSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const status = getPublicEnvStatus();
  if (!status.isSupabaseConfigured || !url || !anonKey) {
    throw new ConfigurationError(
      `Supabase public environment variables are not configured (${status.missingPublicKeys.join(", ")}). Copy .env.example to .env.local and add your hosted Supabase keys.`,
      status.missingPublicKeys,
    );
  }

  return { url, anonKey };
}

/**
 * Returns validated server-only credentials. Throws immediately if invoked in a browser context.
 */
export function requireServerAdminEnv(): {
  url: string;
  serviceRoleKey: string;
  attendanceTokenSecret: string | undefined;
} {
  if (typeof window !== "undefined") {
    throw new Error("Security violation: server-only environment credentials cannot be accessed in the browser.");
  }

  const { url } = requirePublicSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const attendanceTokenSecret = process.env.ATTENDANCE_TOKEN_SECRET;

  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: isPlaceholder(serviceRoleKey) ? "" : serviceRoleKey,
    ATTENDANCE_TOKEN_SECRET: isPlaceholder(attendanceTokenSecret) ? undefined : attendanceTokenSecret,
  });

  if (!parsed.success) {
    throw new ConfigurationError(
      "SUPABASE_SERVICE_ROLE_KEY is missing or invalid in server environment variables.",
      ["SUPABASE_SERVICE_ROLE_KEY"],
    );
  }

  return {
    url,
    serviceRoleKey: parsed.data.SUPABASE_SERVICE_ROLE_KEY,
    attendanceTokenSecret: parsed.data.ATTENDANCE_TOKEN_SECRET,
  };
}
