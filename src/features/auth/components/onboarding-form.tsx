"use client";

import { AlertCircle, CheckCircle2, Clock3, Loader2, ShieldCheck } from "lucide-react";
import { useActionState, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitOnboardingAction } from "@/features/auth/actions";
import type { UserMembershipContext } from "@/lib/auth/session";

interface InstitutionOption {
  id: string;
  name: string;
  shortName: string;
}

interface DepartmentOption {
  id: string;
  institutionId: string;
  code: string;
  name: string;
}

interface OnboardingFormProps {
  institutions: InstitutionOption[];
  departments: DepartmentOption[];
  existingMemberships: UserMembershipContext[];
}

export function OnboardingForm({
  institutions,
  departments,
  existingMemberships,
}: OnboardingFormProps) {
  const [selectedInstitutionId, setSelectedInstitutionId] = useState(
    institutions[0]?.id ?? "",
  );
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>("");
  const [intendedRole, setIntendedRole] = useState<string>("student");
  const [state, formAction, isPending] = useActionState(submitOnboardingAction, null);

  const filteredDepartments = useMemo(
    () => departments.filter((dept) => dept.institutionId === selectedInstitutionId),
    [departments, selectedInstitutionId],
  );

  return (
    <div className="space-y-5">
      {existingMemberships.length > 0 ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
          <p className="text-xs font-medium text-foreground">Your Institutional Memberships</p>
          <ul className="space-y-1.5">
            {existingMemberships.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate text-secondary-foreground">
                  {m.institutionShortName} ·{" "}
                  <span className="font-mono text-foreground">{m.role}</span>{" "}
                  {m.institutionalIdNumber ? `(${m.institutionalIdNumber})` : ""}
                </span>
                <Badge
                  variant={
                    m.status === "active"
                      ? "present"
                      : m.status === "pending_verification"
                        ? "warning"
                        : "absent"
                  }
                >
                  {m.status === "pending_verification" ? "Pending Approval" : m.status}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {state?.ok ? (
        <div className="space-y-2 rounded-md border border-warning-border bg-warning-soft p-3.5 text-xs">
          <div className="flex items-center gap-2 font-medium text-warning">
            <Clock3 className="size-4 shrink-0" />
            <span>Queued for Institutional Verification</span>
          </div>
          <p className="leading-relaxed text-secondary-foreground">
            Your email and ID did not match an unclaimed pre-uploaded institutional roster
            entry, so your membership request has been placed in your institution&apos;s
            administrator approval queue.
          </p>
        </div>
      ) : null}

      {state && !state.ok ? (
        <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{state.message}</span>
        </div>
      ) : null}

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="institutionId" value={selectedInstitutionId} />
        <input type="hidden" name="departmentId" value={selectedDepartmentId} />
        <input type="hidden" name="intendedRole" value={intendedRole} />

        <div className="space-y-1.5">
          <Label>Institution</Label>
          {institutions.length === 0 ? (
            <p className="rounded-md border border-border bg-muted p-2.5 text-xs text-secondary-foreground">
              No active institutions found yet. Ask a Super Administrator to seed or register an institution.
            </p>
          ) : (
            <Select
              value={selectedInstitutionId}
              onValueChange={(value) => {
                setSelectedInstitutionId(value);
                setSelectedDepartmentId("");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select institution" />
              </SelectTrigger>
              <SelectContent>
                {institutions.map((inst) => (
                  <SelectItem key={inst.id} value={inst.id}>
                    {inst.shortName} — {inst.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Role</Label>
          <Select value={intendedRole} onValueChange={setIntendedRole}>
            <SelectTrigger>
              <SelectValue placeholder="Select institutional role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="student">Student</SelectItem>
              <SelectItem value="lecturer">Lecturer / Instructor</SelectItem>
              <SelectItem value="event_organizer">Event / Club Organizer</SelectItem>
              <SelectItem value="department_admin">Department Administrator</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filteredDepartments.length > 0 ? (
          <div className="space-y-1.5">
            <Label>Department (Optional)</Label>
            <Select value={selectedDepartmentId} onValueChange={setSelectedDepartmentId}>
              <SelectTrigger>
                <SelectValue placeholder="Select department" />
              </SelectTrigger>
              <SelectContent>
                {filteredDepartments.map((dept) => (
                  <SelectItem key={dept.id} value={dept.id}>
                    {dept.code} — {dept.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="inst-id-number">Institutional ID Number</Label>
          <Input
            id="inst-id-number"
            name="institutionalIdNumber"
            required
            placeholder="ETS0123/14 or STAFF-0042"
            disabled={institutions.length === 0 || isPending}
          />
          <p className="text-[11px] text-muted-foreground">
            Matched automatically against pre-uploaded CSV rosters, or routed to manual admin review.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="verification-note">Verification Note (Optional)</Label>
          <Input
            id="verification-note"
            name="note"
            placeholder="Section, batch year, or club details if not on roster"
            disabled={institutions.length === 0 || isPending}
          />
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={institutions.length === 0 || isPending}
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Verifying institutional record...
            </>
          ) : (
            <>
              <ShieldCheck className="size-4" />
              Verify Institutional Membership
            </>
          )}
        </Button>

        <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-2.5 text-[11px] text-secondary-foreground">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            Club or event organizers can also participate independently under Events &amp; Clubs once signed in.
          </span>
        </div>
      </form>
    </div>
  );
}
