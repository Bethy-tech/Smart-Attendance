import {
  Activity,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  Compass,
  GraduationCap,
  Layers3,
  QrCode,
  Shield,
  University,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { AuthSessionContext } from "@/lib/auth/session";
import type { InstitutionRole } from "@/types/database";

export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  mobilePrimary?: boolean;
  /** Roles allowed to see this nav item when authenticated. Empty = visible to all signed-in users. */
  roles?: InstitutionRole[];
  requiresSuperAdmin?: boolean;
  publicVisible?: boolean;
}

export const ALL_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "overview",
    label: "Platform",
    href: "/",
    icon: Compass,
    publicVisible: true,
    mobilePrimary: true,
  },
  {
    id: "foundation",
    label: "Design System",
    href: "/foundation",
    icon: Layers3,
    publicVisible: true,
  },
  {
    id: "super-admin",
    label: "Super Admin",
    href: "/super-admin",
    icon: Shield,
    requiresSuperAdmin: true,
  },
  {
    id: "institution-admin",
    label: "Institution",
    href: "/institution",
    icon: University,
    roles: ["institution_admin"],
  },
  {
    id: "department-admin",
    label: "Department",
    href: "/department",
    icon: Building2,
    roles: ["institution_admin", "department_admin"],
  },
  {
    id: "lecturer",
    label: "Lecturer",
    href: "/lecturer",
    icon: BookOpen,
    roles: ["lecturer", "department_admin", "institution_admin"],
    mobilePrimary: true,
  },
  {
    id: "student",
    label: "My Attendance",
    href: "/student",
    icon: GraduationCap,
    roles: ["student"],
    mobilePrimary: true,
  },
  {
    id: "scan-qr",
    label: "Scan QR",
    href: "/student/scan",
    icon: QrCode,
    roles: ["student"],
    mobilePrimary: true,
  },
  {
    id: "events",
    label: "Events & Clubs",
    href: "/events",
    icon: CalendarDays,
    mobilePrimary: true,
  },
  {
    id: "analytics",
    label: "Analytics",
    href: "/analytics",
    icon: Activity,
    roles: ["institution_admin", "department_admin", "lecturer"],
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
  },
];

export function getVisibleNavItems(ctx: AuthSessionContext): NavItemConfig[] {
  if (!ctx.user) {
    return ALL_NAV_ITEMS.filter((item) => item.publicVisible);
  }

  const activeRoles = new Set(
    ctx.memberships
      .filter((m) => m.status === "active")
      .map((m) => m.role),
  );

  return ALL_NAV_ITEMS.filter((item) => {
    if (item.publicVisible && item.id === "foundation") return false;
    if (item.requiresSuperAdmin) return ctx.user?.isSuperAdmin ?? false;
    if (ctx.user?.isSuperAdmin) return true;
    if (!item.roles || item.roles.length === 0) return true;
    return item.roles.some((role) => activeRoles.has(role));
  });
}
