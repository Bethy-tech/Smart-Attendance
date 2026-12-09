# Smart Attendance

Multi-tenant academic and event attendance management platform engineered for **Addis Ababa Science and Technology University (AASTU)** and universities, clubs, and organizations across Ethiopia.

## Architecture Highlights
- **Frontend:** Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS v4, customized Radix/shadcn primitives, `motion/react` with global `prefers-reduced-motion` support, and light/dark themes.
- **Backend & Security:** Hosted Supabase (PostgreSQL, Auth, Realtime, Row Level Security) with `@supabase/ssr`. Service-role keys remain strictly server-only (`src/lib/supabase/admin.ts`).
- **Academic & Event Model:** Explicit separation of Institutions → Departments → Academic Years → Terms/Semesters → Sections → Reusable Course Catalog → Term/Section Course Offerings → Class Schedules, alongside independent Organizations/Clubs and Events.
- **Smart QR Engine:** Cryptographically random rotating opaque tokens stored as SHA-256 hashes inside an RLS-isolated `attendance_session_secrets` table, optional Classroom PIN & optional Geofencing (soft anomaly flags for human review—never mandatory device fingerprinting or punitive automation), participant roster snapshots on session open, and automatic `absent` finalization on session close.
- **Auditability:** Append-only `attendance_audit_logs` protected by database triggers and privilege revocations (with superuser limits documented in `docs/SECURITY_ARCHITECTURE.md`).

## Quick Setup (Hosted Supabase)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and supply your hosted Supabase project credentials:
   ```env
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ATTENDANCE_TOKEN_SECRET=your-32-byte-hex-secret
   ```
3. **Apply SQL migrations & AASTU pilot seed:**
   In your hosted Supabase SQL Editor, execute in order:
   1. `supabase/migrations/0001_core_identity_and_institutions.sql`
   2. `supabase/migrations/0002_academic_hierarchy_and_events.sql`
   3. `supabase/migrations/0003_attendance_sessions_records_and_audit.sql`
   4. `supabase/migrations/0004_rls_policies_and_security_helpers.sql`
   5. `supabase/migrations/0005_transactional_rpcs_and_views.sql`
   6. *(Optional AASTU pilot starter)* `supabase/seed/0001_aastu_pilot_seed.sql`
4. **Promote your first Super Admin (once signed up):**
   ```sql
   update public.profiles set is_super_admin = true where email = 'your-admin@aastu.edu.et';
   ```
5. **Run locally or deploy to Vercel:**
   ```bash
   npm run dev
   ```

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
