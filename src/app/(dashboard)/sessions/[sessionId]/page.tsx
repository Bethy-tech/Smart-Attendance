import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/shared/empty-state";
import {
  LiveSessionConsole,
  type SessionAuditRow,
  type SessionParticipantRow,
} from "@/features/attendance/components/live-session-console";
import type { AttendanceStatusValue } from "@/components/shared/status-badge";
import { requireAuthenticatedContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Live Attendance Session",
};

export default async function LiveSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  await requireAuthenticatedContext();
  const { sessionId } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: sessionRow } = await supabase
    .from("attendance_sessions")
    .select(
      "id, title, status, starts_at, closes_at, closed_at, qr_rotation_seconds, require_pin, require_geofence, course_offering_id, event_id, institution_id",
    )
    .eq("id", sessionId)
    .maybeSingle();

  if (!sessionRow) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Session not found"
        description="You do not have permission to manage this session or it does not exist."
      />
    );
  }

  // Only authorized managers can read attendance_session_secrets under RLS
  const { data: secretsRow } = await supabase
    .from("attendance_session_secrets")
    .select("room_pin_code")
    .eq("session_id", sessionId)
    .maybeSingle();

  if (!secretsRow) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Manager access required"
        description="Only assigned lecturers, administrators, or event organizers can view the live session control room."
      />
    );
  }

  const [
    { data: participantRows },
    { data: recordRows },
    { data: auditRows },
  ] = await Promise.all([
    supabase
      .from("attendance_session_participants")
      .select("user_id, eligibility_source")
      .eq("session_id", sessionId),
    supabase
      .from("attendance_records")
      .select("user_id, status, method, recorded_at, manual_reason, anomaly_flags")
      .eq("session_id", sessionId),
    supabase
      .from("attendance_audit_logs")
      .select("id, action, actor_user_id, previous_status, new_status, reason, created_at")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const userIds = Array.from(
    new Set([
      ...(participantRows ?? []).map((p) => p.user_id),
      ...(recordRows ?? []).map((r) => r.user_id),
      ...(auditRows ?? []).map((a) => a.actor_user_id).filter((id): id is string => Boolean(id)),
    ]),
  );

  const [{ data: profiles }, { data: memberships }] = await Promise.all([
    userIds.length > 0
      ? supabase.from("profiles").select("id, full_name, email").in("id", userIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string; email: string }[] }),
    userIds.length > 0 && sessionRow.institution_id
      ? supabase
          .from("institution_memberships")
          .select("user_id, institutional_id_number")
          .eq("institution_id", sessionRow.institution_id)
          .in("user_id", userIds)
      : Promise.resolve({
          data: [] as { user_id: string; institutional_id_number: string | null }[],
        }),
  ]);

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const idNumMap = new Map(
    (memberships ?? []).map((m) => [m.user_id, m.institutional_id_number]),
  );
  const recordMap = new Map((recordRows ?? []).map((r) => [r.user_id, r]));

  const participants: SessionParticipantRow[] = Array.from(
    new Set([
      ...(participantRows ?? []).map((p) => p.user_id),
      ...(recordRows ?? []).map((r) => r.user_id),
    ]),
  ).map((userId) => {
    const profile = profileMap.get(userId);
    const rec = recordMap.get(userId);
    const flags = Array.isArray(rec?.anomaly_flags)
      ? (rec.anomaly_flags as { code: string; detail: string }[])
      : [];

    return {
      userId,
      fullName: profile?.full_name ?? "Participant",
      email: profile?.email ?? "",
      idNumber: idNumMap.get(userId) ?? null,
      status: (rec?.status as AttendanceStatusValue | undefined) ?? "unchecked",
      method: rec?.method ?? null,
      recordedAt: rec?.recorded_at ?? null,
      manualReason: rec?.manual_reason ?? null,
      anomalyFlags: flags,
    };
  });

  const auditLogs: SessionAuditRow[] = (auditRows ?? []).map((log) => ({
    id: log.id,
    action: log.action,
    actorName: log.actor_user_id
      ? profileMap.get(log.actor_user_id)?.full_name ?? "System User"
      : "System",
    previousStatus: log.previous_status,
    newStatus: log.new_status,
    reason: log.reason,
    createdAt: log.created_at,
  }));

  return (
    <LiveSessionConsole
      session={{
        id: sessionRow.id,
        title: sessionRow.title,
        contextLabel: sessionRow.course_offering_id ? "Course Session" : "Event Session",
        status: sessionRow.status,
        startsAt: sessionRow.starts_at,
        closesAt: sessionRow.closes_at,
        closedAt: sessionRow.closed_at,
        qrRotationSeconds: sessionRow.qr_rotation_seconds,
        requirePin: sessionRow.require_pin,
        roomPinCode: secretsRow.room_pin_code,
        requireGeofence: sessionRow.require_geofence,
      }}
      initialParticipants={participants}
      initialAuditLogs={auditLogs}
    />
  );
}
