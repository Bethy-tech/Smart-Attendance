# Smart Attendance — Security & Data Integrity Architecture

## 1. Multi-Tenant Data Isolation
- Every academic entity (`departments`, `academic_years`, `academic_terms`, `sections`, `courses`, `course_offerings`, `enrollments`, `attendance_sessions`, `attendance_records`, `correction_requests`) carries an explicit `institution_id` foreign key with composite indexes.
- PostgreSQL Row Level Security (RLS) is enabled across all 24 tables in `db/migrations/0004_rls_policies_and_security_helpers.sql`.
- Non-recursive `SECURITY DEFINER` helper functions (`is_super_admin`, `has_institution_role`, `is_department_admin`, `is_offering_lecturer`, `is_offering_student`, `can_manage_session`) pin `SET search_path = public` to prevent search-path hijacking.

## 2. Server-Side Authorization & Key Boundaries
- Neon credentials (`NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `NEON_DATA_API_URL`) are validated solely in `src/lib/env.ts` (`requireNeonEnv`) with an explicit `typeof window !== "undefined"` guard and used only in server-only modules under `src/lib/neon/`. There is no service-role key: all data access runs as the signed-in user under RLS.
- Client components never determine authorization or write attendance statuses directly. Session lifecycle, token rotation, QR verification, manual overrides, and correction approvals run inside verified server handlers and transactional PostgreSQL RPCs.

## 3. Onboarding Verification (Email Ownership != Institutional Membership)
- Email sign-up proves control of an email address only.
- Institutional membership (`institution_memberships`) begins in `pending_verification` unless the user's institutional email, ID number, and role match an unclaimed entry in `institutional_roster_entries` uploaded by an Institution or Department Administrator.
- Unmatched accounts remain isolated in the manual approval queue until verified by an administrator.

## 4. Smart QR Attendance & Privacy
- Rotating QR tokens are generated server-side with `crypto.randomBytes(24)` and only their SHA-256 hashes are persisted (`current_token_hash`, `previous_token_hash` with a narrow grace interval).
- Closing a session clears all token hashes immediately and finalizes `absent` records for unchecked participants captured in the session's opening participant snapshot (`attendance_session_participants`).
- **Privacy safeguard:** No invasive device fingerprinting or mandatory background GPS tracking is required. Optional geofencing is checked only when explicitly configured on a session, and soft anomalies are surfaced transparently for human review rather than automatically punishing students.

## 5. Append-Only Audit Logs & Immutability Limits
- Every session open/close, QR check-in, manual exception, and correction review writes an entry to `attendance_audit_logs`.
- Trigger `trg_audit_logs_immutable` raises an exception on any `UPDATE` or `DELETE`, and `REVOKE UPDATE, DELETE, TRUNCATE` removes mutation privileges from `anon`, `authenticated`, and `service_role`.
- **Documented limit:** As with any PostgreSQL database, an infrastructure-level database superuser or table owner (`postgres`) retains the DDL ability to disable triggers or modify table definitions outside application roles. Operational access to the database owner role must therefore remain tightly restricted in the Neon Console.
