"use client";

import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Loader2,
  MapPin,
  Play,
  QrCode,
  XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { reviewCorrectionRequestAction } from "@/features/attendance/actions";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface LecturerOfferingItem {
  id: string;
  courseCode: string;
  courseTitle: string;
  termName: string;
  sectionLabel: string;
  enrolledCount: number;
  schedules: { dayOfWeek: number; start: string; end: string; room: string }[];
}

export interface LecturerSessionItem {
  id: string;
  title: string;
  courseLabel: string;
  status: "open" | "closed" | "cancelled";
  startsAt: string;
  closesAt: string;
  presentCount: number;
  absentCount: number;
  totalParticipants: number;
}

export interface LecturerCorrectionItem {
  id: string;
  sessionTitle: string;
  studentName: string;
  studentEmail: string;
  requestedStatus: "present" | "excused";
  previousStatus: string;
  reason: string;
  evidenceNote: string | null;
  createdAt: string;
}

interface LecturerDashboardProps {
  offerings: LecturerOfferingItem[];
  sessions: LecturerSessionItem[];
  pendingCorrections: LecturerCorrectionItem[];
  defaultQrWindowMinutes: number;
  defaultRotationSeconds: number;
}

export function LecturerDashboard({
  offerings,
  sessions,
  pendingCorrections,
  defaultQrWindowMinutes,
  defaultRotationSeconds,
}: LecturerDashboardProps) {
  const router = useRouter();
  const [startTarget, setStartTarget] = useState<LecturerOfferingItem | null>(null);
  const [sessionTitle, setSessionTitle] = useState("");
  const [windowMinutes, setWindowMinutes] = useState(String(defaultQrWindowMinutes));
  const [rotationSeconds, setRotationSeconds] = useState(String(defaultRotationSeconds));
  const [requirePin, setRequirePin] = useState(false);
  const [requireGeofence, setRequireGeofence] = useState(false);
  const [geoLat, setGeoLat] = useState("");
  const [geoLng, setGeoLng] = useState("");
  const [geoRadius, setGeoRadius] = useState("80");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [reviewState, reviewAction, reviewPending] = useActionState(
    reviewCorrectionRequestAction,
    null,
  );

  const openSessionsCount = sessions.filter((s) => s.status === "open").length;
  const totalStudentsManaged = offerings.reduce((sum, o) => sum + o.enrolledCount, 0);

  const todayWeekday = new Date().getDay();
  const upcomingSchedules = offerings
    .flatMap((o) =>
      o.schedules.map((s) => ({
        offeringId: o.id,
        courseCode: o.courseCode,
        courseTitle: o.courseTitle,
        sectionLabel: o.sectionLabel,
        ...s,
        dayDelta: (s.dayOfWeek - todayWeekday + 7) % 7,
      })),
    )
    .sort((a, b) => a.dayDelta - b.dayDelta || a.start.localeCompare(b.start));

  const openStartDialog = (offering: LecturerOfferingItem) => {
    setStartTarget(offering);
    setSessionTitle(`${offering.courseCode} · ${new Date().toLocaleDateString()}`);
    setStartError(null);
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStartError("Geolocation is unavailable in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLat(pos.coords.latitude.toFixed(6));
        setGeoLng(pos.coords.longitude.toFixed(6));
        setStartError(null);
      },
      () => {
        setStartError("Unable to read browser location. Enter coordinates manually or disable geofencing.");
      },
    );
  };

  const handleCreateSession = async () => {
    if (!startTarget) return;
    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch("/api/sessions/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseOfferingId: startTarget.id,
          title: sessionTitle,
          windowMinutes: Number(windowMinutes),
          qrRotationSeconds: Number(rotationSeconds),
          requirePin,
          requireGeofence,
          geofenceLat: requireGeofence && geoLat ? Number(geoLat) : null,
          geofenceLng: requireGeofence && geoLng ? Number(geoLng) : null,
          geofenceRadiusMeters: requireGeofence ? Number(geoRadius) : null,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        data?: { sessionId: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setStartError(json.message ?? "Could not start session.");
        return;
      }

      setStartTarget(null);
      router.push(`/sessions/${json.data.sessionId}`);
    } catch {
      setStartError("Network error opening attendance session.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="border-b border-border pb-5">
        <Badge variant="default">Lecturer Workspace</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Classes, Live QR Sessions &amp; Corrections
        </h1>
        <p className="mt-1 text-sm text-secondary-foreground">
          Launch Smart QR attendance sessions, monitor live class check-ins, and review student correction requests.
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <StatCard label="Assigned Offerings" value={offerings.length} icon={BookOpen} />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Open Live Sessions"
            value={openSessionsCount}
            icon={QrCode}
            tone={openSessionsCount > 0 ? "present" : "default"}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Total Enrolled Seats" value={totalStudentsManaged} icon={ClipboardCheck} />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Pending Corrections"
            value={pendingCorrections.length}
            icon={AlertCircle}
            tone={pendingCorrections.length > 0 ? "warning" : "default"}
          />
        </StaggerItem>
      </StaggerContainer>

      <Tabs defaultValue="courses">
        <TabsList className="flex-wrap">
          <TabsTrigger value="courses">Assigned Courses ({offerings.length})</TabsTrigger>
          <TabsTrigger value="sessions">Sessions History ({sessions.length})</TabsTrigger>
          <TabsTrigger value="corrections">
            Correction Queue ({pendingCorrections.length})
          </TabsTrigger>
          <TabsTrigger value="schedule">Upcoming Schedule</TabsTrigger>
        </TabsList>

        <TabsContent value="courses">
          {offerings.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No course offerings assigned"
              description="Ask your Department Administrator to assign you to an active course offering."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {offerings.map((o) => (
                <Card key={o.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-semibold text-primary">
                          {o.courseCode}
                        </span>
                        <CardTitle className="mt-0.5 text-base">{o.courseTitle}</CardTitle>
                      </div>
                      <Badge variant="neutral">
                        {o.termName} · {o.sectionLabel}
                      </Badge>
                    </div>
                    <CardDescription className="font-mono tabular-nums">
                      {o.enrolledCount} enrolled students
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between gap-3">
                    <div className="text-xs text-secondary-foreground">
                      {o.schedules[0]
                        ? `${DAY_NAMES[o.schedules[0].dayOfWeek]} · ${o.schedules[0].room}`
                        : "No schedule slot configured"}
                    </div>
                    <Button size="sm" onClick={() => openStartDialog(o)}>
                      <Play className="size-3.5" />
                      Start QR Session
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="sessions">
          <Card>
            <CardHeader>
              <CardTitle>Recent &amp; Active Attendance Sessions</CardTitle>
              <CardDescription>
                Open any session control room to project QR codes, handle manual exceptions, or export CSV.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <EmptyState
                  icon={QrCode}
                  title="No sessions recorded yet"
                  description="Start a Smart QR session from one of your assigned courses."
                />
              ) : (
                <div className="divide-y divide-border">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{s.title}</span>
                          <Badge variant={s.status === "open" ? "present" : "neutral"}>
                            {s.status}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-secondary-foreground">
                          {s.courseLabel} · {new Date(s.startsAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="font-mono text-xs tabular-nums text-secondary-foreground">
                          {s.presentCount} present · {s.absentCount} absent / {s.totalParticipants}
                        </span>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/sessions/${s.id}`}>
                            Open Room
                            <ExternalLink className="size-3.5" />
                          </Link>
                        </Button>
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
              <CardTitle>Student Correction Requests</CardTitle>
              <CardDescription>
                Every approval or rejection updates the attendance record and writes an audit log entry.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {reviewState && !reviewState.ok ? (
                <p className="text-xs text-absent">{reviewState.message}</p>
              ) : null}

              {pendingCorrections.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No pending correction requests"
                  description="All submitted student attendance correction requests have been reviewed."
                />
              ) : (
                <div className="divide-y divide-border">
                  {pendingCorrections.map((req) => (
                    <div key={req.id} className="space-y-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">{req.studentName}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {req.studentEmail} · {req.sessionTitle}
                          </p>
                          <p className="mt-1 text-xs text-foreground">
                            Requested: <strong className="uppercase">{req.requestedStatus}</strong>{" "}
                            (was {req.previousStatus})
                          </p>
                          <p className="mt-1 text-xs text-secondary-foreground">
                            Reason: {req.reason}
                          </p>
                          {req.evidenceNote ? (
                            <p className="text-xs text-muted-foreground">
                              Evidence: {req.evidenceNote}
                            </p>
                          ) : null}
                        </div>
                        <Badge variant="warning">Pending</Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <form action={reviewAction} className="flex items-center gap-2">
                          <input type="hidden" name="requestId" value={req.id} />
                          <input type="hidden" name="decision" value="approved" />
                          <Input
                            name="reviewNote"
                            placeholder="Optional approval note"
                            className="h-8 w-52 text-xs"
                          />
                          <Button size="sm" type="submit" disabled={reviewPending}>
                            <CheckCircle2 className="size-3.5" />
                            Approve
                          </Button>
                        </form>
                        <form action={reviewAction}>
                          <input type="hidden" name="requestId" value={req.id} />
                          <input type="hidden" name="decision" value="rejected" />
                          <input
                            type="hidden"
                            name="reviewNote"
                            value="Rejected by course instructor"
                          />
                          <Button
                            size="sm"
                            variant="destructive"
                            type="submit"
                            disabled={reviewPending}
                          >
                            <XCircle className="size-3.5" />
                            Reject
                          </Button>
                        </form>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="schedule">
          <Card>
            <CardHeader>
              <CardTitle>Weekly Teaching Schedule</CardTitle>
              <CardDescription>Ordered starting from today ({DAY_NAMES[todayWeekday]}).</CardDescription>
            </CardHeader>
            <CardContent>
              {upcomingSchedules.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No schedules configured"
                  description="Weekly class slots configured in Department Administration appear here."
                />
              ) : (
                <div className="divide-y divide-border">
                  {upcomingSchedules.map((slot, idx) => (
                    <motion.div
                      key={`${slot.offeringId}-${idx}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-primary">
                          {slot.courseCode}
                        </span>{" "}
                        <span className="font-medium text-foreground">{slot.courseTitle}</span>{" "}
                        <span className="text-muted-foreground">({slot.sectionLabel})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={slot.dayDelta === 0 ? "present" : "neutral"}>
                          {slot.dayDelta === 0 ? "Today" : DAY_NAMES[slot.dayOfWeek]}
                        </Badge>
                        <span className="font-mono tabular-nums text-secondary-foreground">
                          {slot.start.slice(0, 5)}–{slot.end.slice(0, 5)} · {slot.room}
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Start Session Modal */}
      <Dialog open={Boolean(startTarget)} onOpenChange={(open) => !open && setStartTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start Smart QR Attendance Session</DialogTitle>
            <DialogDescription>
              {startTarget?.courseCode} — {startTarget?.courseTitle} ({startTarget?.sectionLabel}).
              Opening a session captures the eligible student roster snapshot automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5">
            {startError ? (
              <div className="rounded-md border border-absent-border bg-absent-soft p-2.5 text-xs text-absent">
                {startError}
              </div>
            ) : null}

            <div className="space-y-1">
              <Label htmlFor="sess-title">Session Title</Label>
              <Input
                id="sess-title"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="sess-win">Window (minutes)</Label>
                <Input
                  id="sess-win"
                  type="number"
                  min={1}
                  max={180}
                  value={windowMinutes}
                  onChange={(e) => setWindowMinutes(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sess-rot">QR Rotation (seconds)</Label>
                <Input
                  id="sess-rot"
                  type="number"
                  min={5}
                  max={60}
                  value={rotationSeconds}
                  onChange={(e) => setRotationSeconds(e.target.value)}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={requirePin}
                onChange={(e) => setRequirePin(e.target.checked)}
              />
              Require 4-digit Classroom PIN displayed on projector
            </label>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={requireGeofence}
                onChange={(e) => setRequireGeofence(e.target.checked)}
              />
              Enable optional room geofence proximity check (soft anomaly flagging only)
            </label>

            {requireGeofence ? (
              <div className="space-y-2 rounded-md border border-border bg-muted/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Room Coordinates</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUseCurrentLocation}
                  >
                    <MapPin className="size-3.5" />
                    Use My Location
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    placeholder="Lat (e.g. 8.885)"
                    value={geoLat}
                    onChange={(e) => setGeoLat(e.target.value)}
                  />
                  <Input
                    placeholder="Lng (e.g. 38.809)"
                    value={geoLng}
                    onChange={(e) => setGeoLng(e.target.value)}
                  />
                  <Input
                    type="number"
                    placeholder="Radius (m)"
                    value={geoRadius}
                    onChange={(e) => setGeoRadius(e.target.value)}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setStartTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => void handleCreateSession()} disabled={starting || !sessionTitle.trim()}>
              {starting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Opening Session...
                </>
              ) : (
                <>
                  <QrCode className="size-4" />
                  Open &amp; Project QR
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
