import type { Metadata } from "next";

import {
  EventsConsole,
  type EventListItem,
  type OrganizationListItem,
} from "@/features/events/components/events-console";
import { requireAuthenticatedContext } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Events & Clubs",
};

export default async function EventsPage() {
  const ctx = await requireAuthenticatedContext();
  const supabase = await createSupabaseServerClient();

  const [
    { data: eventRows },
    { data: orgRows },
    { data: orgMemberRows },
    { data: regRows },
    { data: activeSessions },
  ] = await Promise.all([
    supabase
      .from("events")
      .select(
        "id, title, description, venue, starts_at, ends_at, eligibility_mode, organization_id, created_by, status",
      )
      .order("starts_at", { ascending: false })
      .limit(50),
    supabase.from("organizations").select("id, name, slug, kind, description").order("name"),
    supabase
      .from("organization_memberships")
      .select("organization_id, role, status")
      .eq("user_id", ctx.user.id),
    supabase
      .from("event_registrations")
      .select("event_id, user_id, status")
      .eq("status", "registered"),
    supabase
      .from("attendance_sessions")
      .select("id, event_id")
      .eq("status", "open")
      .not("event_id", "is", null),
  ]);

  const orgMap = new Map((orgRows ?? []).map((o) => [o.id, o]));
  const userOrgMap = new Map(
    (orgMemberRows ?? []).map((m) => [m.organization_id, m]),
  );
  const openSessionByEvent = new Map(
    (activeSessions ?? [])
      .filter((s): s is { id: string; event_id: string } => Boolean(s.event_id))
      .map((s) => [s.event_id, s.id]),
  );

  const isGlobalEventAdmin =
    ctx.user.isSuperAdmin ||
    ctx.memberships.some(
      (m) =>
        m.status === "active" &&
        (m.role === "event_organizer" || m.role === "institution_admin"),
    );

  const organizations: OrganizationListItem[] = (orgRows ?? []).map((o) => {
    const membership = userOrgMap.get(o.id);
    return {
      id: o.id,
      name: o.name,
      slug: o.slug,
      kind: o.kind,
      description: o.description,
      isMember: membership?.status === "active",
      memberRole: membership?.role ?? null,
    };
  });

  const events: EventListItem[] = (eventRows ?? []).map((ev) => {
    const regs = (regRows ?? []).filter((r) => r.event_id === ev.id);
    const isOrgLead =
      ev.organization_id !== null &&
      userOrgMap.get(ev.organization_id)?.role === "organizer" &&
      userOrgMap.get(ev.organization_id)?.status === "active";

    return {
      id: ev.id,
      title: ev.title,
      description: ev.description,
      venue: ev.venue,
      startsAt: ev.starts_at,
      endsAt: ev.ends_at,
      eligibilityMode: ev.eligibility_mode,
      organizationName: ev.organization_id ? orgMap.get(ev.organization_id)?.name ?? null : null,
      registrationCount: regs.length,
      isRegistered: regs.some((r) => r.user_id === ctx.user.id),
      canManage: ev.created_by === ctx.user.id || isGlobalEventAdmin || isOrgLead,
      activeSessionId: openSessionByEvent.get(ev.id) ?? null,
    };
  });

  const canCreateEvents =
    isGlobalEventAdmin ||
    organizations.some((o) => o.isMember && o.memberRole === "organizer");

  return (
    <EventsConsole
      events={events}
      organizations={organizations}
      canCreateEvents={canCreateEvents}
      defaultInstitutionId={
        ctx.memberships.find((m) => m.status === "active")?.institutionId ?? null
      }
    />
  );
}
