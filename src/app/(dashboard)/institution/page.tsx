import type { Metadata } from "next";

import { EmptyState } from "@/components/shared/empty-state";
import { InstitutionConsole } from "@/features/institutions/components/institution-console";
import { requireRoleContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Building2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Institution Administration",
};

export default async function InstitutionPage() {
  const { ctx, activeMembership } = await requireRoleContext(["institution_admin"]);
  const supabase = await createSupabaseServerClient();

  let institutionId = activeMembership?.institutionId;
  if (!institutionId && ctx.user.isSuperAdmin) {
    const { data: firstInst } = await supabase
      .from("institutions")
      .select("id")
      .limit(1)
      .maybeSingle();
    institutionId = firstInst?.id;
  }

  if (!institutionId) {
    return (
      <EmptyState
        icon={Building2}
        title="No institution context assigned"
        description="Complete institutional verification or create an institution in the Super Admin console first."
      />
    );
  }

  const [
    { data: inst },
    { data: deptRows },
    { data: yearRows },
    { data: termRows },
    { data: membershipRows },
    { count: rosterUnclaimedCount },
  ] = await Promise.all([
    supabase
      .from("institutions")
      .select("id, name, short_name, allowed_email_domains, settings")
      .eq("id", institutionId)
      .single(),
    supabase
      .from("departments")
      .select("id, code, name, description")
      .eq("institution_id", institutionId)
      .order("code", { ascending: true }),
    supabase
      .from("academic_years")
      .select("id, name, starts_on, ends_on, is_current")
      .eq("institution_id", institutionId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("academic_terms")
      .select("id, academic_year_id, name, term_number, starts_on, ends_on, is_current")
      .eq("institution_id", institutionId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("institution_memberships")
      .select("id, user_id, role, status, institutional_id_number, department_id, verification_note, created_at")
      .eq("institution_id", institutionId)
      .order("created_at", { ascending: false }),
    supabase
      .from("institutional_roster_entries")
      .select("id", { count: "exact", head: true })
      .eq("institution_id", institutionId)
      .is("claimed_by_user_id", null),
  ]);

  if (!inst) {
    return (
      <EmptyState
        icon={Building2}
        title="Institution not found"
        description="Unable to load institution configuration."
      />
    );
  }

  const pendingRows = (membershipRows ?? []).filter(
    (m) => m.status === "pending_verification",
  );
  const pendingUserIds = Array.from(new Set(pendingRows.map((p) => p.user_id)));
  const { data: profileRows } =
    pendingUserIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", pendingUserIds)
      : { data: [] as { id: string; full_name: string; email: string }[] };

  const profileMap = new Map((profileRows ?? []).map((p) => [p.id, p]));
  const settingsObj = (inst.settings ?? {}) as Record<string, unknown>;

  return (
    <InstitutionConsole
      institution={{
        id: inst.id,
        name: inst.name,
        shortName: inst.short_name,
        allowedDomains: inst.allowed_email_domains,
        defaultThresholdPct: Number(settingsObj.default_attendance_threshold_pct ?? 75),
        defaultQrWindowMinutes: Number(settingsObj.default_qr_window_minutes ?? 10),
        qrRotationSeconds: Number(settingsObj.qr_rotation_seconds ?? 12),
      }}
      departments={deptRows ?? []}
      academicYears={(yearRows ?? []).map((y) => ({
        id: y.id,
        name: y.name,
        startsOn: y.starts_on,
        endsOn: y.ends_on,
        isCurrent: y.is_current,
      }))}
      academicTerms={(termRows ?? []).map((t) => ({
        id: t.id,
        academicYearId: t.academic_year_id,
        name: t.name,
        termNumber: t.term_number,
        startsOn: t.starts_on,
        endsOn: t.ends_on,
        isCurrent: t.is_current,
      }))}
      pendingMemberships={pendingRows.map((p) => ({
        id: p.id,
        userId: p.user_id,
        fullName: profileMap.get(p.user_id)?.full_name ?? "Applicant",
        email: profileMap.get(p.user_id)?.email ?? "",
        role: p.role,
        institutionalIdNumber: p.institutional_id_number,
        departmentId: p.department_id,
        note: p.verification_note,
        createdAt: p.created_at,
      }))}
      activeMemberCount={(membershipRows ?? []).filter((m) => m.status === "active").length}
      rosterUnclaimedCount={rosterUnclaimedCount ?? 0}
    />
  );
}
