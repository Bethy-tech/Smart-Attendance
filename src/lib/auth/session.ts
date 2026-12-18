import { getEnvStatus } from "@/lib/env";
import { createServerClient } from "@/lib/neon/server";
import type { InstitutionRole, MembershipStatus } from "@/types/database";

export interface UserMembershipContext {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionShortName: string;
  departmentId: string | null;
  institutionalIdNumber: string | null;
  role: InstitutionRole;
  status: MembershipStatus;
}

export interface OrganizationContext {
  organizationId: string;
  organizationName: string;
  role: "organizer" | "member";
}

export interface AuthSessionContext {
  databaseConfigured: boolean;
  user: {
    id: string;
    email: string;
    fullName: string;
    isSuperAdmin: boolean;
  } | null;
  memberships: UserMembershipContext[];
  organizations: OrganizationContext[];
}

/**
 * Loads the authenticated user, global profile, and all institutional/organization contexts
 * directly from Supabase using RLS-scoped server queries.
 */
export async function getAuthSessionContext(): Promise<AuthSessionContext> {
  const envStatus = getEnvStatus();
  if (!envStatus.isDatabaseConfigured) {
    return {
      databaseConfigured: false,
      user: null,
      memberships: [],
      organizations: [],
    };
  }

  const db = await createServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return {
      databaseConfigured: true,
      user: null,
      memberships: [],
      organizations: [],
    };
  }

  // Neon Auth owns the user record; make sure our profile row exists
  // (the DB trigger usually does this already, this is the safety net).
  await db.rpc("ensure_my_profile");

  const [{ data: profile }, { data: membershipRows }, { data: orgRows }] =
    await Promise.all([
      db
        .from("profiles")
        .select("id, email, full_name, is_super_admin")
        .eq("id", user.id)
        .maybeSingle(),
      db
        .from("institution_memberships")
        .select(
          "id, institution_id, department_id, institutional_id_number, role, status",
        )
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }),
      db
        .from("organization_memberships")
        .select("organization_id, role, status")
        .eq("user_id", user.id)
        .eq("status", "active"),
    ]);

  const instIds = Array.from(
    new Set((membershipRows ?? []).map((row) => row.institution_id)),
  );
  const orgIds = Array.from(
    new Set((orgRows ?? []).map((row) => row.organization_id)),
  );

  const [{ data: instRows }, { data: orgLookupRows }] = await Promise.all([
    instIds.length > 0
      ? db
          .from("institutions")
          .select("id, name, short_name")
          .in("id", instIds)
      : Promise.resolve({ data: [] as { id: string; name: string; short_name: string }[] }),
    orgIds.length > 0
      ? db
          .from("organizations")
          .select("id, name")
          .in("id", orgIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);

  const instMap = new Map(
    (instRows ?? []).map((inst) => [inst.id, inst]),
  );
  const orgMap = new Map(
    (orgLookupRows ?? []).map((org) => [org.id, org]),
  );

  const memberships: UserMembershipContext[] = (membershipRows ?? []).map(
    (row) => {
      const inst = instMap.get(row.institution_id);
      return {
        id: row.id,
        institutionId: row.institution_id,
        institutionName: inst?.name ?? "Institution",
        institutionShortName: inst?.short_name ?? "INST",
        departmentId: row.department_id,
        institutionalIdNumber: row.institutional_id_number,
        role: row.role,
        status: row.status,
      };
    },
  );

  const organizations: OrganizationContext[] = (orgRows ?? []).map((row) => ({
    organizationId: row.organization_id,
    organizationName: orgMap.get(row.organization_id)?.name ?? "Organization",
    role: row.role,
  }));

  return {
    databaseConfigured: true,
    user: {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      fullName: profile?.full_name ?? user.name ?? user.email?.split("@")[0] ?? "User",
      isSuperAdmin: profile?.is_super_admin ?? false,
    },
    memberships,
    organizations,
  };
}
