import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnvStatus } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Refreshes Supabase auth session cookies on incoming requests when configured.
 * Gracefully passes through during Phase 0 before hosted Supabase credentials are added.
 */
export async function updateSupabaseSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({
    request,
  });

  const envStatus = getPublicEnvStatus();
  if (!envStatus.isSupabaseConfigured) {
    return response;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return response;
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({
          request,
        });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Trigger session refresh when an auth cookie exists; route guards will be added in Phase 1.
  await supabase.auth.getUser();

  return response;
}
