import { Activity } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/shared/empty-state";
import {
  AnalyticsConsole,
  type FlaggedRecordItem,
} from "@/features/analytics/components/analytics-console";
import {
  generateExplainableInsights,
  type AtRiskStudentItem,
  type OfferingAnalyticsSummary,
} from "@/lib/analytics/insights";
import { calculateCourseAttendanceMetrics } from "@/lib/attendance/metrics";
import { requireRoleContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AttendanceStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Analytics & Insights",
};

export default async function AnalyticsPage() {
  const { ctx, activeMembership } = await requireRoleContext([
    "institution_admin",
    "department_admin",
    "lecturer",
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
        icon={Activity}
        title="No institution context available"
        description="Verify your institutional membership to view analytics."
      />
    );
  }

  const [
    { data: offeringRows },
    { data: courseRows },
    { data: sectionRows },
    { data: sessionRows },
    { data: recordRows },
  ] = await Promise.all([
    supabase
      .from("course_offerings")
      .select("id, course_id, section_id, min_attendance_pct")
      .eq("institution_id", institutionId)
      .eq("status", "active"),
    supabase.from("courses").select("id, code, title").eq("institution_id", institutionId),
    supabase.from("sections").select("id, name, year_of_study").eq("institution_id", institutionId),
    supabase
      .from("attendance_sessions")
      .select("id, title, course_offering_id, status")
      .eq("institution_id", institutionId),
    supabase
      .from("attendance_records")
      .select("id, session_id, user_id, status, recorded_at, anomaly_flags, anomaly_resolution")
      .eq("institution_id", institutionId)
      .limit(2000),
  ]);

  const courseMap = new Map((courseRows ?? []).map((c) => [c.id, c]));
  const sectionMap = new Map((sectionRows ?? []).map((s) => [s.id, s]));
  const sessionMap = new Map((sessionRows ?? []).map((s) => [s.id, s]));

  const offerings: OfferingAnalyticsSummary[] = (offeringRows ?? []).map((o) => {
    const course = courseMap.get(o.course_id);
    const sec = sectionMap.get(o.section_id);
    const offeringSessionIds = new Set(
      (sessionRows ?? []).filter((s) => s.course_offering_id === o.id).map((s) => s.id),
    );
    const recs = (recordRows ?? []).filter((r) => offeringSessionIds.has(r.session_id));
    const attended = recs.filter((r) => r.status === "present" || r.status === "excused").length;
    const rate = recs.length > 0 ? Math.round((attended / recs.length) * 1000) / 10 : 100;

    return {
      offeringId: o.id,
      courseCode: course?.code ?? "COURSE",
      courseTitle: course?.title ?? "Course",
      sectionLabel: sec ? `Y${sec.year_of_study} ${sec.name}` : "Section",
      sessionCount: offeringSessionIds.size,
      presentOrExcusedCount: attended,
      totalRecordCount: recs.length,
      attendanceRatePct: rate,
    };
  });

  // Group records by (user_id, course_offering_id) for at-risk threshold calculation
  const offeringMap = new Map((offeringRows ?? []).map((o) => [o.id, o]));
  const studentCourseBuckets = new Map<string, { userId: string; offeringId: string; statuses: AttendanceStatus[] }>();

  for (const r of recordRows ?? []) {
    const sess = sessionMap.get(r.session_id);
    if (!sess?.course_offering_id) continue;
    const key = `${r.user_id}:${sess.course_offering_id}`;
    const existing = studentCourseBuckets.get(key) ?? {
      userId: r.user_id,
      offeringId: sess.course_offering_id,
      statuses: [],
    };
    existing.statuses.push(r.status);
    studentCourseBuckets.set(key, existing);
  }

  const flaggedRowsRaw = (recordRows ?? []).filter(
    (r) => Array.isArray(r.anomaly_flags) && r.anomaly_flags.length > 0,
  );
  const neededUserIds = Array.from(
    new Set([
      ...Array.from(studentCourseBuckets.values()).map((b) => b.userId),
      ...flaggedRowsRaw.map((f) => f.user_id),
    ]),
  );

  const { data: profiles } =
    neededUserIds.length > 0
      ? await supabase.from("profiles").select("id, full_name").in("id", neededUserIds)
      : { data: [] as { id: string; full_name: string }[] };
  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const atRiskStudents: AtRiskStudentItem[] = [];
  for (const bucket of studentCourseBuckets.values()) {
    const off = offeringMap.get(bucket.offeringId);
    const threshold = off?.min_attendance_pct ?? 75;
    const metrics = calculateCourseAttendanceMetrics(bucket.statuses, threshold);
    if (metrics.warningLevel === "below_threshold") {
      atRiskStudents.push({
        userId: bucket.userId,
        studentName: profileMap.get(bucket.userId) ?? "Student",
        courseCode: off ? courseMap.get(off.course_id)?.code ?? "COURSE" : "COURSE",
        attendancePct: metrics.attendancePct,
        thresholdPct: threshold,
        absentCount: metrics.absentCount,
        totalSessions: metrics.totalSessions,
      });
    }
  }

  const flaggedRecords: FlaggedRecordItem[] = flaggedRowsRaw.map((r) => ({
    recordId: r.id,
    studentName: profileMap.get(r.user_id) ?? "Student",
    sessionTitle: sessionMap.get(r.session_id)?.title ?? "Session",
    recordedAt: r.recorded_at,
    flags: r.anomaly_flags as { code: string; detail: string }[],
    resolution: r.anomaly_resolution,
  }));

  const totalRecs = (recordRows ?? []).length;
  const totalAttended = (recordRows ?? []).filter(
    (r) => r.status === "present" || r.status === "excused",
  ).length;
  const overallAttendancePct =
    totalRecs > 0 ? Math.round((totalAttended / totalRecs) * 1000) / 10 : 100;
  const closedSessionCount = (sessionRows ?? []).filter((s) => s.status === "closed").length;

  const insights = generateExplainableInsights({
    overallAttendancePct,
    closedSessionCount,
    offerings,
    atRiskStudents,
    unresolvedAnomalyCount: flaggedRecords.filter((f) => !f.resolution).length,
  });

  return (
    <AnalyticsConsole
      overallAttendancePct={overallAttendancePct}
      closedSessionCount={closedSessionCount}
      offerings={offerings}
      atRiskStudents={atRiskStudents}
      flaggedRecords={flaggedRecords}
      insights={insights}
    />
  );
}
