export interface OfferingAnalyticsSummary {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  sectionLabel: string;
  sessionCount: number;
  presentOrExcusedCount: number;
  totalRecordCount: number;
  attendanceRatePct: number;
}

export interface AtRiskStudentItem {
  userId: string;
  studentName: string;
  courseCode: string;
  attendancePct: number;
  thresholdPct: number;
  absentCount: number;
  totalSessions: number;
}

export interface ExplainableInsight {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  explanation: string;
  recommendation: string;
}

/**
 * Generates transparent, evidence-grounded insights from real session and record aggregates.
 * Never automates punitive actions; designed solely to inform educators and advisors.
 */
export function generateExplainableInsights(params: {
  overallAttendancePct: number;
  closedSessionCount: number;
  offerings: OfferingAnalyticsSummary[];
  atRiskStudents: AtRiskStudentItem[];
  unresolvedAnomalyCount: number;
}): ExplainableInsight[] {
  const insights: ExplainableInsight[] = [];

  if (params.closedSessionCount === 0) {
    insights.push({
      id: "no-closed-sessions",
      severity: "info",
      title: "Baseline analytics awaiting closed sessions",
      explanation:
        "No finalized attendance sessions exist in this scope yet. Insights populate automatically once sessions close.",
      recommendation:
        "Run QR attendance sessions and close them at the end of class to establish complete attendance baselines.",
    });
    return insights;
  }

  const criticalCourses = params.offerings.filter(
    (o) => o.totalRecordCount > 0 && o.attendanceRatePct < 75,
  );
  if (criticalCourses.length > 0) {
    insights.push({
      id: "low-course-attendance",
      severity: "warning",
      title: `${criticalCourses.length} course offering(s) below 75% aggregate attendance`,
      explanation: `Observed lower attendance in ${criticalCourses
        .slice(0, 3)
        .map((c) => `${c.courseCode} (${c.attendanceRatePct}%)`)
        .join(", ")}.`,
      recommendation:
        "Verify class schedules and follow up with enrolled students to identify timetable conflicts or technical barriers.",
    });
  } else {
    insights.push({
      id: "healthy-aggregate",
      severity: "info",
      title: `Aggregate attendance stands at ${params.overallAttendancePct}%`,
      explanation: `Across ${params.closedSessionCount} finalized session(s), average participation meets institutional baseline standards.`,
      recommendation: "Continue monitoring per-student threshold alerts weekly.",
    });
  }

  if (params.atRiskStudents.length > 0) {
    insights.push({
      id: "at-risk-students",
      severity: "critical",
      title: `${params.atRiskStudents.length} student record(s) below minimum threshold`,
      explanation:
        "These students have crossed or dropped below their course minimum attendance percentage across recorded sessions.",
      recommendation:
        "Send early advisory notices and review pending correction requests before applying academic penalties.",
    });
  }

  if (params.unresolvedAnomalyCount > 0) {
    insights.push({
      id: "anomaly-review",
      severity: "warning",
      title: `${params.unresolvedAnomalyCount} check-in(s) carry soft review flags`,
      explanation:
        "Soft flags indicate optional geofence distance mismatches or check-ins recorded seconds before session closure.",
      recommendation:
        "Inspect flagged records in the Anomaly Review Queue; clear benign GPS indoor drift rather than assuming misconduct.",
    });
  }

  return insights;
}
