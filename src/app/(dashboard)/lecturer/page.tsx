import { BookOpen } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/shared/empty-state";
import {
  LecturerDashboard,
  type LecturerCorrectionItem,
  type LecturerOfferingItem,
  type LecturerSessionItem,
} from "@/features/lecturer/components/lecturer-dashboard";
import { requireRoleContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Lecturer Dashboard",
};

export default async function LecturerPage() {
  const { ctx, activeMembership } = await requireRoleContext([
    "lecturer",
    "department_admin",
    "institution_admin",
  ]);
  const supabase = await createSupabaseServerClient();

  let offeringsQuery = supabase
    .from("course_offerings")
    .select("id, course_id, academic_term_id, section_id, institution_id")
    .eq("status", "active");

  // Lecturers see specifically assigned offerings unless acting as Super/Institution Admin
  if (!ctx.user.isSuperAdmin && activeMembership?.role === "lecturer") {
    const { data: assigned } = await supabase
      .from("course_lecturers")
      .select("course_offering_id")
      .eq("lecturer_user_id", ctx.user.id);
    const ids = (assigned ?? []).map((a) => a.course_offering_id);
    if (ids.length === 0) {
      return (
        <EmptyState
          icon={BookOpen}
          title="No assigned course offerings yet"
          description="Ask your Department Administrator to assign your account to your courses for the active semester."
        />
      );
    }
    offeringsQuery = offeringsQuery.in("id", ids);
  } else if (activeMembership?.institutionId) {
    offeringsQuery = offeringsQuery.eq("institution_id", activeMembership.institutionId);
  }

  const { data: offeringRows } = await offeringsQuery;
  const offeringIds = (offeringRows ?? []).map((o) => o.id);
  const courseIds = Array.from(new Set((offeringRows ?? []).map((o) => o.course_id)));
  const termIds = Array.from(new Set((offeringRows ?? []).map((o) => o.academic_term_id)));
  const sectionIds = Array.from(new Set((offeringRows ?? []).map((o) => o.section_id)));

  const [
    { data: courseRows },
    { data: termRows },
    { data: sectionRows },
    { data: enrollmentRows },
    { data: scheduleRows },
    { data: sessionRows },
  ] = await Promise.all([
    courseIds.length > 0
      ? supabase.from("courses").select("id, code, title").in("id", courseIds)
      : Promise.resolve({ data: [] as { id: string; code: string; title: string }[] }),
    termIds.length > 0
      ? supabase.from("academic_terms").select("id, name").in("id", termIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    sectionIds.length > 0
      ? supabase.from("sections").select("id, name, year_of_study").in("id", sectionIds)
      : Promise.resolve({ data: [] as { id: string; name: string; year_of_study: number }[] }),
    offeringIds.length > 0
      ? supabase
          .from("enrollments")
          .select("course_offering_id")
          .in("course_offering_id", offeringIds)
          .eq("status", "enrolled")
      : Promise.resolve({ data: [] as { course_offering_id: string }[] }),
    offeringIds.length > 0
      ? supabase
          .from("class_schedules")
          .select("course_offering_id, day_of_week, starts_at_time, ends_at_time, room_label")
          .in("course_offering_id", offeringIds)
      : Promise.resolve({
          data: [] as {
            course_offering_id: string;
            day_of_week: number;
            starts_at_time: string;
            ends_at_time: string;
            room_label: string;
          }[],
        }),
    offeringIds.length > 0
      ? supabase
          .from("attendance_sessions")
          .select("id, title, course_offering_id, status, starts_at, closes_at")
          .in("course_offering_id", offeringIds)
          .order("starts_at", { ascending: false })
          .limit(30)
      : Promise.resolve({
          data: [] as {
            id: string;
            title: string;
            course_offering_id: string | null;
            status: "open" | "closed" | "cancelled";
            starts_at: string;
            closes_at: string;
          }[],
        }),
  ]);

  const courseMap = new Map((courseRows ?? []).map((c) => [c.id, c]));
  const termMap = new Map((termRows ?? []).map((t) => [t.id, t]));
  const sectionMap = new Map((sectionRows ?? []).map((s) => [s.id, s]));

  const offerings: LecturerOfferingItem[] = (offeringRows ?? []).map((o) => {
    const course = courseMap.get(o.course_id);
    const term = termMap.get(o.academic_term_id);
    const sec = sectionMap.get(o.section_id);
    return {
      id: o.id,
      courseCode: course?.code ?? "COURSE",
      courseTitle: course?.title ?? "Course",
      termName: term?.name ?? "Term",
      sectionLabel: sec ? `Y${sec.year_of_study} ${sec.name}` : "Section",
      enrolledCount: (enrollmentRows ?? []).filter((e) => e.course_offering_id === o.id).length,
      schedules: (scheduleRows ?? [])
        .filter((sc) => sc.course_offering_id === o.id)
        .map((sc) => ({
          dayOfWeek: sc.day_of_week,
          start: sc.starts_at_time,
          end: sc.ends_at_time,
          room: sc.room_label,
        })),
    };
  });

  const sessionIds = (sessionRows ?? []).map((s) => s.id);
  const [{ data: recordRows }, { data: participantRows }, { data: correctionRows }] =
    await Promise.all([
      sessionIds.length > 0
        ? supabase
            .from("attendance_records")
            .select("session_id, status")
            .in("session_id", sessionIds)
        : Promise.resolve({ data: [] as { session_id: string; status: string }[] }),
      sessionIds.length > 0
        ? supabase
            .from("attendance_session_participants")
            .select("session_id")
            .in("session_id", sessionIds)
        : Promise.resolve({ data: [] as { session_id: string }[] }),
      sessionIds.length > 0
        ? supabase
            .from("correction_requests")
            .select(
              "id, session_id, student_user_id, previous_status, requested_status, reason, evidence_note, created_at",
            )
            .in("session_id", sessionIds)
            .eq("status", "pending")
            .order("created_at", { ascending: false })
        : Promise.resolve({
            data: [] as {
              id: string;
              session_id: string;
              student_user_id: string;
              previous_status: string;
              requested_status: "present" | "excused";
              reason: string;
              evidence_note: string | null;
              created_at: string;
            }[],
          }),
    ]);

  const offeringMap = new Map(offerings.map((o) => [o.id, o]));
  const sessionMap = new Map((sessionRows ?? []).map((s) => [s.id, s]));

  const sessions: LecturerSessionItem[] = (sessionRows ?? []).map((s) => {
    const off = s.course_offering_id ? offeringMap.get(s.course_offering_id) : undefined;
    const recs = (recordRows ?? []).filter((r) => r.session_id === s.id);
    const partCount = (participantRows ?? []).filter((p) => p.session_id === s.id).length;
    return {
      id: s.id,
      title: s.title,
      courseLabel: off ? `${off.courseCode} · ${off.sectionLabel}` : "Course Session",
      status: s.status,
      startsAt: s.starts_at,
      closesAt: s.closes_at,
      presentCount: recs.filter((r) => r.status === "present").length,
      absentCount: recs.filter((r) => r.status === "absent").length,
      totalParticipants: Math.max(partCount, recs.length),
    };
  });

  const corrStudentIds = Array.from(
    new Set((correctionRows ?? []).map((c) => c.student_user_id)),
  );
  const { data: studentProfiles } =
    corrStudentIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", corrStudentIds)
      : { data: [] as { id: string; full_name: string; email: string }[] };
  const studentProfileMap = new Map((studentProfiles ?? []).map((p) => [p.id, p]));

  const pendingCorrections: LecturerCorrectionItem[] = (correctionRows ?? []).map((c) => ({
    id: c.id,
    sessionTitle: sessionMap.get(c.session_id)?.title ?? "Session",
    studentName: studentProfileMap.get(c.student_user_id)?.full_name ?? "Student",
    studentEmail: studentProfileMap.get(c.student_user_id)?.email ?? "",
    requestedStatus: c.requested_status,
    previousStatus: c.previous_status,
    reason: c.reason,
    evidenceNote: c.evidence_note,
    createdAt: c.created_at,
  }));

  return (
    <LecturerDashboard
      offerings={offerings}
      sessions={sessions}
      pendingCorrections={pendingCorrections}
      defaultQrWindowMinutes={10}
      defaultRotationSeconds={12}
    />
  );
}
