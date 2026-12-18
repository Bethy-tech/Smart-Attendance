import "server-only";

import { createNeonAuth } from "@neondatabase/neon-js/auth/next/server";

import { requireNeonEnv } from "@/lib/env";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let instance: NeonAuthInstance | null = null;

/**
 * Lazily creates the server-side Neon Auth instance (Better Auth under the hood).
 * Lazy so `next build` and tests do not fail before env vars are configured.
 */
export function getNeonAuth(): NeonAuthInstance {
  if (instance) return instance;
  const { authBaseUrl, cookieSecret } = requireNeonEnv();
  instance = createNeonAuth({
    baseUrl: authBaseUrl,
    cookies: { secret: cookieSecret },
  });
  return instance;
}
