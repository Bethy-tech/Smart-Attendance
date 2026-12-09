"use server";

import { revalidatePath } from "next/cache";

import { getAuthSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatZodError, type ActionResult } from "@/lib/validation/common";
import { createEventSchema, createOrganizationSchema } from "@/lib/validation/events";

export async function createOrganizationAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAuthSessionContext();
  if (!ctx.user) {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sign in first." };
  }

  const parsed = createOrganizationSchema.safeParse({
    institutionId: formData.get("institutionId") || null,
    name: formData.get("name"),
    slug: formData.get("slug"),
    kind: formData.get("kind") || "club",
    description: formData.get("description") || undefined,
  });
  if (!parsed.success) return formatZodError(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: org, error } = await supabase
    .from("organizations")
    .insert({
      institution_id: parsed.data.institutionId ?? null,
      name: parsed.data.name,
      slug: parsed.data.slug,
      kind: parsed.data.kind,
      description: parsed.data.description ?? null,
      created_by: ctx.user.id,
    })
    .select("id")
    .single();

  if (error || !org) {
    return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create organization." };
  }

  await supabase.from("organization_memberships").upsert(
    {
      organization_id: org.id,
      user_id: ctx.user.id,
      role: "organizer",
      status: "active",
    },
    { onConflict: "organization_id,user_id" },
  );

  revalidatePath("/events");
  return { ok: true, data: { id: org.id } };
}

export async function joinOrganizationAction(organizationId: string): Promise<void> {
  const ctx = await getAuthSessionContext();
  if (!ctx.user) return;

  const supabase = await createSupabaseServerClient();
  await supabase.from("organization_memberships").upsert(
    {
      organization_id: organizationId,
      user_id: ctx.user.id,
      role: "member",
      status: "active",
    },
    { onConflict: "organization_id,user_id" },
  );

  revalidatePath("/events");
}

export async function createEventAction(
  _prevState: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await getAuthSessionContext();
  if (!ctx.user) {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sign in first." };
  }

  const hasOrganizerRole =
    ctx.user.isSuperAdmin ||
    ctx.memberships.some(
      (m) =>
        m.status === "active" &&
        (m.role === "event_organizer" || m.role === "institution_admin"),
    ) ||
    ctx.organizations.some((o) => o.role === "organizer");

  if (!hasOrganizerRole) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Event Organizer role or club organizer membership is required to publish events.",
    };
  }

  const parsed = createEventSchema.safeParse({
    institutionId: formData.get("institutionId") || null,
    organizationId: formData.get("organizationId") || null,
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    venue: formData.get("venue"),
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
    eligibilityMode: formData.get("eligibilityMode") || "open_authenticated",
  });
  if (!parsed.success) return formatZodError(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: ev, error } = await supabase
    .from("events")
    .insert({
      institution_id: parsed.data.institutionId ?? null,
      organization_id: parsed.data.organizationId ?? null,
      created_by: ctx.user.id,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      venue: parsed.data.venue,
      starts_at: new Date(parsed.data.startsAt).toISOString(),
      ends_at: new Date(parsed.data.endsAt).toISOString(),
      eligibility_mode: parsed.data.eligibilityMode,
      status: "published",
    })
    .select("id")
    .single();

  if (error || !ev) {
    return { ok: false, code: "DB_ERROR", message: error?.message ?? "Failed to create event." };
  }

  revalidatePath("/events");
  return { ok: true, data: { id: ev.id } };
}

export async function toggleEventRegistrationAction(
  eventId: string,
  currentlyRegistered: boolean,
): Promise<void> {
  const ctx = await getAuthSessionContext();
  if (!ctx.user) return;

  const supabase = await createSupabaseServerClient();
  await supabase.from("event_registrations").upsert(
    {
      event_id: eventId,
      user_id: ctx.user.id,
      status: currentlyRegistered ? "cancelled" : "registered",
    },
    { onConflict: "event_id,user_id" },
  );

  revalidatePath("/events");
}
