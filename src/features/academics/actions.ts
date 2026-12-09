"use server";

import { revalidatePath } from "next/cache";

import { assertApiRole, AuthorizationError } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  assignLecturerSchema,
  createClassScheduleSchema,
  createCourseOfferingSchema,
  createCourseSchema,
  createSectionSchema,
  enrollStudentSchema,
} from "@/lib/validation/academics";
import { formatZodError, type ActionResult } from "@/lib/validation/common";

export async function createSectionAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin", "department_admin"]);
    const parsed = createSectionSchema.safeParse({
      institutionId: formData.get("institutionId"),
      departmentId: formData.get("departmentId"),
      academicYearId: formData.get("academicYearId"),
      name: formData.get("name"),
      yearOfStudy: formData.get("yearOfStudy"),
      programType: formData.get("programType") || "Regular",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sections")
      .insert({
        institution_id: parsed.data.institutionId,
        department_id: parsed.data.departmentId,
        academic_year_id: parsed.data.academicYearId,
        name: parsed.data.name,
        year_of_study: parsed.data.yearOfStudy,
        program_type: parsed.data.programType,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create section." };
    }

    revalidatePath("/department");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error creating section." };
  }
}

export async function createCourseAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin", "department_admin"]);
    const parsed = createCourseSchema.safeParse({
      institutionId: formData.get("institutionId"),
      departmentId: formData.get("departmentId"),
      code: formData.get("code"),
      title: formData.get("title"),
      creditHours: formData.get("creditHours") || 3,
      description: formData.get("description") || undefined,
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("courses")
      .insert({
        institution_id: parsed.data.institutionId,
        department_id: parsed.data.departmentId,
        code: parsed.data.code,
        title: parsed.data.title,
        credit_hours: parsed.data.creditHours,
        description: parsed.data.description ?? null,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create catalog course." };
    }

    revalidatePath("/department");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error creating course." };
  }
}

export async function createCourseOfferingAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin", "department_admin"]);
    const parsed = createCourseOfferingSchema.safeParse({
      institutionId: formData.get("institutionId"),
      departmentId: formData.get("departmentId"),
      courseId: formData.get("courseId"),
      academicTermId: formData.get("academicTermId"),
      sectionId: formData.get("sectionId"),
      minAttendancePct: formData.get("minAttendancePct"),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("course_offerings")
      .insert({
        institution_id: parsed.data.institutionId,
        department_id: parsed.data.departmentId,
        course_id: parsed.data.courseId,
        academic_term_id: parsed.data.academicTermId,
        section_id: parsed.data.sectionId,
        min_attendance_pct: parsed.data.minAttendancePct,
        status: "active",
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create course offering." };
    }

    revalidatePath("/department");
    revalidatePath("/lecturer");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error creating offering." };
  }
}

export async function addClassScheduleAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin", "department_admin", "lecturer"]);
    const parsed = createClassScheduleSchema.safeParse({
      institutionId: formData.get("institutionId"),
      courseOfferingId: formData.get("courseOfferingId"),
      dayOfWeek: formData.get("dayOfWeek"),
      startsAtTime: formData.get("startsAtTime"),
      endsAtTime: formData.get("endsAtTime"),
      roomLabel: formData.get("roomLabel"),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("class_schedules")
      .insert({
        institution_id: parsed.data.institutionId,
        course_offering_id: parsed.data.courseOfferingId,
        day_of_week: parsed.data.dayOfWeek,
        starts_at_time: parsed.data.startsAtTime,
        ends_at_time: parsed.data.endsAtTime,
        room_label: parsed.data.roomLabel,
      })
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to save schedule." };
    }

    revalidatePath("/department");
    revalidatePath("/lecturer");
    revalidatePath("/student");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error adding schedule." };
  }
}

export async function assignLecturerAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin", "department_admin"]);
    const parsed = assignLecturerSchema.safeParse({
      institutionId: formData.get("institutionId"),
      courseOfferingId: formData.get("courseOfferingId"),
      lecturerUserId: formData.get("lecturerUserId"),
      isPrimary: formData.get("isPrimary") !== "false",
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("course_lecturers")
      .upsert(
        {
          institution_id: parsed.data.institutionId,
          course_offering_id: parsed.data.courseOfferingId,
          lecturer_user_id: parsed.data.lecturerUserId,
          is_primary: parsed.data.isPrimary,
        },
        { onConflict: "course_offering_id,lecturer_user_id" },
      )
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to assign lecturer." };
    }

    revalidatePath("/department");
    revalidatePath("/lecturer");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error assigning lecturer." };
  }
}

export async function enrollStudentAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await assertApiRole(["institution_admin", "department_admin"]);
    const parsed = enrollStudentSchema.safeParse({
      institutionId: formData.get("institutionId"),
      courseOfferingId: formData.get("courseOfferingId"),
      studentUserId: formData.get("studentUserId"),
    });
    if (!parsed.success) return formatZodError(parsed.error);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("enrollments")
      .upsert(
        {
          institution_id: parsed.data.institutionId,
          course_offering_id: parsed.data.courseOfferingId,
          student_user_id: parsed.data.studentUserId,
          status: "enrolled",
        },
        { onConflict: "course_offering_id,student_user_id" },
      )
      .select("id")
      .single();

    if (error || !data) {
      return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to enroll student." };
    }

    revalidatePath("/department");
    revalidatePath("/student");
    return { ok: true, data: { id: data.id } };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, code: "FORBIDDEN", message: err.message };
    }
    return { ok: false, code: "ERROR", message: "Unexpected error enrolling student." };
  }
}
