"use client";

import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  FileEdit,
  Loader2,
  QrCode,
  ShieldAlert,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { MOTION_EASE_OUT_EXPO } from "@/components/motion/motion-tokens";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/motion/primitives";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import {
  AttendanceStatusBadge,
  type AttendanceStatusValue,
} from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { submitCorrectionRequestAction } from "@/features/attendance/actions";
import type { CourseAttendanceMetrics } from "@/lib/attendance/metrics";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface StudentCourseSummary {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  termName: string;
  sectionLabel: string;
  metrics: CourseAttendanceMetrics;
}

export interface StudentHistoryItem {
  recordId: string;
  sessionId: string;
  sessionTitle: string;
  courseLabel: string;
  status: AttendanceStatusValue;
  method: string;
  recordedAt: string;
}

export interface StudentUpcomingClass {
  courseCode: string;
  courseTitle: string;
  dayOfWeek: number;
  start: string;
  end: string;
  room: string;
  dayDelta: number;
}

export interface StudentCorrectionHistoryItem {
  id: string;
  sessionTitle: string;
  requestedStatus: string;
  status: "pending" | "approved" | "rejected";
  reason: string;
  reviewNote: string | null;
  createdAt: string;
}

interface StudentDashboardProps {
  courses: StudentCourseSummary[];
  history: StudentHistoryItem[];
  upcomingClasses: StudentUpcomingClass[];
  corrections: StudentCorrectionHistoryItem[];
}

export function StudentDashboard({
  courses,
  history,
  upcomingClasses,
  corrections,
}: StudentDashboardProps) {
  const [correctionTarget, setCorrectionTarget] = useState<StudentHistoryItem | null>(null);
  const [requestedStatus, setRequestedStatus] = useState<"present" | "excused">("excused");
  const [corrState, corrAction, corrPending] = useActionState(submitCorrectionRequestAction, null);

  const totalSessions = courses.reduce((sum, c) => sum + c.metrics.totalSessions, 0);
  const totalPresent = courses.reduce((sum, c) => sum + c.metrics.presentCount, 0);
  const totalAbsences = courses.reduce((sum, c) => sum + c.metrics.absentCount, 0);
  const totalExcused = courses.reduce((sum, c) => sum + c.metrics.excusedCount, 0);
  const overallPct =
    totalSessions === 0
      ? 100
      : Math.round(((totalPresent + totalExcused) / totalSessions) * 1000) / 10;

  const warningCourses = courses.filter((c) => c.metrics.warningLevel !== "healthy");

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <Badge variant="default">Student Attendance Portal</Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">My Attendance Overview</h1>
          <p className="mt-1 text-sm text-secondary-foreground">
            Track course attendance percentages, upcoming classes, threshold alerts, and correction requests.
          </p>
        </div>

        <Button asChild>
          <Link href="/student/scan">
            <QrCode className="size-4" />
            Scan Attendance QR
          </Link>
        </Button>
      </div>

      {warningCourses.length > 0 ? (
        <div className="flex items-start gap-3 rounded-lg border border-warning-border bg-warning-soft p-4 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <div className="space-y-1">
            <p className="font-semibold text-warning">
              Attendance Threshold Alert ({warningCourses.length} course
              {warningCourses.length > 1 ? "s" : ""})
            </p>
            <p className="text-secondary-foreground">
              {warningCourses
                .map(
                  (c) =>
                    `${c.courseCode} (${c.metrics.attendancePct}% vs ${c.metrics.thresholdPct}% required)`,
                )
                .join(" · ")}
            </p>
          </div>
        </div>
      ) : null}

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <StatCard
            label="Overall Attendance"
            value={`${overallPct}%`}
            hint={`${totalPresent} present · ${totalExcused} excused`}
            icon={CheckCircle2}
            tone={overallPct >= 75 ? "present" : "absent"}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Enrolled Courses" value={courses.length} icon={BookOpen} />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Total Absences"
            value={totalAbsences}
            icon={ShieldAlert}
            tone={totalAbsences > 0 ? "absent" : "default"}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Threshold Warnings"
            value={warningCourses.length}
            icon={AlertTriangle}
            tone={warningCourses.length > 0 ? "warning" : "default"}
          />
        </StaggerItem>
      </StaggerContainer>

      <Tabs defaultValue="courses">
        <TabsList className="flex-wrap">
          <TabsTrigger value="courses">Course Breakdown ({courses.length})</TabsTrigger>
          <TabsTrigger value="history">Attendance History ({history.length})</TabsTrigger>
          <TabsTrigger value="upcoming">Upcoming Classes ({upcomingClasses.length})</TabsTrigger>
          <TabsTrigger value="corrections">Corrections ({corrections.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="courses">
          {courses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No active course enrollments"
              description="Courses you are enrolled in for the current semester will display attendance percentages here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {courses.map((course) => {
                const { metrics } = course;
                const barColor =
                  metrics.warningLevel === "below_threshold"
                    ? "bg-absent"
                    : metrics.warningLevel === "approaching"
                      ? "bg-warning"
                      : "bg-present";

                return (
                  <Card key={course.offeringId}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-semibold text-primary">
                            {course.courseCode}
                          </span>
                          <CardTitle className="mt-0.5 text-base">{course.courseTitle}</CardTitle>
                        </div>
                        <Badge
                          variant={
                            metrics.warningLevel === "below_threshold"
                              ? "absent"
                              : metrics.warningLevel === "approaching"
                                ? "warning"
                                : "present"
                          }
                        >
                          <span className="font-mono tabular-nums">{metrics.attendancePct}%</span>
                        </Badge>
                      </div>
                      <CardDescription>
                        {course.termName} · {course.sectionLabel} · Min {metrics.thresholdPct}%
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, metrics.attendancePct)}%` }}
                          transition={{ duration: 0.45, ease: MOTION_EASE_OUT_EXPO }}
                          className={`h-full rounded-full ${barColor}`}
                        />
                      </div>
                      <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] tabular-nums text-secondary-foreground">
                        <span>Sessions: {metrics.totalSessions}</span>
                        <span>Present: {metrics.presentCount}</span>
                        <span>Excused: {metrics.excusedCount}</span>
                        <span>Absent: {metrics.absentCount}</span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Session Attendance History</CardTitle>
              <CardDescription>
                Submit a correction request on any absent record if a legitimate issue occurred.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {corrState?.ok ? (
                <div className="mb-3 rounded-md border border-present-border bg-present-soft p-2.5 text-xs text-present">
                  Correction request submitted and queued for instructor review.
                </div>
              ) : null}

              {history.length === 0 ? (
                <EmptyState
                  icon={QrCode}
                  title="No attendance records yet"
                  description="Your scanned QR check-ins and finalized class session records appear here."
                />
              ) : (
                <div className="divide-y divide-border">
                  {history.map((item) => (
                    <div
                      key={item.recordId}
                      className="flex flex-col justify-between gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.sessionTitle}</p>
                        <p className="text-xs text-secondary-foreground">
                          {item.courseLabel} ·{" "}
                          <span className="font-mono">
                            {new Date(item.recordedAt).toLocaleString()}
                          </span>{" "}
                          · via {item.method}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <AttendanceStatusBadge status={item.status} />
                        {item.status === "absent" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setCorrectionTarget(item)}
                          >
                            <FileEdit className="size-3.5" />
                            Request Correction
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="upcoming">
          <Card>
            <CardHeader>
              <CardTitle>Upcoming Weekly Classes</CardTitle>
              <CardDescription>Derived from your enrolled course offering schedules.</CardDescription>
            </CardHeader>
            <CardContent>
              {upcomingClasses.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No weekly schedules published"
                  description="Class meeting times and rooms appear here once published by your department."
                />
              ) : (
                <div className="divide-y divide-border">
                  {upcomingClasses.map((cls, idx) => (
                    <div
                      key={`${cls.courseCode}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0"
                    >
                      <div>
                        <span className="font-mono font-semibold text-primary">
                          {cls.courseCode}
                        </span>{" "}
                        <span className="font-medium">{cls.courseTitle}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={cls.dayDelta === 0 ? "present" : "neutral"}>
                          {cls.dayDelta === 0 ? "Today" : DAY_NAMES[cls.dayOfWeek]}
                        </Badge>
                        <span className="font-mono tabular-nums text-secondary-foreground">
                          {cls.start.slice(0, 5)}–{cls.end.slice(0, 5)} · {cls.room}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="corrections">
          <Card>
            <CardHeader>
              <CardTitle>Correction Request History</CardTitle>
              <CardDescription>Track review outcomes from lecturers and administrators.</CardDescription>
            </CardHeader>
            <CardContent>
              {corrections.length === 0 ? (
                <EmptyState
                  icon={FileEdit}
                  title="No correction requests submitted"
                  description="Correction requests submitted from your attendance history appear here."
                />
              ) : (
                <div className="divide-y divide-border">
                  {corrections.map((c) => (
                    <div key={c.id} className="space-y-1 py-3 text-xs first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{c.sessionTitle}</span>
                        <Badge
                          variant={
                            c.status === "approved"
                              ? "present"
                              : c.status === "rejected"
                                ? "absent"
                                : "warning"
                          }
                        >
                          {c.status}
                        </Badge>
                      </div>
                      <p className="text-secondary-foreground">
                        Requested: <strong className="uppercase">{c.requestedStatus}</strong> ·{" "}
                        {c.reason}
                      </p>
                      {c.reviewNote ? (
                        <p className="text-muted-foreground">Reviewer note: {c.reviewNote}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Submit Correction Modal */}
      <Dialog
        open={Boolean(correctionTarget)}
        onOpenChange={(open) => !open && setCorrectionTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Attendance Correction</DialogTitle>
            <DialogDescription>
              Submit a formal review request for{" "}
              <strong>{correctionTarget?.sessionTitle}</strong>.
            </DialogDescription>
          </DialogHeader>

          <form
            action={async (fd) => {
              await corrAction(fd);
              setCorrectionTarget(null);
            }}
            className="space-y-3.5"
          >
            <input
              type="hidden"
              name="attendanceRecordId"
              value={correctionTarget?.recordId ?? ""}
            />
            <input type="hidden" name="requestedStatus" value={requestedStatus} />

            {corrState && !corrState.ok ? (
              <p className="text-xs text-absent">{corrState.message}</p>
            ) : null}

            <div className="space-y-1">
              <Label>Requested Status</Label>
              <Select
                value={requestedStatus}
                onValueChange={(v) => setRequestedStatus(v as "present" | "excused")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="excused">Excused Absence (medical / official duty)</SelectItem>
                  <SelectItem value="present">Present (technical issue during QR scan)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="corr-reason">Reason</Label>
              <Textarea
                id="corr-reason"
                name="reason"
                required
                placeholder="Explain clearly why your record should be updated..."
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="corr-evidence">Reference / Evidence Note (Optional)</Label>
              <Input
                id="corr-evidence"
                name="evidenceNote"
                placeholder="e.g. Clinic slip #204 or lecturer witnessed presence"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCorrectionTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={corrPending}>
                {corrPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Submit Correction Request"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
