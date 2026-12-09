import type { Metadata } from "next";

import {
  StudentDashboard,
  type StudentCorrectionHistoryItem,
  type StudentCourseSummary,
  type StudentHistoryItem,
  type StudentUpcomingClass,
} from "@/features/student/components/student-dashboard";
import { calculateCourseAttendanceMetrics } from "@/lib/attendance/metrics";
import { requireAuthenticatedContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AttendanceStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "My Attendance",
};

export default async function StudentPage() {
  const ctx = await requireAuthenticatedContext();
  const supabase = await createSupabaseServerClient();

  const { data: enrollmentRows } = await supabase
    .from("enrollments")
    .select("course_offering_id, institution_id")
    .eq("student_user_id", ctx.user.id)
    .eq("status", "enrolled");

  const offeringIds = (enrollmentRows ?? []).map((e) => e.course_offering_id);

  const [
    { data: offeringRows },
    { data: recordRows },
    { data: scheduleRows },
    { data: correctionRows },
  ] = await Promise.all([
    offeringIds.length > 0
      ? supabase
          .from("course_offerings")
          .select("id, course_id, academic_term_id, section_id, min_attendance_pct, institution_id")
          .in("id", offeringIds)
      : Promise.resolve({
          data: [] as {
            id: string;
            course_id: string;
            academic_term_id: string;
            section_id: string;
            min_attendance_pct: number | null;
            institution_id: string;
          }[],
        }),
    supabase
      .from("attendance_records")
      .select("id, session_id, status, method, recorded_at")
      .eq("user_id", ctx.user.id)
      .order("recorded_at", { ascending: false })
      .limit(100),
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
    supabase
      .from("correction_requests")
      .select("id, session_id, requested_status, status, reason, review_note, created_at")
      .eq("student_user_id", ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const courseIds = Array.from(new Set((offeringRows ?? []).map((o) => o.course_id)));
  const termIds = Array.from(new Set((offeringRows ?? []).map((o) => o.academic_term_id)));
  const sectionIds = Array.from(new Set((offeringRows ?? []).map((o) => o.section_id)));
  const sessionIds = Array.from(
    new Set([
      ...(recordRows ?? []).map((r) => r.session_id),
      ...(correctionRows ?? []).map((c) => c.session_id),
    ]),
  );

  const [
    { data: courseRows },
    { data: termRows },
    { data: sectionRows },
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
    sessionIds.length > 0
      ? supabase
          .from("attendance_sessions")
          .select("id, title, course_offering_id, event_id")
          .in("id", sessionIds)
      : Promise.resolve({
          data: [] as {
            id: string;
            title: string;
            course_offering_id: string | null;
            event_id: string | null;
          }[],
        }),
  ]);

  const courseMap = new Map((courseRows ?? []).map((c) => [c.id, c]));
  const termMap = new Map((termRows ?? []).map((t) => [t.id, t]));
  const sectionMap = new Map((sectionRows ?? []).map((s) => [s.id, s]));
  const sessionMap = new Map((sessionRows ?? []).map((s) => [s.id, s]));

  const offeringMetaMap = new Map(
    (offeringRows ?? []).map((o) => [
      o.id,
      {
        code: courseMap.get(o.course_id)?.code ?? "COURSE",
        title: courseMap.get(o.course_id)?.title ?? "Course",
        termName: termMap.get(o.academic_term_id)?.name ?? "Term",
        sectionLabel: sectionMap.get(o.section_id)
          ? `Y${sectionMap.get(o.section_id)!.year_of_study} ${sectionMap.get(o.section_id)!.name}`
          : "Section",
        thresholdPct: o.min_attendance_pct ?? 75,
      },
    ]),
  );

  const courses: StudentCourseSummary[] = (offeringRows ?? []).map((o) => {
    const meta = offeringMetaMap.get(o.id)!;
    const statuses = (recordRows ?? [])
      .filter((r) => sessionMap.get(r.session_id)?.course_offering_id === o.id)
      .map((r) => r.status as AttendanceStatus);

    return {
      offeringId: o.id,
      courseCode: meta.code,
      courseTitle: meta.title,
      termName: meta.termName,
      sectionLabel: meta.sectionLabel,
      metrics: calculateCourseAttendanceMetrics(statuses, meta.thresholdPct),
    };
  });

  const history: StudentHistoryItem[] = (recordRows ?? []).map((r) => {
    const sess = sessionMap.get(r.session_id);
    const offMeta = sess?.course_offering_id
      ? offeringMetaMap.get(sess.course_offering_id)
      : undefined;
    return {
      recordId: r.id,
      sessionId: r.session_id,
      sessionTitle: sess?.title ?? "Session",
      courseLabel: offMeta
        ? `${offMeta.code} · ${offMeta.sectionLabel}`
        : sess?.event_id
          ? "Event / Club Session"
          : "Session",
      status: r.status,
      method: r.method,
      recordedAt: r.recorded_at,
    };
  });

  const today = new Date().getDay();
  const upcomingClasses: StudentUpcomingClass[] = (scheduleRows ?? [])
    .map((sc) => {
      const meta = offeringMetaMap.get(sc.course_offering_id);
      return {
        courseCode: meta?.code ?? "COURSE",
        courseTitle: meta?.title ?? "Course",
        dayOfWeek: sc.day_of_week,
        start: sc.starts_at_time,
        end: sc.ends_at_time,
        room: sc.room_label,
        dayDelta: (sc.day_of_week - today + 7) % 7,
      };
    })
    .sort((a, b) => a.dayDelta - b.dayDelta || a.start.localeCompare(b.start));

  const corrections: StudentCorrectionHistoryItem[] = (correctionRows ?? []).map((c) => ({
    id: c.id,
    sessionTitle: sessionMap.get(c.session_id)?.title ?? "Session",
    requestedStatus: c.requested_status,
    status: c.status,
    reason: c.reason,
    reviewNote: c.review_note,
    createdAt: c.created_at,
  }));

  return (
    <StudentDashboard
      courses={courses}
      history={history}
      upcomingClasses={upcomingClasses}
      corrections={corrections}
    />
  );
}
