# Neon database setup (replaces supabase/)

## Before you run anything
1. Neon Console -> your project -> **Postgres database -> Data API -> Enable**, choose **Managed Better Auth**.
   This creates `auth.user_id()`, the `authenticated`/`anonymous` roles and `neon_auth."user"`.
2. Open the **SQL Editor** (branch `production`, database `neondb`).

## Run in this order (or paste `all_migrations.sql` once)
1. migrations/0001_core_identity_and_institutions.sql
2. migrations/0002_academic_hierarchy_and_events.sql
3. migrations/0003_attendance_sessions_records_and_audit.sql
4. migrations/0004_rls_policies_and_security_helpers.sql
5. migrations/0005_transactional_rpcs_and_views.sql
6. migrations/0006_neon_data_api_grants.sql
7. (optional) seed/0001_aastu_pilot_seed.sql

## First Super Admin (after you have signed up once in the app)
    update public.profiles set is_super_admin = true where email = 'your-admin@aastu.edu.et';

## What changed vs the Supabase version
- `auth.uid()` -> `public.app_uid()` (reads the Neon JWT user, or `app.user_id` on direct server connections)
- `profiles.id` no longer has a foreign key to `auth.users`; it is filled by a trigger on `neon_auth."user"`
  and by `public.ensure_my_profile()` (call it after sign-in).
- Supabase Realtime publication and `anon`/`service_role` revokes removed.
- New 0006: explicit grants for the Data API roles (Supabase did this implicitly).
