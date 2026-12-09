"use client";

import {
  AlertCircle,
  Building2,
  CalendarRange,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Plus,
  Settings2,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useActionState, useMemo, useState } from "react";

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
  createAcademicTermAction,
  createAcademicYearAction,
  createDepartmentAction,
  reviewMembershipRequestAction,
  updateInstitutionPolicyAction,
  uploadRosterCsvAction,
} from "@/features/institutions/actions";
import { parseRosterCsv } from "@/lib/validation/academics";

interface InstitutionConsoleProps {
  institution: {
    id: string;
    name: string;
    shortName: string;
    allowedDomains: string[];
    defaultThresholdPct: number;
    defaultQrWindowMinutes: number;
    qrRotationSeconds: number;
  };
  departments: { id: string; code: string; name: string; description: string | null }[];
  academicYears: {
    id: string;
    name: string;
    startsOn: string;
    endsOn: string;
    isCurrent: boolean;
  }[];
  academicTerms: {
    id: string;
    academicYearId: string;
    name: string;
    termNumber: number;
    startsOn: string;
    endsOn: string;
    isCurrent: boolean;
  }[];
  pendingMemberships: {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    role: string;
    institutionalIdNumber: string | null;
    departmentId: string | null;
    note: string | null;
    createdAt: string;
  }[];
  activeMemberCount: number;
  rosterUnclaimedCount: number;
}

export function InstitutionConsole({
  institution,
  departments,
  academicYears,
  academicTerms,
  pendingMemberships,
  activeMemberCount,
  rosterUnclaimedCount,
}: InstitutionConsoleProps) {
  const [deptState, deptAction, deptPending] = useActionState(createDepartmentAction, null);
  const [yearState, yearAction, yearPending] = useActionState(createAcademicYearAction, null);
  const [termState, termAction, termPending] = useActionState(createAcademicTermAction, null);
  const [policyState, policyAction, policyPending] = useActionState(
    updateInstitutionPolicyAction,
    null,
  );
  const [rosterState, rosterAction, rosterPending] = useActionState(
    uploadRosterCsvAction,
    null,
  );
  const [reviewState, reviewAction, reviewPending] = useActionState(
    reviewMembershipRequestAction,
    null,
  );

  const [selectedYearId, setSelectedYearId] = useState(academicYears[0]?.id ?? "");
  const [csvContent, setCsvContent] = useState(
    "institutional_id_number,email,full_name,intended_role,department_code\n",
  );

  const csvPreview = useMemo(() => {
    if (!csvContent.trim()) return null;
    return parseRosterCsv(csvContent);
  }, [csvContent]);

  return (
    <PageTransition className="space-y-6">
      <div className="border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">Institution Administrator</Badge>
          <span className="font-mono text-xs text-muted-foreground">
            {institution.shortName}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{institution.name}</h1>
        <p className="mt-1 text-sm text-secondary-foreground">
          Manage departments, academic calendars, institutional verification rosters, and attendance policies.
        </p>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <StatCard label="Departments" value={departments.length} icon={Building2} />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Active Verified Users" value={activeMemberCount} icon={UserCheck} tone="present" />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Pending Approval Queue"
            value={pendingMemberships.length}
            icon={AlertCircle}
            tone={pendingMemberships.length > 0 ? "warning" : "default"}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            label="Unclaimed Roster Entries"
            value={rosterUnclaimedCount}
            icon={FileSpreadsheet}
          />
        </StaggerItem>
      </StaggerContainer>

      <Tabs defaultValue="verification">
        <TabsList className="flex-wrap">
          <TabsTrigger value="verification">Verification &amp; CSV Roster</TabsTrigger>
          <TabsTrigger value="structure">Departments &amp; Calendar</TabsTrigger>
          <TabsTrigger value="policies">Institutional Policies</TabsTrigger>
        </TabsList>

        <TabsContent value="verification" className="grid gap-6 lg:grid-cols-2">
          {/* Manual Verification Queue */}
          <Card>
            <CardHeader>
              <CardTitle>Pending Verification Queue</CardTitle>
              <CardDescription>
                Accounts whose email/ID did not match an imported CSV roster entry require admin approval.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {reviewState && !reviewState.ok ? (
                <div className="rounded-md border border-absent-border bg-absent-soft p-2.5 text-xs text-absent">
                  {reviewState.message}
                </div>
              ) : null}

              {pendingMemberships.length === 0 ? (
                <EmptyState
                  icon={UserCheck}
                  title="Verification queue is clear"
                  description="No pending institutional membership requests require manual review."
                />
              ) : (
                <div className="divide-y divide-border">
                  {pendingMemberships.map((item) => (
                    <div key={item.id} className="space-y-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">{item.fullName}</p>
                          <p className="font-mono text-xs text-secondary-foreground">
                            {item.email}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            ID: <span className="font-mono">{item.institutionalIdNumber ?? "N/A"}</span> ·
                            Role: <span className="font-mono">{item.role}</span>
                          </p>
                          {item.note ? (
                            <p className="mt-1 text-xs italic text-secondary-foreground">
                              &ldquo;{item.note}&rdquo;
                            </p>
                          ) : null}
                        </div>
                        <Badge variant="warning">Pending</Badge>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <form action={reviewAction}>
                          <input type="hidden" name="membershipId" value={item.id} />
                          <input type="hidden" name="decision" value="active" />
                          <input
                            type="hidden"
                            name="departmentId"
                            value={item.departmentId ?? ""}
                          />
                          <Button size="sm" type="submit" disabled={reviewPending}>
                            <CheckCircle2 className="size-3.5" />
                            Approve
                          </Button>
                        </form>
                        <form action={reviewAction}>
                          <input type="hidden" name="membershipId" value={item.id} />
                          <input type="hidden" name="decision" value="rejected" />
                          <Button
                            size="sm"
                            variant="destructive"
                            type="submit"
                            disabled={reviewPending}
                          >
                            <XCircle className="size-3.5" />
                            Reject
                          </Button>
                        </form>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* CSV Roster Import */}
          <Card>
            <CardHeader>
              <CardTitle>Institutional Roster CSV Import</CardTitle>
              <CardDescription>
                Pre-authorize students and lecturers for automatic verification during onboarding.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={rosterAction} className="space-y-3.5">
                <input type="hidden" name="institutionId" value={institution.id} />
                {rosterState && !rosterState.ok ? (
                  <div className="rounded-md border border-absent-border bg-absent-soft p-2.5 text-xs text-absent">
                    {rosterState.message}
                  </div>
                ) : null}
                {rosterState?.ok ? (
                  <div className="rounded-md border border-present-border bg-present-soft p-2.5 text-xs text-present">
                    Imported {rosterState.data.importedCount} roster entries successfully.
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="roster-file">Upload CSV File</Label>
                  <Input
                    id="roster-file"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      file.text().then((text) => setCsvContent(text));
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="roster-csv">
                    CSV Rows (`id_number,email,full_name,role,department_code`)
                  </Label>
                  <Textarea
                    id="roster-csv"
                    name="csvContent"
                    rows={6}
                    className="font-mono text-xs"
                    value={csvContent}
                    onChange={(e) => setCsvContent(e.target.value)}
                  />
                </div>

                {csvPreview ? (
                  <div className="rounded-md border border-border bg-muted/50 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Parsed Preview</span>
                      <span className="font-mono tabular-nums">
                        {csvPreview.rows.length} valid · {csvPreview.errors.length} errors
                      </span>
                    </div>
                    {csvPreview.errors[0] ? (
                      <p className="mt-1 text-absent">
                        Line {csvPreview.errors[0].line}: {csvPreview.errors[0].message}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <Button
                  type="submit"
                  className="w-full"
                  disabled={
                    rosterPending || !csvPreview || csvPreview.rows.length === 0 || csvPreview.errors.length > 0
                  }
                >
                  {rosterPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Importing Roster...
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="size-4" />
                      Import Pre-Authorized Roster
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="structure" className="grid gap-6 lg:grid-cols-3">
          {/* Departments */}
          <Card>
            <CardHeader>
              <CardTitle>Departments</CardTitle>
              <CardDescription>Academic units within {institution.shortName}.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form action={deptAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institution.id} />
                {deptState && !deptState.ok ? (
                  <p className="text-xs text-absent">{deptState.message}</p>
                ) : null}
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="dept-code">Code</Label>
                    <Input id="dept-code" name="code" required placeholder="SENG" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label htmlFor="dept-name">Name</Label>
                    <Input id="dept-name" name="name" required placeholder="Software Engineering" />
                  </div>
                </div>
                <Button size="sm" type="submit" className="w-full" disabled={deptPending}>
                  <Plus className="size-3.5" />
                  Add Department
                </Button>
              </form>

              <div className="divide-y divide-border pt-2">
                {departments.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2 text-xs">
                    <span className="font-medium">{d.name}</span>
                    <Badge variant="neutral">{d.code}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Academic Years */}
          <Card>
            <CardHeader>
              <CardTitle>Academic Years</CardTitle>
              <CardDescription>Annual academic calendar definitions.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form action={yearAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institution.id} />
                {yearState && !yearState.ok ? (
                  <p className="text-xs text-absent">{yearState.message}</p>
                ) : null}
                <div className="space-y-1">
                  <Label htmlFor="year-name">Academic Year</Label>
                  <Input id="year-name" name="name" required placeholder="2026/2027" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="year-start">Starts On</Label>
                    <Input id="year-start" name="startsOn" type="date" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="year-end">Ends On</Label>
                    <Input id="year-end" name="endsOn" type="date" required />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-secondary-foreground">
                  <input type="checkbox" name="isCurrent" className="rounded border-border" />
                  Set as current academic year
                </label>
                <Button size="sm" type="submit" className="w-full" disabled={yearPending}>
                  <CalendarRange className="size-3.5" />
                  Add Academic Year
                </Button>
              </form>

              <div className="divide-y divide-border pt-2">
                {academicYears.map((y) => (
                  <div key={y.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-medium">{y.name}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {y.startsOn} → {y.endsOn}
                      </p>
                    </div>
                    {y.isCurrent ? <Badge variant="present">Current</Badge> : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Academic Terms / Semesters */}
          <Card>
            <CardHeader>
              <CardTitle>Semesters / Terms</CardTitle>
              <CardDescription>Terms linked to an academic year.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form action={termAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institution.id} />
                <input type="hidden" name="academicYearId" value={selectedYearId} />
                {termState && !termState.ok ? (
                  <p className="text-xs text-absent">{termState.message}</p>
                ) : null}
                <div className="space-y-1">
                  <Label>Academic Year</Label>
                  <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select academic year" />
                    </SelectTrigger>
                    <SelectContent>
                      {academicYears.map((y) => (
                        <SelectItem key={y.id} value={y.id}>
                          {y.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2 space-y-1">
                    <Label htmlFor="term-name">Term Name</Label>
                    <Input id="term-name" name="name" required placeholder="Semester I" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="term-num">Number</Label>
                    <Input
                      id="term-num"
                      name="termNumber"
                      type="number"
                      min={1}
                      max={4}
                      defaultValue={1}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="term-start">Starts On</Label>
                    <Input id="term-start" name="startsOn" type="date" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="term-end">Ends On</Label>
                    <Input id="term-end" name="endsOn" type="date" required />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-secondary-foreground">
                  <input type="checkbox" name="isCurrent" className="rounded border-border" />
                  Set as active term
                </label>
                <Button
                  size="sm"
                  type="submit"
                  className="w-full"
                  disabled={termPending || !selectedYearId}
                >
                  <Plus className="size-3.5" />
                  Add Semester / Term
                </Button>
              </form>

              <div className="divide-y divide-border pt-2">
                {academicTerms.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-medium">{t.name}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {t.startsOn} → {t.endsOn}
                      </p>
                    </div>
                    {t.isCurrent ? <Badge variant="present">Current</Badge> : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="policies">
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle>Institutional Attendance &amp; QR Policies</CardTitle>
              <CardDescription>
                Default threshold warnings and QR token rotation windows for {institution.shortName}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={policyAction} className="space-y-4">
                <input type="hidden" name="institutionId" value={institution.id} />
                {policyState?.ok ? (
                  <div className="rounded-md border border-present-border bg-present-soft p-2.5 text-xs text-present">
                    Policy settings saved.
                  </div>
                ) : null}
                {policyState && !policyState.ok ? (
                  <div className="rounded-md border border-absent-border bg-absent-soft p-2.5 text-xs text-absent">
                    {policyState.message}
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pol-threshold">Min Attendance %</Label>
                    <Input
                      id="pol-threshold"
                      name="defaultAttendanceThresholdPct"
                      type="number"
                      min={10}
                      max={100}
                      defaultValue={institution.defaultThresholdPct}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pol-window">QR Window (mins)</Label>
                    <Input
                      id="pol-window"
                      name="defaultQrWindowMinutes"
                      type="number"
                      min={1}
                      max={180}
                      defaultValue={institution.defaultQrWindowMinutes}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pol-rot">Rotation (secs)</Label>
                    <Input
                      id="pol-rot"
                      name="qrRotationSeconds"
                      type="number"
                      min={5}
                      max={60}
                      defaultValue={institution.qrRotationSeconds}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pol-domains">Allowed Email Domains</Label>
                  <Input
                    id="pol-domains"
                    name="allowedEmailDomains"
                    defaultValue={institution.allowedDomains.join(", ")}
                  />
                </div>

                <Button type="submit" disabled={policyPending}>
                  <Settings2 className="size-4" />
                  Save Policy Settings
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageTransition>
  );
}
