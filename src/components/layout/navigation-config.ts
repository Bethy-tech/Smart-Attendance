import {
  Activity,
  Building2,
  CalendarDays,
  Compass,
  Layers3,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  phase: string;
  availableInPhase0: boolean;
  mobilePrimary?: boolean;
}

export const PRIMARY_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "foundation-overview",
    label: "Overview",
    href: "/",
    icon: Compass,
    phase: "Phase 0",
    availableInPhase0: true,
    mobilePrimary: true,
  },
  {
    id: "design-foundation",
    label: "UI & Motion",
    href: "/foundation",
    icon: Layers3,
    phase: "Phase 0",
    availableInPhase0: true,
    mobilePrimary: true,
  },
  {
    id: "academic-structure",
    label: "Academics",
    href: "/academics",
    icon: Building2,
    phase: "Phase 2",
    availableInPhase0: false,
  },
  {
    id: "attendance-sessions",
    label: "QR Sessions",
    href: "/sessions",
    icon: QrCode,
    phase: "Phase 3",
    availableInPhase0: false,
    mobilePrimary: true,
  },
  {
    id: "events-clubs",
    label: "Events & Clubs",
    href: "/events",
    icon: CalendarDays,
    phase: "Phase 5",
    availableInPhase0: false,
    mobilePrimary: true,
  },
  {
    id: "analytics-audit",
    label: "Analytics",
    href: "/analytics",
    icon: Activity,
    phase: "Phase 6",
    availableInPhase0: false,
  },
  {
    id: "security-audit",
    label: "Access & Audit",
    href: "/access",
    icon: ShieldCheck,
    phase: "Phase 1",
    availableInPhase0: false,
  },
];
