"use client";

import { AlertCircle, Building2, CheckCircle2, Globe2, Loader2, Plus, Users } from "lucide-react";
import { useActionState } from "react";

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
import { createInstitutionAction } from "@/features/institutions/actions";

interface InstitutionSummary {
  id: string;
  name: string;
  shortName: string;
  slug: string;
  city: string;
  country: string;
  status: string;
  allowedDomains: string[];
  createdAt: string;
}

interface SuperAdminConsoleProps {
  institutions: InstitutionSummary[];
  totalProfiles: number;
  totalSessions: number;
}

export function SuperAdminConsole({
  institutions,
  totalProfiles,
  totalSessions,
}: SuperAdminConsoleProps) {
  const [state, formAction, isPending] = useActionState(createInstitutionAction, null);

  return (
    <PageTransition className="space-y-6">
      <div className="border-b border-border pb-5">
        <Badge variant="default">Super Administrator</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Platform &amp; Multi-Tenant Control
        </h1>
        <p className="mt-1 text-sm text-secondary-foreground">
          Provision independent universities and organizations across Ethiopia with isolated tenant data.
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-3">
        <StaggerItem>
          <StatCard
            label="Registered Institutions"
            value={institutions.length}
            icon={Building2}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Platform Accounts"
            value={totalProfiles}
            icon={Users}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Total Attendance Sessions"
            value={totalSessions}
            icon={Globe2}
            tone="present"
          />
        </StaggerItem>
      </StaggerContainer>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Register New Institution</CardTitle>
            <CardDescription>
              Creates an isolated tenant boundary without altering platform architecture.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction} className="space-y-3.5">
              {state && !state.ok ? (
                <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-2.5 text-xs text-absent">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{state.message}</span>
                </div>
              ) : null}
              {state?.ok ? (
                <div className="flex items-center gap-2 rounded-md border border-present-border bg-present-soft p-2.5 text-xs text-present">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>Institution provisioned successfully.</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="inst-name">Full Name</Label>
                <Input
                  id="inst-name"
                  name="name"
                  required
                  placeholder="Addis Ababa Science and Technology University"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inst-short">Short Code</Label>
                  <Input id="inst-short" name="shortName" required placeholder="AASTU" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inst-slug">URL Slug</Label>
                  <Input id="inst-slug" name="slug" required placeholder="aastu" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inst-city">City</Label>
                  <Input id="inst-city" name="city" defaultValue="Addis Ababa" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inst-country">Country</Label>
                  <Input id="inst-country" name="country" defaultValue="Ethiopia" />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inst-domains">Allowed Email Domains (comma-separated)</Label>
                <Input
                  id="inst-domains"
                  name="allowedEmailDomains"
                  placeholder="aastu.edu.et, aastustudent.edu.et"
                />
              </div>

              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Provisioning...
                  </>
                ) : (
                  <>
                    <Plus className="size-4" />
                    Create Institution
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Active &amp; Provisioned Institutions</CardTitle>
            <CardDescription>
              Real tenant directory ordered by creation time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {institutions.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No institutions created yet"
                description="Run the AASTU pilot seed migration or create your first institution using the provisioning form."
              />
            ) : (
              <div className="divide-y divide-border">
                {institutions.map((inst) => (
                  <div
                    key={inst.id}
                    className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {inst.shortName}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          /{inst.slug}
                        </span>
                      </div>
                      <p className="truncate text-xs text-secondary-foreground">{inst.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {inst.city}, {inst.country}
                        {inst.allowedDomains.length > 0
                          ? ` · ${inst.allowedDomains.join(", ")}`
                          : ""}
                      </p>
                    </div>
                    <Badge variant={inst.status === "active" ? "present" : "warning"}>
                      {inst.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
