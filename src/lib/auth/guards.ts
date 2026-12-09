import { redirect } from "next/navigation";

import {
  getAuthSessionContext,
  type AuthSessionContext,
  type UserMembershipContext,
} from "@/lib/auth/session";
import type { InstitutionRole } from "@/types/database";

export class AuthorizationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

/**
 * Resolves the highest-priority home dashboard path for an authenticated user.
 */
export function resolveDefaultHomePath(ctx: AuthSessionContext): string {
  if (!ctx.user) return "/login";
  if (ctx.user.isSuperAdmin) return "/super-admin";

  const activeMemberships = ctx.memberships.filter((m) => m.status === "active");
  if (activeMemberships.length === 0) {
    // Allow independent club/event organizers even without academic institution membership
    if (ctx.organizations.some((org) => org.role === "organizer")) {
      return "/events";
    }
    return "/onboarding";
  }

  const priorityOrder: { role: InstitutionRole; path: string }[] = [
    { role: "institution_admin", path: "/institution" },
    { role: "department_admin", path: "/department" },
    { role: "lecturer", path: "/lecturer" },
    { role: "event_organizer", path: "/events" },
    { role: "student", path: "/student" },
  ];

  for (const entry of priorityOrder) {
    if (activeMemberships.some((m) => m.role === entry.role)) {
      return entry.path;
    }
  }

  return "/onboarding";
}

/**
 * Server-side page guard requiring an authenticated user.
 */
export async function requireAuthenticatedContext(): Promise<
  AuthSessionContext & { user: NonNullable<AuthSessionContext["user"]> }
> {
  const ctx = await getAuthSessionContext();
  if (!ctx.supabaseConfigured) {
    redirect("/");
  }
  if (!ctx.user) {
    redirect("/login");
  }
  return ctx as AuthSessionContext & {
    user: NonNullable<AuthSessionContext["user"]>;
  };
}

/**
 * Server-side page guard requiring Super Admin privileges.
 */
export async function requireSuperAdminContext() {
  const ctx = await requireAuthenticatedContext();
  if (!ctx.user.isSuperAdmin) {
    redirect(resolveDefaultHomePath(ctx));
  }
  return ctx;
}

/**
 * Server-side page guard requiring at least one active institutional role
 * (or Super Admin override).
 */
export async function requireRoleContext(allowedRoles: InstitutionRole[]): Promise<{
  ctx: AuthSessionContext & { user: NonNullable<AuthSessionContext["user"]> };
  activeMembership: UserMembershipContext | null;
}> {
  const ctx = await requireAuthenticatedContext();
  if (ctx.user.isSuperAdmin) {
    const firstActive =
      ctx.memberships.find((m) => m.status === "active") ?? null;
    return { ctx, activeMembership: firstActive };
  }

  const matching = ctx.memberships.find(
    (m) => m.status === "active" && allowedRoles.includes(m.role),
  );
  if (!matching) {
    redirect(resolveDefaultHomePath(ctx));
  }

  return { ctx, activeMembership: matching };
}

/**
 * API / Server Action authorization guard throwing structured HTTP errors.
 */
export async function assertApiRole(allowedRoles: InstitutionRole[]) {
  const ctx = await getAuthSessionContext();
  if (!ctx.supabaseConfigured) {
    throw new AuthorizationError("Supabase is not configured.", 503);
  }
  if (!ctx.user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
  if (ctx.user.isSuperAdmin) {
    return { ctx, activeMembership: ctx.memberships.find((m) => m.status === "active") ?? null };
  }

  const matching = ctx.memberships.find(
    (m) => m.status === "active" && allowedRoles.includes(m.role),
  );
  if (!matching) {
    throw new AuthorizationError("Insufficient institutional permissions.", 403);
  }
  return { ctx, activeMembership: matching };
}
