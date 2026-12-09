import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { requireServerAdminEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Creates a privileged server-only Supabase client using the service-role key.
 *
 * SECURITY RULE:
 * - Never import this module from Client Components or expose it to the browser.
 * - Use only after verifying the caller's server-side authorization or inside
 *   strictly controlled server operations (e.g. institutional roster onboarding).
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> {
  const { url, serviceRoleKey } = requireServerAdminEnv();

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
