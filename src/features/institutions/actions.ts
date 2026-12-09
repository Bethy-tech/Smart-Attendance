"use server";

import { revalidatePath } from "next/cache";

import { assertApiRole, AuthorizationError } from "@/lib/auth/guards";
import { getAuthSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createAcademicTermSchema,
  createAcademicYearSchema,
  createDepartmentSchema,
  createInstitutionSchema,
  parseRosterCsv,
  reviewMembershipSchema,
  updateInstitutionPolicySchema,
} from "@/lib/validation/academics";
import { formatZodError, type ActionResult } from "@/lib/validation/common";

export async function createInstitutionAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAuthSessionContext();
  if (!ctx.user?.isSuperAdmin) {
    return { ok: false, code: "FORBIDDEN", message: "Super Admin privileges required." };
  }

  const parsed = createInstitutionSchema.safeParse({
    name: formData.get("name"),
    shortName: formData.get("shortName"),
    slug: formData.get("slug"),
    country: formData.get("country") || "Ethiopia",
    city: formData.get("city") || "Addis Ababa",
    allowedEmailDomains: formData.get("allowedEmailDomains") || "",
  });

  if (!parsed.success) return formatZodError(parsed.error);

  const domains = (parsed.data.allowedEmailDomains ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("institutions")
    .insert({
      name: parsed.data.name,
      short_name: parsed.data.shortName,
      slug: parsed.data.slug,
      country: parsed.data.country,
      city: parsed.data.city,
      allowed_email_domains: domains,
      created_by: ctx.user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      code: "DB_ERROR",
      message: error?.message ?? "Failed to create institution.",
    };
  }

  revalidatePath("/super-admin");
  revalidatePath("/onboarding");
  return { ok: true, data: { id: data.id } };
}

export async function updateInstitutionPolicyAction(
  _prevState: ActionResult<{ updated: boolean }> | null,
  formData: FormData,
): Promise<ActionResult<{ updated: boolean }>> {
  try {
    const { ctx } = await assertApiRole(["institution_admin"]);
    const parsed = updateInstitutionPolicySchema.safeParse({
      institutionId: formData.get("institutionId"),
      defaultAttendanceThresholdPct: formData.get("defaultAttendanceThresholdPct"),
      defaultQrWindowMinutes: formData.get("defaultQrWindowMinutes"),
      qrRotationSeconds: formData.get("qrRotationSeconds"),
      allowedEmailDomains: formData.get("allowedEmailDomains") || "",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    if (
      !ctx.user?.isSuperAdmin &&
      !ctx.memberships.some(
        (m) =>
          m.institutionId === parsed.data.institutionId &&
          m.role === "institution_admin" &&
          m.status === "active",
      )
    ) {
      return { ok: false, code: "FORBIDDEN", message: "Not authorized for this institution." };
    }

    const domains = (parsed.data.allowedEmailDomains ?? "")
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("institutions")
      .update({
        allowed_email_domains: domains,
        settings: {
          default_attendance_threshold_pct: parsed.data.defaultAttendanceThresholdPct,
          default_qr_window_minutes: parsed.data.defaultQrWindowMinutes,
          qr_rotation_seconds: parsed.data.qrRotationSeconds,
        },
      })
      .eq("id", parsed.data.institutionId);

    if (error) return { ok: false, code: "DB_ERROR", message: error.message };

    revalidatePath("/institution");
    return { ok: true, data: { updated: true } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error updating policy." };
  }
}

export async function createDepartmentAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin"]);
    const parsed = createDepartmentSchema.safeParse({
      institutionId: formData.get("institutionId"),
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") || undefined,
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("departments")
      .insert({
        institution_id: parsed.data.institutionId,
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to add department." };
    }

    revalidatePath("/institution");
    revalidatePath("/department");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error creating department." };
  }
}

export async function createAcademicYearAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin"]);
    const parsed = createAcademicYearSchema.safeParse({
      institutionId: formData.get("institutionId"),
      name: formData.get("name"),
      startsOn: formData.get("startsOn"),
      endsOn: formData.get("endsOn"),
      isCurrent: formData.get("isCurrent") === "on",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    if (parsed.data.isCurrent) {
      await supabase
        .from("academic_years")
        .update({ is_current: false })
        .eq("institution_id", parsed.data.institutionId);
    }

    const { data, error } = await supabase
      .from("academic_years")
      .insert({
        institution_id: parsed.data.institutionId,
        name: parsed.data.name,
        starts_on: parsed.data.startsOn,
        ends_on: parsed.data.endsOn,
        is_current: parsed.data.isCurrent,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create academic year." };
    }

    revalidatePath("/institution");
    revalidatePath("/department");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error creating academic year." };
  }
}

export async function createAcademicTermAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin"]);
    const parsed = createAcademicTermSchema.safeParse({
      institutionId: formData.get("institutionId"),
      academicYearId: formData.get("academicYearId"),
      name: formData.get("name"),
      termNumber: formData.get("termNumber"),
      startsOn: formData.get("startsOn"),
      endsOn: formData.get("endsOn"),
      isCurrent: formData.get("isCurrent") === "on",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    if (parsed.data.isCurrent) {
      await supabase
        .from("academic_terms")
        .update({ is_current: false })
        .eq("institution_id", parsed.data.institutionId);
    }

    const { data, error } = await supabase
      .from("academic_terms")
      .insert({
        institution_id: parsed.data.institutionId,
        academic_year_id: parsed.data.academicYearId,
        name: parsed.data.name,
        term_number: parsed.data.termNumber,
        starts_on: parsed.data.startsOn,
        ends_on: parsed.data.endsOn,
        is_current: parsed.data.isCurrent,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create term." };
    }

    revalidatePath("/institution");
    revalidatePath("/department");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error creating term." };
  }
}

export async function uploadRosterCsvAction(
  _prevState: ActionResult<{ importedCount: number }> | null,
  formData: FormData,
): Promise<ActionResult<{ importedCount: number }>> {
  try {
    const { ctx } = await assertApiRole(["institution_admin", "department_admin"]);
    const institutionId = String(formData.get("institutionId") ?? "");
    const rawCsv = String(formData.get("csvContent") ?? "");

    if (!institutionId) {
      return { ok: false, code: "VALIDATION_ERROR", message: "Institution ID is required." };
    }

    const parsed = parseRosterCsv(rawCsv);
    if (parsed.errors.length > 0) {
      return {
        ok: false,
        code: "CSV_PARSE_ERROR",
        message: `Line ${parsed.errors[0]!.line}: ${parsed.errors[0]!.message}`,
      };
    }

    if (parsed.rows.length === 0) {
      return { ok: false, code: "CSV_EMPTY", message: "No valid roster rows found." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: deptRows } = await supabase
      .from("departments")
      .select("id, code")
      .eq("institution_id", institutionId);

    const deptByCode = new Map(
      (deptRows ?? []).map((d) => [d.code.toUpperCase(), d.id]),
    );

    const inserts = parsed.rows.map((row) => ({
      institution_id: institutionId,
      department_id: row.departmentCode ? deptByCode.get(row.departmentCode) ?? null : null,
      institutional_id_number: row.institutionalIdNumber,
      email: row.email,
      full_name: row.fullName,
      intended_role: row.intendedRole,
      imported_by: ctx.user?.id ?? null,
    }));

    const { error } = await supabase
      .from("institutional_roster_entries")
      .upsert(inserts, {
        onConflict: "institution_id,institutional_id_number",
        ignoreDuplicates: false,
      });

    if (error) {
      return { ok: false, code: "DB_ERROR", message: error.message };
    }

    revalidatePath("/institution");
    return { ok: true, data: { importedCount: inserts.length } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error importing roster." };
  }
}

export async function reviewMembershipRequestAction(
  _prevState: ActionResult<{ status: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ status: string }>> {
  try {
    const { ctx } = await assertApiRole(["institution_admin"]);
    const parsed = reviewMembershipSchema.safeParse({
      membershipId: formData.get("membershipId"),
      decision: formData.get("decision"),
      departmentId: formData.get("departmentId") || undefined,
      note: formData.get("note") || undefined,
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data: membership, error: fetchErr } = await supabase
      .from("institution_memberships")
      .select("id, institution_id, user_id, department_id, role")
      .eq("id", parsed.data.membershipId)
      .single();

    if (fetchErr || !membership) {
      return { ok: false, code: "NOT_FOUND", message: "Membership request not found." };
    }

    const finalDeptId = parsed.data.departmentId || membership.department_id;

    const { error: updErr } = await supabase
      .from("institution_memberships")
      .update({
        status: parsed.data.decision,
        department_id: finalDeptId,
        verification_method: parsed.data.decision === "active" ? "admin_approved" : null,
        verification_note: parsed.data.note ?? null,
        verified_by: ctx.user?.id ?? null,
        verified_at: new Date().toISOString(),
      })
      .eq("id", membership.id);

    if (updErr) {
      return { ok: false, code: "DB_ERROR", message: updErr.message };
    }

    if (
      parsed.data.decision === "active" &&
      finalDeptId &&
      (membership.role === "department_admin" ||
        membership.role === "lecturer" ||
        membership.role === "student")
    ) {
      await supabase.from("department_assignments").upsert(
        {
          institution_id: membership.institution_id,
          department_id: finalDeptId,
          user_id: membership.user_id,
          role: membership.role,
        },
        { onConflict: "department_id,user_id,role" },
      );
    }

    revalidatePath("/institution");
    return { ok: true, data: { status: parsed.data.decision } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error reviewing membership." };
  }
}
