import type { Metadata } from "next";

import { SuperAdminConsole } from "@/features/institutions/components/super-admin-console";
import { requireSuperAdminContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Super Admin",
};

export default async function SuperAdminPage() {
  await requireSuperAdminContext();
  const supabase = await createSupabaseServerClient();

  const [{ data: instRows }, { count: totalProfiles }, { count: totalSessions }] =
    await Promise.all([
      supabase
        .from("institutions")
        .select("id, name, short_name, slug, city, country, status, allowed_email_domains, created_at")
        .order("created_at", { ascending: false }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("attendance_sessions").select("id", { count: "exact", head: true }),
    ]);

  return (
    <SuperAdminConsole
      institutions={(instRows ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        shortName: row.short_name,
        slug: row.slug,
        city: row.city,
        country: row.country,
        status: row.status,
        allowedDomains: row.allowed_email_domains,
        createdAt: row.created_at,
      }))}
      totalProfiles={totalProfiles ?? 0}
      totalSessions={totalSessions ?? 0}
    />
  );
}
