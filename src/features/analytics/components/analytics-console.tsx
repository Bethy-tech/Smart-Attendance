"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { motion } from "motion/react";

import { MOTION_EASE_OUT_EXPO } from "@/components/motion/motion-tokens";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/motion/primitives";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { resolveAnomalyAction } from "@/features/analytics/actions";
import type {
  AtRiskStudentItem,
  ExplainableInsight,
  OfferingAnalyticsSummary,
} from "@/lib/analytics/insights";

export interface FlaggedRecordItem {
  recordId: string;
  studentName: string;
  sessionTitle: string;
  recordedAt: string;
  flags: { code: string; detail: string }[];
  resolution: "cleared" | "confirmed_issue" | null;
}

interface AnalyticsConsoleProps {
  overallAttendancePct: number;
  closedSessionCount: number;
  offerings: OfferingAnalyticsSummary[];
  atRiskStudents: AtRiskStudentItem[];
  flaggedRecords: FlaggedRecordItem[];
  insights: ExplainableInsight[];
}

export function AnalyticsConsole({
  overallAttendancePct,
  closedSessionCount,
  offerings,
  atRiskStudents,
  flaggedRecords,
  insights,
}: AnalyticsConsoleProps) {
  const unresolvedCount = flaggedRecords.filter((f) => !f.resolution).length;

  const handleExportReport = () => {
    const header = "Course Code,Course Title,Section,Sessions,Attended Equivalent,Total Records,Attendance %";
    const rows = offerings.map((o) =>
      [
        o.courseCode,
        `"${o.courseTitle.replace(/"/g, '""')}"`,
        `"${o.sectionLabel}"`,
        o.sessionCount,
        o.presentOrExcusedCount,
        o.totalRecordCount,
        o.attendanceRatePct,
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "institutional-attendance-analytics.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <Badge variant="default">Analytics &amp; Intelligence</Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Attendance Insights &amp; Anomaly Review
          </h1>
          <p className="mt-1 text-sm text-secondary-foreground">
            Explainable institutional metrics, threshold alerts, and human-reviewed soft anomaly queues.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleExportReport}>
          <Download className="size-3.5" />
          Export Summary CSV
        </Button>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <StatCard
            label="Aggregate Attendance"
            value={`${overallAttendancePct}%`}
            icon={Activity}
            tone={overallAttendancePct >= 75 ? "present" : "warning"}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Finalized Sessions" value={closedSessionCount} icon={CheckCircle2} />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Below Threshold"
            value={atRiskStudents.length}
            icon={Users}
            tone={atRiskStudents.length > 0 ? "absent" : "default"}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Pending Anomaly Reviews"
            value={unresolvedCount}
            icon={AlertTriangle}
            tone={unresolvedCount > 0 ? "warning" : "default"}
          />
        </StaggerItem>
      </StaggerContainer>

      {/* Explainable Insights */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <CardTitle>Explainable Attendance Insights</CardTitle>
          </div>
          <CardDescription>
            Evidence-cited observations derived from real attendance records—advisory only, never punitive.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {insights.map((insight) => (
            <div
              key={insight.id}
              className="rounded-md border border-border bg-muted/40 p-3.5 text-xs space-y-1.5"
            >
              <div className="flex items-center gap-2">
                {insight.severity === "critical" ? (
                  <ShieldAlert className="size-4 text-absent" />
                ) : insight.severity === "warning" ? (
                  <AlertTriangle className="size-4 text-warning" />
                ) : (
                  <Info className="size-4 text-primary" />
                )}
                <span className="font-semibold text-foreground">{insight.title}</span>
              </div>
              <p className="text-secondary-foreground">{insight.explanation}</p>
              <p className="text-[11px] font-medium text-foreground">
                Recommendation: <span className="font-normal text-secondary-foreground">{insight.recommendation}</span>
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Tabs defaultValue="offerings">
        <TabsList className="flex-wrap">
          <TabsTrigger value="offerings">Course Comparison ({offerings.length})</TabsTrigger>
          <TabsTrigger value="at-risk">At-Risk Cohort ({atRiskStudents.length})</TabsTrigger>
          <TabsTrigger value="anomalies">Anomaly Review ({flaggedRecords.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="offerings">
          <Card>
            <CardHeader>
              <CardTitle>Course Offering Attendance Rates</CardTitle>
              <CardDescription>Computed from recorded session outcomes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {offerings.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No offering metrics available"
                  description="Course comparison bars appear once offerings have attendance sessions."
                />
              ) : (
                offerings.map((o) => (
                  <div key={o.offeringId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">
                        <span className="font-mono text-primary">{o.courseCode}</span> ·{" "}
                        {o.courseTitle} ({o.sectionLabel})
                      </span>
                      <span className="font-mono tabular-nums text-foreground">
                        {o.attendanceRatePct}% ({o.sessionCount} sessions)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, o.attendanceRatePct)}%` }}
                        transition={{ duration: 0.45, ease: MOTION_EASE_OUT_EXPO }}
                        className={`h-full rounded-full ${
                          o.attendanceRatePct < 75 ? "bg-absent" : "bg-primary"
                        }`}
                      />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="at-risk">
          <Card>
            <CardHeader>
              <CardTitle>Students Below Minimum Attendance Threshold</CardTitle>
              <CardDescription>
                Supports early advisor outreach before exam eligibility cutoffs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {atRiskStudents.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No students below threshold"
                  description="All students with recorded sessions currently meet minimum attendance thresholds."
                />
              ) : (
                <div className="divide-y divide-border">
                  {atRiskStudents.map((s, idx) => (
                    <div
                      key={`${s.userId}-${s.courseCode}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{s.studentName}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {s.courseCode} · {s.absentCount} absences in {s.totalSessions} sessions
                        </p>
                      </div>
                      <Badge variant="absent">
                        <span className="font-mono tabular-nums">
                          {s.attendancePct}% / {s.thresholdPct}%
                        </span>
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="anomalies">
          <Card>
            <CardHeader>
              <CardTitle>Soft Anomaly Review Queue</CardTitle>
              <CardDescription>
                Review check-ins flagged by optional geofencing or late-window submission signals.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {flaggedRecords.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No flagged check-ins"
                  description="Records carrying optional geofence or timing flags appear here for human review."
                />
              ) : (
                <div className="divide-y divide-border">
                  {flaggedRecords.map((item) => (
                    <div
                      key={item.recordId}
                      className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold">{item.studentName}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {item.sessionTitle} · {new Date(item.recordedAt).toLocaleString()}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {item.flags.map((f, i) => (
                            <Badge key={i} variant="warning">
                              {f.code}: {f.detail}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.resolution ? (
                          <Badge
                            variant={item.resolution === "cleared" ? "present" : "absent"}
                          >
                            {item.resolution === "cleared" ? "Cleared" : "Confirmed Issue"}
                          </Badge>
                        ) : (
                          <>
                            <form action={resolveAnomalyAction.bind(null, item.recordId, "cleared")}>
                              <Button size="sm" variant="outline" type="submit">
                                Clear Flag
                              </Button>
                            </form>
                            <form
                              action={resolveAnomalyAction.bind(
                                null,
                                item.recordId,
                                "confirmed_issue",
                              )}
                            >
                              <Button size="sm" variant="destructive" type="submit">
                                Flag Issue
                              </Button>
                            </form>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageTransition>
  );
}
