import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  QrCode,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";

import { PageTransition, StaggerContainer, StaggerItem } from "@/components/motion/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resolveDefaultHomePath } from "@/lib/auth/guards";
import { getAuthSessionContext } from "@/lib/auth/session";
import { getEnvStatus } from "@/lib/env";

const MODULES_BUILT = [
  {
    phase: "Phase 0",
    name: "Next.js App Router, Strict TS, Design Tokens & Motion",
    href: "/foundation",
  },
  {
    phase: "Phase 1",
    name: "Multi-Tenant PostgreSQL Schema, RLS, Audit Logs & Auth",
    href: "/login",
  },
  {
    phase: "Phase 2",
    name: "Institutions, Academic Years, Terms, Catalogs & CSV Roster",
    href: "/institution",
  },
  {
    phase: "Phase 3",
    name: "Smart Rotating QR Engine, Live Roster & Mobile Scanner",
    href: "/student/scan",
  },
  {
    phase: "Phase 4",
    name: "Student & Lecturer Dashboards, Corrections & Notifications",
    href: "/lecturer",
  },
  {
    phase: "Phase 5",
    name: "Independent Clubs, AWS/GDG Events & Event QR Attendance",
    href: "/events",
  },
  {
    phase: "Phase 6",
    name: "Explainable Institutional Analytics & Soft Anomaly Review",
    href: "/analytics",
  },
] as const;

export default async function HomePage() {
  const envStatus = getEnvStatus();
  const authContext = await getAuthSessionContext();
  const homeHref = authContext.user ? resolveDefaultHomePath(authContext) : "/login";

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={envStatus.isDatabaseConfigured ? "present" : "default"}>
              {envStatus.isDatabaseConfigured ? "Neon Connected" : "Ready for Neon Settings"}
            </Badge>
            <span className="font-mono text-xs text-muted-foreground">
              AASTU Pilot · Multi-Tenant SaaS
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Smart Attendance Platform
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-secondary-foreground">
            Server-authoritative QR attendance, academic term &amp; section management,
            independent club/event check-in, immutable audit logs, and explainable analytics built
            for Ethiopian universities.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Button asChild variant="outline">
            <Link href="/foundation">
              <Sparkles className="size-4" />
              Design System
            </Link>
          </Button>
          <Button asChild>
            <Link href={homeHref}>
              {authContext.user ? "Open My Workspace" : "Sign In"}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Environment & Workspace Launch */}
      <StaggerContainer className="grid gap-4 md:grid-cols-2">
        <StaggerItem>
          <Card className="h-full">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Neon Connection Status</CardTitle>
                <Badge variant={envStatus.isDatabaseConfigured ? "present" : "warning"}>
                  {envStatus.isDatabaseConfigured ? "Connected" : "Awaiting .env.local"}
                </Badge>
              </div>
              <CardDescription>
                Live server validation of the Neon PostgreSQL, Auth, and Data API configuration.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {envStatus.isDatabaseConfigured ? (
                <div className="flex items-start gap-2.5 rounded-md border border-present-border bg-present-soft p-3 text-xs text-present">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Neon credentials configured.</p>
                    <p className="mt-0.5 text-secondary-foreground">
                      Authentication and RLS-isolated queries are active; live rosters refresh by polling.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-md border border-warning-border bg-warning-soft p-3 text-xs text-warning">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Connect your Neon project</p>
                    <p className="mt-0.5 text-secondary-foreground">
                      Copy <code className="font-mono text-foreground">.env.example</code> to{" "}
                      <code className="font-mono text-foreground">.env.local</code>, add your
                      Neon Auth and Data API values, and run SQL migrations{" "}
                      <code className="font-mono text-foreground">0001–0006</code> in the Neon
                      SQL Editor.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 rounded-md border border-border bg-muted/50 p-3 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">NEON_AUTH_BASE_URL</span>
                  <span>
                    {envStatus.missingKeys.includes("NEON_AUTH_BASE_URL")
                      ? "missing"
                      : "configured"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">NEON_AUTH_COOKIE_SECRET</span>
                  <span>
                    {envStatus.missingKeys.includes("NEON_AUTH_COOKIE_SECRET")
                      ? "missing"
                      : "configured"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">NEON_DATA_API_URL</span>
                  <span>
                    {envStatus.missingKeys.includes("NEON_DATA_API_URL")
                      ? "missing"
                      : "configured"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">Health Endpoint</span>
                  <Link href="/api/health" className="text-primary hover:underline">
                    /api/health
                  </Link>
                </div>
              </div>
            </CardContent>
            <CardFooter className="text-xs text-muted-foreground">
              <span>See README.md and docs/SECURITY_ARCHITECTURE.md for deployment steps.</span>
            </CardFooter>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="h-full">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Implemented Platform Modules</CardTitle>
                <Badge variant="present">7 / 7 Complete</Badge>
              </div>
              <CardDescription>
                Every core workflow is implemented cleanly without static mock attendance data.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border/70">
                {MODULES_BUILT.map((item) => (
                  <li
                    key={item.phase}
                    className="flex items-center justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground">
                        {item.phase}
                      </span>
                      <Link
                        href={item.href}
                        className="truncate font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {item.name}
                      </Link>
                    </div>
                    <Badge variant="present">Built</Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>

      {/* Role Workspaces Summary */}
      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "Student Portal & QR Scan",
            desc: "Mobile camera QR scanner, course attendance percentages, threshold warnings, and correction requests.",
            icon: QrCode,
            href: "/student",
          },
          {
            title: "Lecturer Session Room",
            desc: "Rotating QR codes, optional classroom PIN & geofence, Realtime check-in roster, and manual audit.",
            icon: BookOpen,
            href: "/lecturer",
          },
          {
            title: "Academic Hierarchy",
            desc: "Multi-tenant institutions, departments, academic years, semesters, sections, offerings, and CSV rosters.",
            icon: Building2,
            href: "/institution",
          },
          {
            title: "Events & Analytics",
            desc: "Independent club/community events (AWS, GDG), explainable insights, and soft anomaly review.",
            icon: CalendarDays,
            href: "/events",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <StaggerItem key={card.title}>
              <Card className="flex h-full flex-col justify-between">
                <CardHeader className="border-b-0 pb-2">
                  <div className="flex size-8 items-center justify-center rounded-md border border-border bg-muted text-primary">
                    <Icon className="size-4" />
                  </div>
                  <CardTitle className="pt-2">{card.title}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs leading-relaxed text-secondary-foreground">
                  {card.desc}
                </CardContent>
                <CardFooter className="border-t-0 pt-0">
                  <Link
                    href={card.href}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Open module
                    <ArrowRight className="size-3.5" />
                  </Link>
                </CardFooter>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      {/* Quick role badges */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <GraduationCap className="size-4" />
        <span>Supported roles:</span>
        <Badge variant="neutral">Super Admin</Badge>
        <Badge variant="neutral">Institution Admin</Badge>
        <Badge variant="neutral">Department Admin</Badge>
        <Badge variant="neutral">Lecturer</Badge>
        <Badge variant="neutral">Student</Badge>
        <Badge variant="neutral">Event Organizer</Badge>
        <Activity className="ml-2 size-4" />
        <span>Built for AASTU Pilot &amp; Ethiopian Universities</span>
      </div>
    </PageTransition>
  );
}
