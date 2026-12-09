"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  History,
  Lock,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { MOTION_EASE_OUT_EXPO } from "@/components/motion/motion-tokens";
import { PageTransition } from "@/components/motion/primitives";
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
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPublicEnvStatus } from "@/lib/env";

export interface SessionParticipantRow {
  userId: string;
  fullName: string;
  email: string;
  idNumber: string | null;
  status: AttendanceStatusValue | "unchecked";
  method: string | null;
  recordedAt: string | null;
  manualReason: string | null;
  anomalyFlags: { code: string; detail: string }[];
}

export interface SessionAuditRow {
  id: string;
  action: string;
  actorName: string;
  previousStatus: string | null;
  newStatus: string | null;
  reason: string | null;
  createdAt: string;
}

interface LiveSessionConsoleProps {
  session: {
    id: string;
    title: string;
    contextLabel: string;
    status: "open" | "closed" | "cancelled";
    startsAt: string;
    closesAt: string;
    closedAt: string | null;
    qrRotationSeconds: number;
    requirePin: boolean;
    roomPinCode: string | null;
    requireGeofence: boolean;
  };
  initialParticipants: SessionParticipantRow[];
  initialAuditLogs: SessionAuditRow[];
}

export function LiveSessionConsole({
  session,
  initialParticipants,
  initialAuditLogs,
}: LiveSessionConsoleProps) {
  const [sessionStatus, setSessionStatus] = useState(session.status);
  const [participants, setParticipants] = useState(initialParticipants);
  const [auditLogs] = useState(initialAuditLogs);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [rotationCountdown, setRotationCountdown] = useState(session.qrRotationSeconds);
  const [rotating, setRotating] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Manual exception dialog state
  const [manualTarget, setManualTarget] = useState<SessionParticipantRow | null>(null);
  const [manualStatus, setManualStatus] = useState<"present" | "absent" | "excused">("present");
  const [manualReason, setManualReason] = useState("");
  const [manualSubmitting, setManualSubmitting] = useState(false);

  const rotatingRef = useRef(false);
  const nextRotateAtRef = useRef<number>(0);

  const performTokenRotation = useCallback(
    async (showSpinner: boolean) => {
      if (rotatingRef.current || sessionStatus !== "open") return;
      rotatingRef.current = true;
      if (showSpinner) {
        setRotating(true);
        setErrorMsg(null);
      }
      try {
        const res = await fetch(`/api/sessions/${session.id}/rotate`, {
          method: "POST",
        });
        const json = (await res.json()) as {
          ok: boolean;
          message?: string;
          data?: { qrSvg: string; qrPayload: string };
        };
        if (!res.ok || !json.ok || !json.data) {
          setErrorMsg(json.message ?? "Could not rotate QR token.");
          return;
        }
        setQrSvg(json.data.qrSvg);
        setQrPayload(json.data.qrPayload);
        nextRotateAtRef.current = Date.now() + session.qrRotationSeconds * 1000;
        setRotationCountdown(session.qrRotationSeconds);
      } catch {
        setErrorMsg("Network error rotating QR code.");
      } finally {
        rotatingRef.current = false;
        setRotating(false);
      }
    },
    [session.id, session.qrRotationSeconds, sessionStatus],
  );

  // Periodic timer & initial token sync while session is open
  useEffect(() => {
    if (sessionStatus !== "open") return;
    let active = true;

    const triggerInitial = setTimeout(() => {
      if (active) void performTokenRotation(false);
    }, 0);

    const interval = setInterval(() => {
      if (!active) return;
      const remainingMs = nextRotateAtRef.current - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setRotationCountdown(remainingSec);
      if (remainingMs <= 0 && !rotatingRef.current) {
        void performTokenRotation(false);
      }
    }, 500);

    return () => {
      active = false;
      clearTimeout(triggerInitial);
      clearInterval(interval);
    };
  }, [performTokenRotation, sessionStatus]);

  // Supabase Realtime subscription for live attendance roster updates
  useEffect(() => {
    if (!getPublicEnvStatus().isSupabaseConfigured) return;

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`session-records-${session.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance_records",
          filter: `session_id=eq.${session.id}`,
        },
        (payload) => {
          const row = payload.new as {
            user_id?: string;
            status?: AttendanceStatusValue;
            method?: string;
            recorded_at?: string;
            manual_reason?: string | null;
            anomaly_flags?: { code: string; detail: string }[];
          };
          if (!row.user_id || !row.status) return;

          setParticipants((prev) => {
            const exists = prev.some((p) => p.userId === row.user_id);
            if (!exists) return prev;
            return prev.map((p) =>
              p.userId === row.user_id
                ? {
                    ...p,
                    status: row.status!,
                    method: row.method ?? p.method,
                    recordedAt: row.recorded_at ?? p.recordedAt,
                    manualReason: row.manual_reason ?? p.manualReason,
                    anomalyFlags: Array.isArray(row.anomaly_flags) ? row.anomaly_flags : [],
                  }
                : p,
            );
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [session.id]);

  const handleCloseSession = async () => {
    setClosing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/close`, {
        method: "POST",
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.message ?? "Failed to close session.");
        return;
      }
      setSessionStatus("closed");
      setQrSvg(null);
      setQrPayload(null);
      setCloseConfirmOpen(false);
      setParticipants((prev) =>
        prev.map((p) =>
          p.status === "unchecked"
            ? { ...p, status: "absent", method: "system_close", recordedAt: new Date().toISOString() }
            : p,
        ),
      );
    } catch {
      setErrorMsg("Network error closing session.");
    } finally {
      setClosing(false);
    }
  };

  const handleManualSubmit = async () => {
    if (!manualTarget) return;
    setManualSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentUserId: manualTarget.userId,
          status: manualStatus,
          reason: manualReason,
        }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.message ?? "Could not apply manual override.");
        return;
      }

      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === manualTarget.userId
            ? {
                ...p,
                status: manualStatus,
                method: "manual",
                manualReason,
                recordedAt: new Date().toISOString(),
              }
            : p,
        ),
      );
      setManualTarget(null);
      setManualReason("");
    } catch {
      setErrorMsg("Network error submitting manual update.");
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const header = "Full Name,Email,Institutional ID,Status,Method,Recorded At,Manual Reason,Anomaly Count";
    const rows = participants.map((p) =>
      [
        `"${p.fullName.replace(/"/g, '""')}"`,
        `"${p.email}"`,
        `"${p.idNumber ?? ""}"`,
        p.status,
        p.method ?? "",
        p.recordedAt ?? "",
        `"${(p.manualReason ?? "").replace(/"/g, '""')}"`,
        String(p.anomalyFlags.length),
      ].join(","),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${session.id.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unchecked = 0;
    let anomalies = 0;
    for (const p of participants) {
      if (p.status === "present") present++;
      else if (p.status === "absent") absent++;
      else if (p.status === "unchecked") unchecked++;
      if (p.anomalyFlags.length > 0) anomalies++;
    }
    return { total: participants.length, present, absent, unchecked, anomalies };
  }, [participants]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      if (statusFilter === "anomalies" && p.anomalyFlags.length === 0) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "anomalies" &&
        p.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.idNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [participants, searchQuery, statusFilter]);

  const countdownProgress =
    session.qrRotationSeconds > 0
      ? Math.max(0, Math.min(1, rotationCountdown / session.qrRotationSeconds))
      : 0;
  const ringCircumference = 2 * Math.PI * 16;

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={sessionStatus === "open" ? "present" : "neutral"}>
              {sessionStatus === "open" ? "Live Session Open" : "Session Closed"}
            </Badge>
            <span className="font-mono text-xs text-muted-foreground">{session.contextLabel}</span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{session.title}</h1>
          <p className="mt-1 font-mono text-xs text-secondary-foreground">
            Window ends {new Date(session.closesAt).toLocaleTimeString()} ·{" "}
            <span className="tabular-nums">
              {counts.present}/{counts.total} checked in
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="size-3.5" />
            Export CSV
          </Button>
          {sessionStatus === "open" ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setCloseConfirmOpen(true)}
            >
              <Lock className="size-3.5" />
              Close Session &amp; Finalize Absences
            </Button>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live Rotating QR Display */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Smart Rotating QR Code</CardTitle>
                {sessionStatus === "open" ? (
                  <div className="flex items-center gap-2">
                    <svg className="size-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                      <circle
                        cx="18"
                        cy="18"
                        r="16"
                        fill="none"
                        className="stroke-muted"
                        strokeWidth="2.5"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="16"
                        fill="none"
                        className="stroke-primary transition-[stroke-dashoffset] duration-500 ease-linear"
                        strokeWidth="2.5"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringCircumference * (1 - countdownProgress)}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                      {rotationCountdown}s
                    </span>
                  </div>
                ) : null}
              </div>
              <CardDescription>
                Display this code on the lecture projector. Tokens rotate every{" "}
                {session.qrRotationSeconds}s and invalidate immediately upon close.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col items-center space-y-4">
              {sessionStatus === "open" ? (
                <>
                  <div className="flex min-h-[280px] w-full max-w-[300px] items-center justify-center rounded-lg border border-border bg-white p-4 shadow-xs">
                    <AnimatePresence mode="wait">
                      {qrSvg ? (
                        <motion.div
                          key={qrPayload ?? "qr"}
                          initial={{ opacity: 0.4, scale: 0.97 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0.4 }}
                          transition={{ duration: 0.18, ease: MOTION_EASE_OUT_EXPO }}
                          className="[&>svg]:h-[248px] [&>svg]:w-[248px]"
                          dangerouslySetInnerHTML={{ __html: qrSvg }}
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
                          <QrCode className="size-8 animate-pulse" />
                          <span>Generating secure token...</span>
                        </div>
                      )}
                    </AnimatePresence>
                  </div>

                  {session.requirePin && session.roomPinCode ? (
                    <div className="flex w-full items-center justify-between rounded-md border border-primary-soft-border bg-primary-soft px-4 py-2.5">
                      <span className="text-xs font-medium text-primary">Classroom PIN</span>
                      <span className="font-mono text-xl font-bold tracking-[0.25em] tabular-nums text-primary">
                        {session.roomPinCode}
                      </span>
                    </div>
                  ) : null}

                  <div className="flex w-full items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-muted-foreground">
                      {session.requireGeofence ? "Optional geofence active" : "Standard QR mode"}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void performTokenRotation(true)}
                      disabled={rotating}
                    >
                      <RefreshCw className={`size-3.5 ${rotating ? "animate-spin" : ""}`} />
                      Rotate Now
                    </Button>
                  </div>

                  {qrPayload ? (
                    <details className="w-full rounded-md border border-border bg-muted/40 p-2.5 text-[11px]">
                      <summary className="cursor-pointer font-medium text-secondary-foreground">
                        Manual fallback payload (for testing/accessibility)
                      </summary>
                      <p className="mt-1.5 break-all font-mono text-[10px] text-foreground select-all">
                        {qrPayload}
                      </p>
                    </details>
                  ) : null}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/40 p-8 text-center">
                  <Lock className="mb-2 size-8 text-muted-foreground" />
                  <p className="text-sm font-semibold">QR Tokens Invalidated</p>
                  <p className="mt-1 text-xs text-secondary-foreground">
                    Session closed. Unchecked eligible participants have been recorded as Absent.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Live Participant Roster & Audit Trail */}
        <div className="lg:col-span-7">
          <Tabs defaultValue="roster">
            <TabsList>
              <TabsTrigger value="roster">
                Live Roster ({counts.present}/{counts.total})
              </TabsTrigger>
              <TabsTrigger value="audit">
                <History className="size-3.5" />
                Audit Trail ({auditLogs.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="roster">
              <Card>
                <CardHeader className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="present">Present: {counts.present}</Badge>
                      <Badge variant="neutral">Unchecked: {counts.unchecked}</Badge>
                      <Badge variant="absent">Absent: {counts.absent}</Badge>
                      {counts.anomalies > 0 ? (
                        <Badge variant="warning">Flags: {counts.anomalies}</Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                      <Input
                        placeholder="Filter by student name, email, or ID..."
                        className="pl-8"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-full sm:w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All participants</SelectItem>
                        <SelectItem value="present">Present</SelectItem>
                        <SelectItem value="unchecked">Not checked in</SelectItem>
                        <SelectItem value="absent">Absent</SelectItem>
                        <SelectItem value="excused">Excused</SelectItem>
                        <SelectItem value="anomalies">Anomaly flagged</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>

                <CardContent>
                  {filteredParticipants.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      No participants match the current filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {filteredParticipants.map((p) => (
                        <motion.div
                          key={p.userId}
                          layout
                          className="flex flex-col justify-between gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium text-foreground">
                                {p.fullName}
                              </span>
                              {p.idNumber ? (
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {p.idNumber}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-secondary-foreground">
                              <span>{p.email}</span>
                              {p.method ? (
                                <span className="font-mono text-muted-foreground">
                                  via {p.method}
                                </span>
                              ) : null}
                              {p.manualReason ? (
                                <span className="italic text-muted-foreground">
                                  ({p.manualReason})
                                </span>
                              ) : null}
                            </div>
                            {p.anomalyFlags.length > 0 ? (
                              <div className="mt-1 flex flex-wrap gap-1.5">
                                {p.anomalyFlags.map((flag, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 rounded-sm border border-warning-border bg-warning-soft px-1.5 py-0.5 text-[10px] text-warning"
                                    title={flag.detail}
                                  >
                                    <AlertTriangle className="size-3" />
                                    {flag.code}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {p.status === "unchecked" ? (
                              <Badge variant="neutral">
                                <Clock className="size-3" />
                                Awaiting scan
                              </Badge>
                            ) : (
                              <AttendanceStatusBadge status={p.status} />
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setManualTarget(p);
                                setManualStatus(
                                  p.status === "present" ? "excused" : "present",
                                );
                                setManualReason("");
                              }}
                            >
                              <UserCheck className="size-3.5" />
                              Manual
                            </Button>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="audit">
              <Card>
                <CardHeader>
                  <CardTitle>Append-Only Session Audit Trail</CardTitle>
                  <CardDescription>
                    Every check-in, manual exception, and session close recorded immutably.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {auditLogs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No audit entries yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {auditLogs.map((log) => (
                        <div key={log.id} className="space-y-1 py-2.5 text-xs first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-foreground">
                              {log.action}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-secondary-foreground">
                            Actor: {log.actorName}
                            {log.previousStatus || log.newStatus
                              ? ` · ${log.previousStatus ?? "none"} → ${log.newStatus ?? "none"}`
                              : ""}
                          </p>
                          {log.reason ? (
                            <p className="text-muted-foreground">Reason: {log.reason}</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Close Session Dialog */}
      <Dialog open={closeConfirmOpen} onOpenChange={setCloseConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close Attendance Session?</DialogTitle>
            <DialogDescription>
              Closing immediately invalidates all active QR tokens and creates{" "}
              <strong>Absent</strong> records for the{" "}
              <span className="font-mono">{counts.unchecked}</span> eligible participants who have
              not checked in.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void handleCloseSession()} disabled={closing}>
              {closing ? "Finalizing..." : "Close & Finalize Absences"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Exception Dialog */}
      <Dialog open={Boolean(manualTarget)} onOpenChange={(open) => !open && setManualTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manual Attendance Exception</DialogTitle>
            <DialogDescription>
              Override status for <strong>{manualTarget?.fullName}</strong>. Every manual change is
              recorded in the immutable audit log.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Attendance Status</Label>
              <Select
                value={manualStatus}
                onValueChange={(v) => setManualStatus(v as "present" | "absent" | "excused")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="present">Present (technical / dead phone exception)</SelectItem>
                  <SelectItem value="excused">Excused</SelectItem>
                  <SelectItem value="absent">Absent</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="manual-reason">Mandatory Audit Reason</Label>
              <Input
                id="manual-reason"
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="e.g., Phone battery died in lecture hall; verified student ID card"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setManualTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleManualSubmit()}
              disabled={manualSubmitting || manualReason.trim().length < 3}
            >
              <CheckCircle2 className="size-4" />
              {manualSubmitting ? "Saving..." : "Save & Log Audit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
