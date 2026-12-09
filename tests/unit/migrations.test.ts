// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase", "migrations");

describe("PostgreSQL Migration Integrity", () => {
  it("enables RLS on every application table", () => {
    const rlsSql = readFileSync(
      path.join(MIGRATIONS_DIR, "0004_rls_policies_and_security_helpers.sql"),
      "utf8",
    );

    const expectedTables = [
      "profiles",
      "institutions",
      "departments",
      "institution_memberships",
      "department_assignments",
      "institutional_roster_entries",
      "academic_years",
      "academic_terms",
      "sections",
      "courses",
      "course_offerings",
      "class_schedules",
      "course_lecturers",
      "enrollments",
      "organizations",
      "organization_memberships",
      "events",
      "event_registrations",
      "attendance_sessions",
      "attendance_session_secrets",
      "attendance_session_participants",
      "attendance_records",
      "correction_requests",
      "attendance_audit_logs",
      "user_notifications",
    ];

    for (const table of expectedTables) {
      expect(rlsSql).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("enforces append-only protections on attendance_audit_logs", () => {
    const auditSql = readFileSync(
      path.join(MIGRATIONS_DIR, "0003_attendance_sessions_records_and_audit.sql"),
      "utf8",
    );

    expect(auditSql).toContain("trg_audit_logs_immutable");
    expect(auditSql).toContain("before update or delete on public.attendance_audit_logs");
    expect(auditSql).toContain("revoke update, delete, truncate on public.attendance_audit_logs");
  });

  it("isolates session secrets from student-readable attendance_sessions", () => {
    const rlsSql = readFileSync(
      path.join(MIGRATIONS_DIR, "0004_rls_policies_and_security_helpers.sql"),
      "utf8",
    );
    const rpcSql = readFileSync(
      path.join(MIGRATIONS_DIR, "0005_transactional_rpcs_and_views.sql"),
      "utf8",
    );

    expect(rlsSql).toContain("create policy session_secrets_manager_only");
    expect(rpcSql).toContain("attendance_session_participants");
    expect(rpcSql).toContain("close_attendance_session");
  });
});
