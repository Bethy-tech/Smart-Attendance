# Smart Attendance

Multi-tenant academic and event attendance management platform engineered for **Addis Ababa Science and Technology University (AASTU)** and universities, clubs, and organizations across Ethiopia.

## Architecture Highlights
- **Frontend:** Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS v4, customized Radix/shadcn primitives, `motion/react` with global `prefers-reduced-motion` support, and light/dark themes.
- **Backend & Security:** Neon (serverless PostgreSQL with Row Level Security), Neon Auth (managed Better Auth) and the Neon Data API via `@neondatabase/neon-js`. Every query runs under the signed-in user's JWT, so RLS applies. All Neon settings are server-only (`src/lib/neon/`); there is no service-role key. Live rosters refresh by polling.
- **Academic & Event Model:** Explicit separation of Institutions → Departments → Academic Years → Terms/Semesters → Sections → Reusable Course Catalog → Term/Section Course Offerings → Class Schedules, alongside independent Organizations/Clubs and Events.
- **Smart QR Engine:** Cryptographically random rotating opaque tokens stored as SHA-256 hashes inside an RLS-isolated `attendance_session_secrets` table, optional Classroom PIN & optional Geofencing (soft anomaly flags for human review—never mandatory device fingerprinting or punitive automation), participant roster snapshots on session open, and automatic `absent` finalization on session close.
- **Auditability:** Append-only `attendance_audit_logs` protected by database triggers and privilege revocations (with superuser limits documented in `docs/SECURITY_ARCHITECTURE.md`).

## Quick Setup (Neon + Vercel)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create a Neon project** at neon.tech. In the Neon Console open *Data API*, enable it and choose **Managed Better Auth**.
3. **Apply SQL migrations & AASTU pilot seed:** in the Neon SQL Editor run, in order (or run `db/all_migrations.sql` in one go):
   1. `db/migrations/0001_core_identity_and_institutions.sql`
   2. `db/migrations/0002_academic_hierarchy_and_events.sql`
   3. `db/migrations/0003_attendance_sessions_records_and_audit.sql`
   4. `db/migrations/0004_rls_policies_and_security_helpers.sql`
   5. `db/migrations/0005_transactional_rpcs_and_views.sql`
   6. `db/migrations/0006_neon_data_api_grants.sql`
   7. *(Optional AASTU pilot starter)* `db/seed/0001_aastu_pilot_seed.sql`
4. **Configure environment variables:** copy `.env.example` to `.env.local` and fill in the values from the Neon Console (Auth and Data API pages):
   ```bash
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEON_AUTH_BASE_URL=https://.../neondb/auth
   NEON_DATA_API_URL=https://.../neondb/rest/v1
   NEON_AUTH_COOKIE_SECRET=<openssl rand -base64 32>
   ATTENDANCE_TOKEN_SECRET=<32-byte hex secret>
   ```
5. **Promote your first Super Admin** (after signing up once):
   ```sql
   update public.profiles set is_super_admin = true where email = 'your-admin@aastu.edu.et';
   ```
6. **Run locally or deploy to Vercel:**
   ```bash
   npm run dev
   ```
   On Vercel, add the same five variables in *Project Settings → Environment Variables*.

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
