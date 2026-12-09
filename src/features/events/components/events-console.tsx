"use client";

import {
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Plus,
  QrCode,
  Users,
} from "lucide-react";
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
import {
  createEventAction,
  createOrganizationAction,
  joinOrganizationAction,
  toggleEventRegistrationAction,
} from "@/features/events/actions";

export interface EventListItem {
  id: string;
  title: string;
  description: string | null;
  venue: string;
  startsAt: string;
  endsAt: string;
  eligibilityMode: string;
  organizationName: string | null;
  registrationCount: number;
  isRegistered: boolean;
  canManage: boolean;
  activeSessionId: string | null;
}

export interface OrganizationListItem {
  id: string;
  name: string;
  slug: string;
  kind: string;
  description: string | null;
  isMember: boolean;
  memberRole: string | null;
}

interface EventsConsoleProps {
  events: EventListItem[];
  organizations: OrganizationListItem[];
  canCreateEvents: boolean;
  defaultInstitutionId: string | null;
}

export function EventsConsole({
  events,
  organizations,
  canCreateEvents,
  defaultInstitutionId,
}: EventsConsoleProps) {
  const router = useRouter();
  const [orgState, orgAction, orgPending] = useActionState(createOrganizationAction, null);
  const [eventState, eventAction, eventPending] = useActionState(createEventAction, null);

  const [selectedOrgId, setSelectedOrgId] = useState(organizations[0]?.id ?? "");
  const [eligibilityMode, setEligibilityMode] = useState("open_authenticated");
  const [orgKind, setOrgKind] = useState("club");
  const [openingSessionFor, setOpeningSessionFor] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const handleOpenEventSession = async (eventItem: EventListItem) => {
    setOpeningSessionFor(eventItem.id);
    setSessionError(null);
    try {
      const res = await fetch("/api/sessions/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: eventItem.id,
          title: `${eventItem.title} Check-In`,
          windowMinutes: 30,
          qrRotationSeconds: 15,
          requirePin: false,
          requireGeofence: false,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        data?: { sessionId: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setSessionError(json.message ?? "Could not start event QR session.");
        return;
      }
      router.push(`/sessions/${json.data.sessionId}`);
    } catch {
      setSessionError("Network error starting event QR session.");
    } finally {
      setOpeningSessionFor(null);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="border-b border-border pb-5">
        <Badge variant="default">Clubs, Communities &amp; Events</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          University Events &amp; Organizations
        </h1>
        <p className="mt-1 text-sm text-secondary-foreground">
          Independent from academic course enrollment—supports AWS Cloud Club, GDG chapters, workshops, and seminars using one unified student account.
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-3">
        <StaggerItem>
          <StatCard label="Published Events" value={events.length} icon={CalendarDays} />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Clubs &amp; Chapters" value={organizations.length} icon={Users} />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="My RSVPs"
            value={events.filter((e) => e.isRegistered).length}
            icon={CheckCircle2}
            tone="present"
          />
        </StaggerItem>
      </StaggerContainer>

      {sessionError ? (
        <div className="rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
          {sessionError}
        </div>
      ) : null}

      <Tabs defaultValue="events">
        <TabsList className="flex-wrap">
          <TabsTrigger value="events">Events ({events.length})</TabsTrigger>
          <TabsTrigger value="organizations">Clubs &amp; Chapters ({organizations.length})</TabsTrigger>
          {canCreateEvents ? <TabsTrigger value="create">Create Event</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="events">
          {events.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No published events yet"
              description="Club leads and event organizers can create workshops, seminars, and community sessions here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {events.map((ev) => (
                <Card key={ev.id} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        {ev.organizationName ? (
                          <span className="font-mono text-[11px] font-semibold text-primary">
                            {ev.organizationName}
                          </span>
                        ) : null}
                        <CardTitle className="mt-0.5 text-base">{ev.title}</CardTitle>
                      </div>
                      <Badge variant="neutral">{ev.eligibilityMode.replace(/_/g, " ")}</Badge>
                    </div>
                    <CardDescription className="flex flex-wrap items-center gap-3 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" />
                        {ev.venue}
                      </span>
                      <span className="font-mono text-[11px]">
                        {new Date(ev.startsAt).toLocaleString()}
                      </span>
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {ev.description ? (
                      <p className="text-xs leading-relaxed text-secondary-foreground">
                        {ev.description}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {ev.registrationCount} registered
                      </span>

                      <div className="flex flex-wrap gap-2">
                        <form
                          action={toggleEventRegistrationAction.bind(null, ev.id, ev.isRegistered)}
                        >
                          <Button
                            size="sm"
                            variant={ev.isRegistered ? "secondary" : "outline"}
                            type="submit"
                          >
                            {ev.isRegistered ? "Registered ✓" : "RSVP"}
                          </Button>
                        </form>

                        {ev.canManage ? (
                          ev.activeSessionId ? (
                            <Button asChild size="sm">
                              <Link href={`/sessions/${ev.activeSessionId}`}>
                                Live QR Room
                                <ExternalLink className="size-3.5" />
                              </Link>
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => void handleOpenEventSession(ev)}
                              disabled={openingSessionFor === ev.id}
                            >
                              {openingSessionFor === ev.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <QrCode className="size-3.5" />
                              )}
                              Start Event QR
                            </Button>
                          )
                        ) : null}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="organizations" className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Campus Clubs &amp; Tech Communities</CardTitle>
              <CardDescription>
                Join organizations independently of your department or course enrollment.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {organizations.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No organizations registered yet"
                  description="Create a club or community chapter using the form."
                />
              ) : (
                <div className="divide-y divide-border">
                  {organizations.map((org) => (
                    <div
                      key={org.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{org.name}</span>
                          <Badge variant="neutral">{org.kind}</Badge>
                        </div>
                        {org.description ? (
                          <p className="mt-0.5 truncate text-xs text-secondary-foreground">
                            {org.description}
                          </p>
                        ) : null}
                      </div>
                      {org.isMember ? (
                        <Badge variant="present">{org.memberRole ?? "member"}</Badge>
                      ) : (
                        <form action={joinOrganizationAction.bind(null, org.id)}>
                          <Button size="sm" variant="outline" type="submit">
                            Join
                          </Button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Register Club / Organization</CardTitle>
              <CardDescription>
                Creators become the initial organizer and can host QR attendance events.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={orgAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={defaultInstitutionId ?? ""} />
                <input type="hidden" name="kind" value={orgKind} />
                {orgState && !orgState.ok ? (
                  <p className="text-xs text-absent">{orgState.message}</p>
                ) : null}
                {orgState?.ok ? (
                  <p className="text-xs text-present">Organization created.</p>
                ) : null}

                <div className="space-y-1">
                  <Label htmlFor="org-name">Name</Label>
                  <Input id="org-name" name="name" required placeholder="GDG on Campus AASTU" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="org-slug">Slug</Label>
                    <Input id="org-slug" name="slug" required placeholder="gdg-aastu" />
                  </div>
                  <div className="space-y-1">
                    <Label>Type</Label>
                    <Select value={orgKind} onValueChange={setOrgKind}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="club">Club</SelectItem>
                        <SelectItem value="community">Community</SelectItem>
                        <SelectItem value="society">Society</SelectItem>
                        <SelectItem value="external">External</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="org-desc">Description</Label>
                  <Textarea id="org-desc" name="description" rows={3} />
                </div>

                <Button type="submit" className="w-full" disabled={orgPending}>
                  <Plus className="size-4" />
                  Create Organization
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {canCreateEvents ? (
          <TabsContent value="create">
            <Card className="max-w-xl">
              <CardHeader>
                <CardTitle>Publish Event</CardTitle>
                <CardDescription>
                  Create an event for workshops, seminars, AWS/GDG meetups, or campus conferences.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={eventAction} className="space-y-3.5">
                  <input type="hidden" name="institutionId" value={defaultInstitutionId ?? ""} />
                  <input type="hidden" name="organizationId" value={selectedOrgId} />
                  <input type="hidden" name="eligibilityMode" value={eligibilityMode} />

                  {eventState && !eventState.ok ? (
                    <p className="text-xs text-absent">{eventState.message}</p>
                  ) : null}
                  {eventState?.ok ? (
                    <p className="text-xs text-present">Event published successfully.</p>
                  ) : null}

                  <div className="space-y-1">
                    <Label htmlFor="ev-title">Event Title</Label>
                    <Input
                      id="ev-title"
                      name="title"
                      required
                      placeholder="AWS Cloud Foundations Workshop"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Organization (Optional)</Label>
                      <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Independent / Select" />
                        </SelectTrigger>
                        <SelectContent>
                          {organizations.map((org) => (
                            <SelectItem key={org.id} value={org.id}>
                              {org.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Eligibility Policy</Label>
                      <Select value={eligibilityMode} onValueChange={setEligibilityMode}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open_authenticated">Any authenticated user</SelectItem>
                          <SelectItem value="institution_members">Institution members</SelectItem>
                          <SelectItem value="organization_members">Club members only</SelectItem>
                          <SelectItem value="registered_only">Registered RSVPs only</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="ev-venue">Venue</Label>
                    <Input id="ev-venue" name="venue" required placeholder="Blue Hall / Auditorium" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="ev-start">Starts At</Label>
                      <Input id="ev-start" name="startsAt" type="datetime-local" required />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="ev-end">Ends At</Label>
                      <Input id="ev-end" name="endsAt" type="datetime-local" required />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="ev-desc">Description</Label>
                    <Textarea id="ev-desc" name="description" rows={3} />
                  </div>

                  <Button type="submit" disabled={eventPending}>
                    <Plus className="size-4" />
                    Publish Event
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>
    </PageTransition>
  );
}
