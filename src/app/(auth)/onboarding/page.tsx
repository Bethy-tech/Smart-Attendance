import type { Metadata } from "next";
import Link from "next/link";

import { AuthCardShell } from "@/features/auth/components/auth-card-shell";
import { OnboardingForm } from "@/features/auth/components/onboarding-form";
import { requireAuthenticatedContext, resolveDefaultHomePath } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Institutional Verification",
};

export default async function OnboardingPage() {
  const ctx = await requireAuthenticatedContext();
  const supabase = await createSupabaseServerClient();

  const [{ data: institutions }, { data: departments }] = await Promise.all([
    supabase
      .from("institutions")
      .select("id, name, short_name")
      .eq("status", "active")
      .order("name", { ascending: true }),
    supabase
      .from("departments")
      .select("id, institution_id, code, name")
      .order("name", { ascending: true }),
  ]);

  const activePath = resolveDefaultHomePath(ctx);
  const hasActiveAccess = activePath !== "/onboarding";

  return (
    <AuthCardShell
      title="Institutional Verification"
      description={`Signed in as ${ctx.user.email}. Match your institutional ID or request manual verification.`}
      supabaseConfigured={ctx.supabaseConfigured}
      footer={
        hasActiveAccess ? (
          <Link href={activePath} className="font-medium text-primary hover:underline">
            Continue to your workspace
          </Link>
        ) : (
          <Link href="/events" className="font-medium text-primary hover:underline">
            Browse public campus &amp; club events
          </Link>
        )
      }
    >
      <OnboardingForm
        institutions={(institutions ?? []).map((i) => ({
          id: i.id,
          name: i.name,
          shortName: i.short_name,
        }))}
        departments={(departments ?? []).map((d) => ({
          id: d.id,
          institutionId: d.institution_id,
          code: d.code,
          name: d.name,
        }))}
        existingMemberships={ctx.memberships}
      />
    </AuthCardShell>
  );
}
