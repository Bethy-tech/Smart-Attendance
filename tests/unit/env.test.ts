// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import { getPublicEnvStatus, requirePublicSupabaseEnv, requireServerAdminEnv } from "@/lib/env";

describe("Environment validation (server runtime)", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;

    if (originalAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon;

    if (originalService === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalService;
  });

  it("reports missing keys safely without throwing during Phase 0 checks", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const status = getPublicEnvStatus();
    expect(status.isSupabaseConfigured).toBe(false);
    expect(status.missingPublicKeys).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ]);
  });

  it("rejects placeholder template values", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://your-project-ref.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "your-supabase-anon-key";

    const status = getPublicEnvStatus();
    expect(status.isSupabaseConfigured).toBe(false);
    expect(() => requirePublicSupabaseEnv()).toThrow(/not configured/i);
  });

  it("validates public and server admin credentials on the server", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefghijklmno.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_anon_key_payload";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    expect(getPublicEnvStatus().isSupabaseConfigured).toBe(true);
    expect(requirePublicSupabaseEnv().url).toBe("https://abcdefghijklmno.supabase.co");
    expect(() => requireServerAdminEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/i);

    process.env.SUPABASE_SERVICE_ROLE_KEY =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_service_role_key";
    expect(requireServerAdminEnv().serviceRoleKey).toContain("valid_service_role_key");
  });

  it("blocks access to server-only credentials when window is defined", () => {
    (globalThis as unknown as { window?: object }).window = {};
    try {
      expect(() => requireServerAdminEnv()).toThrow(/cannot be accessed in the browser/i);
    } finally {
      delete (globalThis as unknown as { window?: object }).window;
    }
  });
});
