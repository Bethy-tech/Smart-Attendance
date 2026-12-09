import { Building2 } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/shared/empty-state";
import { DepartmentConsole } from "@/features/academics/components/department-console";
import { requireRoleContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Department & Courses",
};

export default async function DepartmentPage() {
  const { ctx, activeMembership } = await requireRoleContext([
    "institution_admin",
    "department_admin",
  ]);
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
        description="Verify your institutional membership first."
      />
    );
  }

  const [
    { data: deptRows },
    { data: yearRows },
    { data: termRows },
    { data: sectionRows },
    { data: courseRows },
    { data: offeringRows },
    { data: lecturerAssignments },
    { data: enrollmentRows },
    { data: scheduleRows },
    { data: memberRows },
  ] = await Promise.all([
    supabase
      .from("departments")
      .select("id, code, name")
      .eq("institution_id", institutionId)
      .order("code"),
    supabase
      .from("academic_years")
      .select("id, name")
      .eq("institution_id", institutionId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("academic_terms")
      .select("id, name")
      .eq("institution_id", institutionId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("sections")
      .select("id, department_id, name, year_of_study, program_type")
      .eq("institution_id", institutionId)
      .order("year_of_study"),
    supabase
      .from("courses")
      .select("id, department_id, code, title, credit_hours")
      .eq("institution_id", institutionId)
      .order("code"),
    supabase
      .from("course_offerings")
      .select("id, department_id, course_id, academic_term_id, section_id")
      .eq("institution_id", institutionId)
      .order("created_at", { ascending: false }),
    supabase
      .from("course_lecturers")
      .select("course_offering_id, lecturer_user_id")
      .eq("institution_id", institutionId),
    supabase
      .from("enrollments")
      .select("course_offering_id, status")
      .eq("institution_id", institutionId)
      .eq("status", "enrolled"),
    supabase
      .from("class_schedules")
      .select("course_offering_id, day_of_week, starts_at_time, ends_at_time, room_label")
      .eq("institution_id", institutionId),
    supabase
      .from("institution_memberships")
      .select("user_id, role, institutional_id_number")
      .eq("institution_id", institutionId)
      .eq("status", "active"),
  ]);

  const memberIds = Array.from(new Set((memberRows ?? []).map((m) => m.user_id)));
  const { data: profiles } =
    memberIds.length > 0
      ? await supabase.from("profiles").select("id, full_name, email").in("id", memberIds)
      : { data: [] as { id: string; full_name: string; email: string }[] };

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const courseMap = new Map((courseRows ?? []).map((c) => [c.id, c]));
  const termMap = new Map((termRows ?? []).map((t) => [t.id, t]));
  const sectionMap = new Map((sectionRows ?? []).map((s) => [s.id, s]));

  const lecturers = (memberRows ?? [])
    .filter((m) => m.role === "lecturer")
    .map((m) => ({
      userId: m.user_id,
      fullName: profileMap.get(m.user_id)?.full_name ?? "Lecturer",
      email: profileMap.get(m.user_id)?.email ?? "",
    }));

  const students = (memberRows ?? [])
    .filter((m) => m.role === "student")
    .map((m) => ({
      userId: m.user_id,
      fullName: profileMap.get(m.user_id)?.full_name ?? "Student",
      email: profileMap.get(m.user_id)?.email ?? "",
      idNumber: m.institutional_id_number,
    }));

  const offerings = (offeringRows ?? []).map((o) => {
    const course = courseMap.get(o.course_id);
    const term = termMap.get(o.academic_term_id);
    const sec = sectionMap.get(o.section_id);
    const assignedLectNames = (lecturerAssignments ?? [])
      .filter((la) => la.course_offering_id === o.id)
      .map((la) => profileMap.get(la.lecturer_user_id)?.full_name ?? "Lecturer");
    const enrolledCount = (enrollmentRows ?? []).filter(
      (en) => en.course_offering_id === o.id,
    ).length;
    const schedules = (scheduleRows ?? [])
      .filter((sc) => sc.course_offering_id === o.id)
      .map((sc) => ({
        dayOfWeek: sc.day_of_week,
        start: sc.starts_at_time,
        end: sc.ends_at_time,
        room: sc.room_label,
      }));

    return {
      id: o.id,
      departmentId: o.department_id,
      courseCode: course?.code ?? "COURSE",
      courseTitle: course?.title ?? "Course",
      termName: term?.name ?? "Term",
      sectionLabel: sec ? `Y${sec.year_of_study} ${sec.name}` : "Section",
      lecturers: assignedLectNames,
      enrolledCount,
      schedules,
    };
  });

  return (
    <DepartmentConsole
      institutionId={institutionId}
      departments={deptRows ?? []}
      academicYears={yearRows ?? []}
      academicTerms={termRows ?? []}
      sections={(sectionRows ?? []).map((s) => ({
        id: s.id,
        departmentId: s.department_id,
        name: s.name,
        yearOfStudy: s.year_of_study,
        programType: s.program_type,
      }))}
      courses={(courseRows ?? []).map((c) => ({
        id: c.id,
        departmentId: c.department_id,
        code: c.code,
        title: c.title,
        creditHours: Number(c.credit_hours),
      }))}
      offerings={offerings}
      lecturers={lecturers}
      students={students}
    />
  );
}
