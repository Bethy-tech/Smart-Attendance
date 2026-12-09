import {
  ArrowRight,
  CheckCircle2,
  Database,
  Layers,
  Lock,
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
import { getPublicEnvStatus } from "@/lib/env";

const ARCHITECTURE_PILLARS = [
  {
    title: "Multi-Tenant Isolation",
    detail:
      "Every institution, department, academic year, term, section, and course offering is scoped for PostgreSQL Row Level Security.",
    icon: Database,
    status: "Phase 1 Next",
  },
  {
    title: "Server-Authoritative QR",
    detail:
      "Rotating hashed session tokens with optional geofencing, classroom PIN, and transparent non-invasive anomaly flags.",
    icon: Lock,
    status: "Phase 3 Scheduled",
  },
  {
    title: "Complete Session Accounting",
    detail:
      "Participant roster snapshot on session open; unchecked eligible students finalized as absent on close with audit trail.",
    icon: Layers,
    status: "Phase 3 Scheduled",
  },
];

const ROADMAP_PHASES = [
  { phase: "Phase 0", name: "Foundation, Design Tokens, Motion & App Shell", state: "active" },
  { phase: "Phase 1", name: "Database Schema, RLS Policies, Onboarding & Auth", state: "upcoming" },
  { phase: "Phase 2", name: "Institutions, Academic Years, Terms & Courses", state: "upcoming" },
  { phase: "Phase 3", name: "Smart QR Engine, Live Roster & Manual Audit", state: "upcoming" },
  { phase: "Phase 4", name: "Student & Lecturer Dashboards + Corrections", state: "upcoming" },
  { phase: "Phase 5", name: "Clubs, AWS/GDG Events & Independent Eligibility", state: "upcoming" },
  { phase: "Phase 6", name: "Analytics, Anomaly Review & Explainable Insights", state: "upcoming" },
] as const;

export default function HomePage() {
  const envStatus = getPublicEnvStatus();

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge variant="default">Phase 0 · Foundation</Badge>
            <span className="font-mono text-xs text-muted-foreground">AASTU Pilot Architecture</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Smart Attendance Platform Foundation
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-secondary-foreground">
            Production workspace shell built with Next.js App Router, strict TypeScript,
            tokenized Tailwind styling, accessible Radix primitives, Motion for React, and
            Supabase SSR client boundaries.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Button asChild variant="outline">
            <Link href="/foundation">
              <Sparkles className="size-4" />
              UI & Motion Tokens
            </Link>
          </Button>
          <Button asChild>
            <Link href="/api/health" target="_blank">
              Health Endpoint
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Real Environment Readiness (No fake data) */}
      <StaggerContainer className="grid gap-4 md:grid-cols-2">
        <StaggerItem>
          <Card className="h-full">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Hosted Supabase Client Readiness</CardTitle>
                <Badge variant={envStatus.isSupabaseConfigured ? "present" : "warning"}>
                  {envStatus.isSupabaseConfigured ? "Configured" : "Awaiting Keys"}
                </Badge>
              </div>
              <CardDescription>
                Live server inspection of required public environment configuration.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {envStatus.isSupabaseConfigured ? (
                <div className="flex items-start gap-2.5 rounded-md border border-present-border bg-present-soft p-3 text-xs text-present">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Public Supabase variables validated.</p>
                    <p className="mt-0.5 opacity-90">
                      Browser, Server Component, and Proxy session refresh clients are ready.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-md border border-warning-border bg-warning-soft p-3 text-xs text-warning">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Hosted Supabase credentials not yet provided.</p>
                    <p className="mt-0.5 text-secondary-foreground">
                      Copy <code className="font-mono text-foreground">.env.example</code> to{" "}
                      <code className="font-mono text-foreground">.env.local</code> and add your
                      hosted Supabase project keys to enable live database operations in Phase 1.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 rounded-md border border-border bg-muted/50 p-3 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">NEXT_PUBLIC_SUPABASE_URL</span>
                  <span className="text-foreground">
                    {envStatus.missingPublicKeys.includes("NEXT_PUBLIC_SUPABASE_URL")
                      ? "missing"
                      : "set"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">NEXT_PUBLIC_SUPABASE_ANON_KEY</span>
                  <span className="text-foreground">
                    {envStatus.missingPublicKeys.includes("NEXT_PUBLIC_SUPABASE_ANON_KEY")
                      ? "missing"
                      : "set"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-secondary-foreground">NEXT_PUBLIC_APP_URL</span>
                  <span className="text-foreground">{envStatus.appUrl}</span>
                </div>
              </div>
            </CardContent>
            <CardFooter className="text-xs text-muted-foreground">
              <span>Service-role key stays strictly server-only (`src/lib/supabase/admin.ts`).</span>
            </CardFooter>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="h-full">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Incremental Delivery Roadmap</CardTitle>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  1 / 7 active
                </span>
              </div>
              <CardDescription>
                Real module progression. Unbuilt modules remain honestly labeled until implemented
                and verified.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border/70">
                {ROADMAP_PHASES.map((item) => (
                  <li
                    key={item.phase}
                    className="flex items-center justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground">
                        {item.phase}
                      </span>
                      <span className="truncate font-medium text-foreground">{item.name}</span>
                    </div>
                    <Badge variant={item.state === "active" ? "present" : "neutral"}>
                      {item.state === "active" ? "In Progress" : "Scheduled"}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>

      {/* Architectural Guardrails */}
      <StaggerContainer className="grid gap-4 md:grid-cols-3">
        {ARCHITECTURE_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <StaggerItem key={pillar.title}>
              <Card className="h-full">
                <CardHeader className="border-b-0 pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex size-8 items-center justify-center rounded-md border border-border bg-muted text-primary">
                      <Icon className="size-4" />
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {pillar.status}
                    </span>
                  </div>
                  <CardTitle className="pt-2">{pillar.title}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-xs leading-relaxed text-secondary-foreground">
                    {pillar.detail}
                  </p>
                </CardContent>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>
    </PageTransition>
  );
}
