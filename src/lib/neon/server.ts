import "server-only";

import { createClient } from "@neondatabase/neon-js";

import { requireNeonEnv } from "@/lib/env";
import { getNeonAuth } from "@/lib/neon/auth";
import type { Database } from "@/types/database";

export interface AppUser {
  id: string;
  email: string;
  name: string | null;
}

/** Returns the signed-in user from the Neon Auth session cookie, or null. */
export async function getCurrentUser(): Promise<AppUser | null> {
  const { data } = await getNeonAuth().getSession();
  const user = data?.user;
  if (!user) return null;
  return { id: user.id, email: user.email, name: user.name ?? null };
}

async function getAccessToken(): Promise<string | null> {
  const result = await getNeonAuth().token();
  const token = (result as { data?: { token?: string } | null }).data?.token;
  return token ?? null;
}

/**
 * Request-scoped data client. Every query runs through the Neon Data API with
 * the signed-in user's JWT, so Row Level Security policies apply exactly as
 * they did with Supabase. Keeps the familiar .from() / .rpc() API and adds a
 * small `auth.getUser()` shim so existing call sites keep working.
 */
export async function createServerClient() {
  const { dataApiUrl } = requireNeonEnv();
  const db = createClient<Database>({
    dataApi: { url: dataApiUrl, getToken: getAccessToken },
  });

  return Object.assign(db, {
    auth: {
      async getUser(): Promise<{ data: { user: AppUser | null } }> {
        return { data: { user: await getCurrentUser() } };
      },
    },
  });
}

export type ServerClient = Awaited<ReturnType<typeof createServerClient>>;
