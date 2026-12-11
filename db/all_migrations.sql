-- ============================================================================
-- Migration 0001: Core Identity, Multi-Tenant Institutions, Roles & Onboarding
-- (Neon edition: Neon Postgres + Neon Data API + Managed Better Auth)
--
-- PREREQUISITE: in the Neon Console enable  Postgres database > Data API  with
-- "Managed Better Auth" BEFORE running this file. That creates the `auth`
-- schema (auth.user_id()), the `authenticated` / `anonymous` roles and the
-- `neon_auth."user"` table this migration plugs into.
-- ============================================================================

create extension if not exists "pgcrypto";

-- API roles used by the Neon Data API. Neon creates them when the Data API is
-- enabled; these guarded statements only matter if they are missing.
do $$ begin
  create role authenticated nologin;
exception
  when duplicate_object then null;
  when insufficient_privilege then
    raise notice 'Could not create role "authenticated". Enable the Neon Data API first.';
end $$;

do $$ begin
  create role anonymous nologin;
exception
  when duplicate_object then null;
  when insufficient_privilege then
    raise notice 'Could not create role "anonymous". Enable the Neon Data API first.';
end $$;

-- Current user id, used by every RLS policy and RPC (replaces Supabase auth.uid()).
--   1. Neon Data API request  -> user id from the verified JWT (auth.user_id())
--   2. Direct server (pg) connection -> per-transaction setting, e.g.
--        select set_config('app.user_id', '<uuid>', true);
create or replace function public.app_uid()
returns uuid
language plpgsql
stable
as $$
declare
  v_raw text;
begin
  if to_regprocedure('auth.user_id()') is not null then
    execute 'select auth.user_id()' into v_raw;
  end if;

  if v_raw is null or v_raw = '' then
    v_raw := nullif(current_setting('app.user_id', true), '');
  end if;

  if v_raw is null then
    return null;
  end if;

  begin
    return v_raw::uuid;
  exception when invalid_text_representation then
    return null;
  end;
end;
$$;

-- Enums
do $$ begin
  create type public.institution_status as enum ('active', 'suspended', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.institution_role as enum (
    'institution_admin',
    'department_admin',
    'lecturer',
    'student',
    'event_organizer'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_status as enum (
    'pending_verification',
    'active',
    'suspended',
    'rejected'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.verification_method as enum (
    'roster_match',
    'admin_approved',
    'invite'
  );
exception when duplicate_object then null; end $$;

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- Profiles (1:1 with Neon Auth users: neon_auth."user".id).
-- No foreign key: neon_auth is managed by Neon, so the link is kept by the
-- trigger below and by public.ensure_my_profile().
create table if not exists public.profiles (
  id uuid primary key,
  email text not null,
  full_name text not null,
  avatar_url text,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_email on public.profiles (lower(email));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Institutions (Multi-tenant boundary)
create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null,
  slug text not null unique,
  country text not null default 'Ethiopia',
  city text not null default 'Addis Ababa',
  allowed_email_domains text[] not null default '{}',
  status public.institution_status not null default 'active',
  settings jsonb not null default jsonb_build_object(
    'default_attendance_threshold_pct', 75,
    'default_qr_window_minutes', 10,
    'qr_rotation_seconds', 12,
    'allow_self_signup_with_approval', true
  ),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_institutions_status on public.institutions (status);

drop trigger if exists trg_institutions_updated_at on public.institutions;
create trigger trg_institutions_updated_at
  before update on public.institutions
  for each row execute function public.set_updated_at();

-- Departments
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  code text not null,
  name text not null,
  description text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (institution_id, code)
);

create index if not exists idx_departments_institution on public.departments (institution_id);

drop trigger if exists trg_departments_updated_at on public.departments;
create trigger trg_departments_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

-- Institutional Memberships (Supports multi-context role assignments per user)
create table if not exists public.institution_memberships (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  institutional_id_number text,
  role public.institution_role not null,
  status public.membership_status not null default 'pending_verification',
  verification_method public.verification_method,
  verification_note text,
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (institution_id, user_id, role)
);

create index if not exists idx_inst_memberships_user on public.institution_memberships (user_id, status);
create index if not exists idx_inst_memberships_inst_status on public.institution_memberships (institution_id, status, role);
create index if not exists idx_inst_memberships_dept on public.institution_memberships (department_id) where department_id is not null;

drop trigger if exists trg_inst_memberships_updated_at on public.institution_memberships;
create trigger trg_inst_memberships_updated_at
  before update on public.institution_memberships
  for each row execute function public.set_updated_at();

-- Department-level Scoped Assignments (e.g. Department Admin for SEng while Lecturer elsewhere)
create table if not exists public.department_assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('department_admin', 'lecturer', 'student')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (department_id, user_id, role)
);

create index if not exists idx_dept_assignments_user on public.department_assignments (user_id, institution_id);

-- Pre-uploaded Institutional Roster (CSV onboarding verification)
create table if not exists public.institutional_roster_entries (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  institutional_id_number text not null,
  email text not null,
  full_name text not null,
  intended_role public.institution_role not null,
  claimed_by_user_id uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz,
  imported_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (institution_id, institutional_id_number),
  unique (institution_id, email, intended_role)
);

create index if not exists idx_roster_email on public.institutional_roster_entries (institution_id, lower(email));
create unique index if not exists uq_roster_inst_lower_email_role on public.institutional_roster_entries (institution_id, lower(email), intended_role);
create index if not exists idx_roster_unclaimed on public.institutional_roster_entries (institution_id) where claimed_by_user_id is null;

-- Auto-create profile row when a Neon Auth user is created
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_email text := coalesce(v_row ->> 'email', '');
begin
  insert into public.profiles (id, email, full_name)
  values (
    (v_row ->> 'id')::uuid,
    v_email,
    coalesce(nullif(trim(v_row ->> 'name'), ''), split_part(coalesce(nullif(v_email, ''), 'User'), '@', 1))
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

-- Attach the trigger when Neon Auth's user table is present and we may use it.
do $$ begin
  if to_regclass('neon_auth."user"') is null then
    raise notice 'neon_auth."user" not found: enable Managed Better Auth, then re-run this block.';
  else
    execute 'drop trigger if exists on_auth_user_created on neon_auth."user"';
    execute 'create trigger on_auth_user_created after insert on neon_auth."user" for each row execute function public.handle_new_auth_user()';
  end if;
exception when insufficient_privilege then
  raise notice 'No permission to add a trigger on neon_auth."user"; profiles will be created by public.ensure_my_profile() on first sign-in.';
end $$;

-- Fallback / self-healing: the app calls this right after sign-in. It creates the
-- caller's profile row from neon_auth."user" if the trigger did not (or could not).
create or replace function public.ensure_my_profile()
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := public.app_uid();
  v_profile public.profiles;
  v_user jsonb;
  v_email text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if found then
    return v_profile;
  end if;

  if to_regclass('neon_auth."user"') is null then
    raise exception 'neon_auth."user" not found; enable Managed Better Auth in the Neon Console';
  end if;

  execute 'select to_jsonb(u) from neon_auth."user" u where u.id::text = $1'
    into v_user using v_uid::text;

  if v_user is null then
    raise exception 'No Neon Auth user found for the current session';
  end if;

  v_email := coalesce(v_user ->> 'email', '');

  insert into public.profiles (id, email, full_name)
  values (
    v_uid,
    v_email,
    coalesce(nullif(trim(v_user ->> 'name'), ''), split_part(coalesce(nullif(v_email, ''), 'User'), '@', 1))
  )
  on conflict (id) do update set email = excluded.email
  returning * into v_profile;

  return v_profile;
end;
$$;
-- ============================================================================
-- Migration 0002: Academic Hierarchy, Course Offerings & Independent Events
-- ============================================================================

-- Academic Years (e.g. 2026/2027)
create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (ends_on > starts_on),
  unique (institution_id, name)
);

create index if not exists idx_academic_years_inst on public.academic_years (institution_id, is_current);

drop trigger if exists trg_academic_years_updated_at on public.academic_years;
create trigger trg_academic_years_updated_at
  before update on public.academic_years
  for each row execute function public.set_updated_at();

-- Academic Terms / Semesters
create table if not exists public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  name text not null,
  term_number smallint not null check (term_number between 1 and 4),
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (ends_on > starts_on),
  unique (academic_year_id, term_number)
);

create index if not exists idx_academic_terms_inst on public.academic_terms (institution_id, academic_year_id, is_current);

drop trigger if exists trg_academic_terms_updated_at on public.academic_terms;
create trigger trg_academic_terms_updated_at
  before update on public.academic_terms
  for each row execute function public.set_updated_at();

-- Student Sections / Cohorts
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  name text not null,
  year_of_study smallint not null check (year_of_study between 1 and 7),
  program_type text not null default 'Regular',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (department_id, academic_year_id, year_of_study, name)
);

create index if not exists idx_sections_inst_dept on public.sections (institution_id, department_id);

drop trigger if exists trg_sections_updated_at on public.sections;
create trigger trg_sections_updated_at
  before update on public.sections
  for each row execute function public.set_updated_at();

-- Course Catalog (Reusable curriculum definitions)
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  code text not null,
  title text not null,
  credit_hours numeric(3,1) not null default 3.0 check (credit_hours > 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (institution_id, code)
);

create index if not exists idx_courses_inst_dept on public.courses (institution_id, department_id);

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

-- Course Offerings (Concrete class teaching a catalog course in a term + section)
create table if not exists public.course_offerings (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  academic_term_id uuid not null references public.academic_terms(id) on delete restrict,
  section_id uuid not null references public.sections(id) on delete restrict,
  min_attendance_pct numeric(5,2) check (min_attendance_pct between 1 and 100),
  status text not null default 'active' check (status in ('planned', 'active', 'completed', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (course_id, academic_term_id, section_id)
);

create index if not exists idx_offerings_inst_term on public.course_offerings (institution_id, academic_term_id, status);
create index if not exists idx_offerings_dept on public.course_offerings (department_id);

drop trigger if exists trg_course_offerings_updated_at on public.course_offerings;
create trigger trg_course_offerings_updated_at
  before update on public.course_offerings
  for each row execute function public.set_updated_at();

-- Weekly Class Schedules (Powers "Upcoming Classes")
create table if not exists public.class_schedules (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  course_offering_id uuid not null references public.course_offerings(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  starts_at_time time not null,
  ends_at_time time not null,
  room_label text not null,
  created_at timestamptz not null default timezone('utc', now()),
  check (ends_at_time > starts_at_time)
);

create index if not exists idx_schedules_offering on public.class_schedules (course_offering_id, day_of_week);

-- Lecturer Assignments
create table if not exists public.course_lecturers (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  course_offering_id uuid not null references public.course_offerings(id) on delete cascade,
  lecturer_user_id uuid not null references public.profiles(id) on delete cascade,
  is_primary boolean not null default true,
  assigned_at timestamptz not null default timezone('utc', now()),
  unique (course_offering_id, lecturer_user_id)
);

create index if not exists idx_course_lecturers_user on public.course_lecturers (lecturer_user_id, institution_id);

-- Student Course Enrollments
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  course_offering_id uuid not null references public.course_offerings(id) on delete cascade,
  student_user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'enrolled' check (status in ('enrolled', 'dropped', 'completed')),
  enrolled_at timestamptz not null default timezone('utc', now()),
  unique (course_offering_id, student_user_id)
);

create index if not exists idx_enrollments_student on public.enrollments (student_user_id, status);
create index if not exists idx_enrollments_offering on public.enrollments (course_offering_id, status);

-- ============================================================================
-- Organizations, Clubs & Events (Independent of academic enrollments)
-- ============================================================================

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete set null,
  name text not null,
  slug text not null unique,
  kind text not null default 'club' check (kind in ('club', 'community', 'society', 'external')),
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_organizations_inst on public.organizations (institution_id);

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('organizer', 'member')),
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  joined_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, user_id)
);

create index if not exists idx_org_memberships_user on public.organization_memberships (user_id, status);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  venue text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  eligibility_mode text not null default 'open_authenticated' check (
    eligibility_mode in (
      'open_authenticated',
      'institution_members',
      'organization_members',
      'registered_only'
    )
  ),
  status text not null default 'published' check (status in ('draft', 'published', 'cancelled', 'completed')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (ends_at > starts_at)
);

create index if not exists idx_events_org on public.events (organization_id, starts_at);
create index if not exists idx_events_inst on public.events (institution_id, starts_at);

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'registered' check (status in ('registered', 'cancelled')),
  registered_at timestamptz not null default timezone('utc', now()),
  unique (event_id, user_id)
);

create index if not exists idx_event_regs_user on public.event_registrations (user_id, status);
-- ============================================================================
-- Migration 0003: Attendance Sessions, Snapshots, Records, Corrections & Audit
-- ============================================================================

do $$ begin
  create type public.attendance_status as enum (
    'present',
    'absent',
    'excused',
    'pending_correction'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.attendance_method as enum (
    'qr',
    'manual',
    'system_close'
  );
exception when duplicate_object then null; end $$;

-- Attendance Sessions (Academic class session OR Event session)
create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete cascade,
  course_offering_id uuid references public.course_offerings(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  opened_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  starts_at timestamptz not null default timezone('utc', now()),
  closes_at timestamptz not null,
  closed_at timestamptz,
  qr_rotation_seconds smallint not null default 12 check (qr_rotation_seconds between 5 and 60),
  require_pin boolean not null default false,
  require_geofence boolean not null default false,
  geofence_lat double precision,
  geofence_lng double precision,
  geofence_radius_meters integer check (geofence_radius_meters is null or geofence_radius_meters between 20 and 2000),
  snapshot_taken_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (
    (course_offering_id is not null and event_id is null) or
    (course_offering_id is null and event_id is not null)
  ),
  check (closes_at > starts_at)
);

-- Isolated session secrets (never readable by students via PostgREST)
create table if not exists public.attendance_session_secrets (
  session_id uuid primary key references public.attendance_sessions(id) on delete cascade,
  current_token_hash text,
  previous_token_hash text,
  token_rotated_at timestamptz,
  room_pin_code text,
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_sessions_offering on public.attendance_sessions (course_offering_id, starts_at desc);
create index if not exists idx_sessions_event on public.attendance_sessions (event_id, starts_at desc);
create index if not exists idx_sessions_status on public.attendance_sessions (status, closes_at);

drop trigger if exists trg_attendance_sessions_updated_at on public.attendance_sessions;
create trigger trg_attendance_sessions_updated_at
  before update on public.attendance_sessions
  for each row execute function public.set_updated_at();

-- Session Participant Snapshot (Preserves exact eligible roster at session open)
create table if not exists public.attendance_session_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  eligibility_source text not null check (
    eligibility_source in ('course_enrollment', 'event_registration', 'organization_membership', 'walk_in')
  ),
  snapshot_created_at timestamptz not null default timezone('utc', now()),
  unique (session_id, user_id)
);

create index if not exists idx_session_participants_user on public.attendance_session_participants (user_id, session_id);

-- Attendance Records (One record per participant per session; unchecked finalized as absent)
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status public.attendance_status not null,
  method public.attendance_method not null,
  recorded_by uuid references public.profiles(id) on delete set null,
  recorded_at timestamptz not null default timezone('utc', now()),
  manual_reason text,
  -- Transparent, non-invasive anomaly flags (no mandatory fingerprinting or mandatory GPS)
  anomaly_flags jsonb not null default '[]'::jsonb,
  anomaly_resolution text check (anomaly_resolution in ('cleared', 'confirmed_issue')),
  anomaly_reviewed_by uuid references public.profiles(id) on delete set null,
  anomaly_reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (session_id, user_id)
);

create index if not exists idx_records_user on public.attendance_records (user_id, recorded_at desc);
create index if not exists idx_records_session_status on public.attendance_records (session_id, status);
create index if not exists idx_records_inst on public.attendance_records (institution_id, status);
create index if not exists idx_records_anomalies on public.attendance_records (institution_id)
  where jsonb_array_length(anomaly_flags) > 0;

drop trigger if exists trg_attendance_records_updated_at on public.attendance_records;
create trigger trg_attendance_records_updated_at
  before update on public.attendance_records
  for each row execute function public.set_updated_at();

-- Student Correction Requests
create table if not exists public.correction_requests (
  id uuid primary key default gen_random_uuid(),
  attendance_record_id uuid not null references public.attendance_records(id) on delete cascade,
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete cascade,
  student_user_id uuid not null references public.profiles(id) on delete cascade,
  previous_status public.attendance_status not null,
  requested_status public.attendance_status not null check (requested_status in ('present', 'excused')),
  reason text not null check (char_length(trim(reason)) >= 5),
  evidence_note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_corrections_student on public.correction_requests (student_user_id, status);
create index if not exists idx_corrections_session on public.correction_requests (session_id, status);

drop trigger if exists trg_correction_requests_updated_at on public.correction_requests;
create trigger trg_correction_requests_updated_at
  before update on public.correction_requests
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Append-Only Attendance Audit Logs
-- Limit disclosure: Application roles and triggers block UPDATE/DELETE/TRUNCATE.
-- Privileged PostgreSQL superusers/owners retain infrastructure-level DDL access.
-- ============================================================================
create table if not exists public.attendance_audit_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references public.institutions(id) on delete set null,
  session_id uuid references public.attendance_sessions(id) on delete set null,
  attendance_record_id uuid references public.attendance_records(id) on delete set null,
  actor_user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  previous_status public.attendance_status,
  new_status public.attendance_status,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_session on public.attendance_audit_logs (session_id, created_at desc);
create index if not exists idx_audit_record on public.attendance_audit_logs (attendance_record_id, created_at desc);
create index if not exists idx_audit_inst on public.attendance_audit_logs (institution_id, created_at desc);

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'attendance_audit_logs is append-only; UPDATE and DELETE operations are prohibited.';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.attendance_audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.attendance_audit_logs
  for each row execute function public.prevent_audit_log_mutation();

revoke update, delete, truncate on public.attendance_audit_logs from public;

-- Also strip Data API roles (they only exist once the Neon Data API is enabled).
do $$
declare
  r text;
begin
  foreach r in array array['authenticated', 'anonymous'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke update, delete, truncate on public.attendance_audit_logs from %I', r);
    end if;
  end loop;
end $$;

-- Notifications
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete cascade,
  category text not null check (
    category in (
      'attendance_recorded',
      'session_opened',
      'threshold_warning',
      'correction_reviewed',
      'event_update',
      'verification_status'
    )
  ),
  title text not null,
  body text not null,
  action_url text,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_user_unread on public.user_notifications (user_id, created_at desc)
  where read_at is null;

-- Live session updates: the app polls for new check-ins instead of using a
-- Realtime publication, so no publication changes are required here.
-- ============================================================================
-- Migration 0004: Row Level Security (RLS) & Non-Recursive Authorization Helpers
-- ============================================================================

-- Security-definer authorization helpers prevent recursive RLS evaluation.
create or replace function public.is_super_admin(p_user_id uuid default public.app_uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user_id and is_super_admin = true
  );
$$;

create or replace function public.has_institution_role(
  p_institution_id uuid,
  p_roles public.institution_role[],
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.institution_memberships
    where institution_id = p_institution_id
      and user_id = p_user_id
      and status = 'active'
      and role = any(p_roles)
  );
$$;

create or replace function public.is_institution_member(
  p_institution_id uuid,
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.institution_memberships
    where institution_id = p_institution_id
      and user_id = p_user_id
      and status = 'active'
  );
$$;

create or replace function public.is_department_admin(
  p_department_id uuid,
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.department_assignments da
    where da.department_id = p_department_id
      and da.user_id = p_user_id
      and da.role = 'department_admin'
  );
$$;

create or replace function public.is_offering_lecturer(
  p_offering_id uuid,
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.course_lecturers cl
    where cl.course_offering_id = p_offering_id
      and cl.lecturer_user_id = p_user_id
  );
$$;

create or replace function public.is_offering_student(
  p_offering_id uuid,
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.enrollments e
    where e.course_offering_id = p_offering_id
      and e.student_user_id = p_user_id
      and e.status = 'enrolled'
  );
$$;

create or replace function public.is_organization_organizer(
  p_org_id uuid,
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_memberships om
    where om.organization_id = p_org_id
      and om.user_id = p_user_id
      and om.status = 'active'
      and om.role = 'organizer'
  );
$$;

create or replace function public.can_manage_session(
  p_session_id uuid,
  p_user_id uuid default public.app_uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.attendance_sessions s
    left join public.course_offerings co on co.id = s.course_offering_id
    left join public.events ev on ev.id = s.event_id
    where s.id = p_session_id
      and (
        public.is_super_admin(p_user_id)
        or s.opened_by = p_user_id
        or (s.institution_id is not null and public.has_institution_role(s.institution_id, array['institution_admin']::public.institution_role[], p_user_id))
        or (co.id is not null and (public.is_department_admin(co.department_id, p_user_id) or public.is_offering_lecturer(co.id, p_user_id)))
        or (ev.id is not null and (ev.created_by = p_user_id or (ev.organization_id is not null and public.is_organization_organizer(ev.organization_id, p_user_id))))
      )
  );
$$;

-- Enable RLS across all application tables
alter table public.profiles enable row level security;
alter table public.institutions enable row level security;
alter table public.departments enable row level security;
alter table public.institution_memberships enable row level security;
alter table public.department_assignments enable row level security;
alter table public.institutional_roster_entries enable row level security;
alter table public.academic_years enable row level security;
alter table public.academic_terms enable row level security;
alter table public.sections enable row level security;
alter table public.courses enable row level security;
alter table public.course_offerings enable row level security;
alter table public.class_schedules enable row level security;
alter table public.course_lecturers enable row level security;
alter table public.enrollments enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_session_secrets enable row level security;
alter table public.attendance_session_participants enable row level security;
alter table public.attendance_records enable row level security;
alter table public.correction_requests enable row level security;
alter table public.attendance_audit_logs enable row level security;
alter table public.user_notifications enable row level security;

-- Profiles policies
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = public.app_uid()
    or public.is_super_admin()
    or exists (
      select 1 from public.institution_memberships m1
      join public.institution_memberships m2 on m1.institution_id = m2.institution_id
      where m1.user_id = public.app_uid() and m1.status = 'active'
        and m2.user_id = profiles.id
    )
  );

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = public.app_uid())
  with check (id = public.app_uid() and is_super_admin = public.is_super_admin(public.app_uid()));

-- Institutions policies (Authenticated users can list active institutions for onboarding)
drop policy if exists institutions_select on public.institutions;
create policy institutions_select on public.institutions
  for select to authenticated
  using (status = 'active' or public.is_super_admin() or public.is_institution_member(id));

drop policy if exists institutions_super_admin_write on public.institutions;
create policy institutions_super_admin_write on public.institutions
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists institutions_admin_update on public.institutions;
create policy institutions_admin_update on public.institutions
  for update to authenticated
  using (public.has_institution_role(id, array['institution_admin']::public.institution_role[]))
  with check (public.has_institution_role(id, array['institution_admin']::public.institution_role[]));

-- Departments policies
drop policy if exists departments_select on public.departments;
create policy departments_select on public.departments
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists departments_write on public.departments;
create policy departments_write on public.departments
  for all to authenticated
  using (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]))
  with check (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]));

-- Institution memberships policies
drop policy if exists inst_memberships_select on public.institution_memberships;
create policy inst_memberships_select on public.institution_memberships
  for select to authenticated
  using (
    user_id = public.app_uid()
    or public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin', 'department_admin']::public.institution_role[])
  );

drop policy if exists inst_memberships_insert_pending on public.institution_memberships;
create policy inst_memberships_insert_pending on public.institution_memberships
  for insert to authenticated
  with check (
    (user_id = public.app_uid() and status = 'pending_verification')
    or public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
  );

drop policy if exists inst_memberships_admin_update on public.institution_memberships;
create policy inst_memberships_admin_update on public.institution_memberships
  for update to authenticated
  using (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]))
  with check (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]));

-- Department assignments
drop policy if exists dept_assignments_select on public.department_assignments;
create policy dept_assignments_select on public.department_assignments
  for select to authenticated
  using (
    user_id = public.app_uid()
    or public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  );

drop policy if exists dept_assignments_write on public.department_assignments;
create policy dept_assignments_write on public.department_assignments
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  );

-- Institutional roster entries (Admins & Dept Admins manage; users never dump raw roster)
drop policy if exists roster_admin_access on public.institutional_roster_entries;
create policy roster_admin_access on public.institutional_roster_entries
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or (department_id is not null and public.is_department_admin(department_id))
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or (department_id is not null and public.is_department_admin(department_id))
  );

-- Academic years, terms, sections, courses
drop policy if exists academic_years_select on public.academic_years;
create policy academic_years_select on public.academic_years
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists academic_years_write on public.academic_years;
create policy academic_years_write on public.academic_years
  for all to authenticated
  using (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]))
  with check (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]));

drop policy if exists academic_terms_select on public.academic_terms;
create policy academic_terms_select on public.academic_terms
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists academic_terms_write on public.academic_terms;
create policy academic_terms_write on public.academic_terms
  for all to authenticated
  using (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]))
  with check (public.is_super_admin() or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]));

drop policy if exists sections_select on public.sections;
create policy sections_select on public.sections
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists sections_write on public.sections;
create policy sections_write on public.sections
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  );

drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists courses_write on public.courses;
create policy courses_write on public.courses
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  );

drop policy if exists offerings_select on public.course_offerings;
create policy offerings_select on public.course_offerings
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists offerings_write on public.course_offerings;
create policy offerings_write on public.course_offerings
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_department_admin(department_id)
  );

drop policy if exists schedules_select on public.class_schedules;
create policy schedules_select on public.class_schedules
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists schedules_write on public.class_schedules;
create policy schedules_write on public.class_schedules
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_offering_lecturer(course_offering_id)
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_offering_lecturer(course_offering_id)
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  );

drop policy if exists course_lecturers_select on public.course_lecturers;
create policy course_lecturers_select on public.course_lecturers
  for select to authenticated
  using (public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists course_lecturers_write on public.course_lecturers;
create policy course_lecturers_write on public.course_lecturers
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  );

drop policy if exists enrollments_select on public.enrollments;
create policy enrollments_select on public.enrollments
  for select to authenticated
  using (
    student_user_id = public.app_uid()
    or public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or public.is_offering_lecturer(course_offering_id)
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  );

drop policy if exists enrollments_write on public.enrollments;
create policy enrollments_write on public.enrollments
  for all to authenticated
  using (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  )
  with check (
    public.is_super_admin()
    or public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[])
    or exists (
      select 1 from public.course_offerings co
      where co.id = course_offering_id and public.is_department_admin(co.department_id)
    )
  );

-- Organizations & Events (Independent of course enrollments)
drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations
  for select to authenticated
  using (institution_id is null or public.is_super_admin() or public.is_institution_member(institution_id));

drop policy if exists organizations_write on public.organizations;
create policy organizations_write on public.organizations
  for all to authenticated
  using (
    public.is_super_admin()
    or created_by = public.app_uid()
    or public.is_organization_organizer(id)
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin', 'event_organizer']::public.institution_role[]))
  )
  with check (
    public.is_super_admin()
    or created_by = public.app_uid()
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin', 'event_organizer']::public.institution_role[]))
  );

drop policy if exists org_memberships_select on public.organization_memberships;
create policy org_memberships_select on public.organization_memberships
  for select to authenticated
  using (user_id = public.app_uid() or public.is_super_admin() or public.is_organization_organizer(organization_id));

drop policy if exists org_memberships_join_self on public.organization_memberships;
create policy org_memberships_join_self on public.organization_memberships
  for insert to authenticated
  with check ((user_id = public.app_uid() and role = 'member') or public.is_super_admin() or public.is_organization_organizer(organization_id));

drop policy if exists org_memberships_manage on public.organization_memberships;
create policy org_memberships_manage on public.organization_memberships
  for update to authenticated
  using (public.is_super_admin() or public.is_organization_organizer(organization_id))
  with check (public.is_super_admin() or public.is_organization_organizer(organization_id));

drop policy if exists events_select on public.events;
create policy events_select on public.events
  for select to authenticated
  using (
    status = 'published'
    or created_by = public.app_uid()
    or public.is_super_admin()
    or (organization_id is not null and public.is_organization_organizer(organization_id))
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin', 'event_organizer']::public.institution_role[]))
  );

drop policy if exists events_write on public.events;
create policy events_write on public.events
  for all to authenticated
  using (
    created_by = public.app_uid()
    or public.is_super_admin()
    or (organization_id is not null and public.is_organization_organizer(organization_id))
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin', 'event_organizer']::public.institution_role[]))
  )
  with check (
    created_by = public.app_uid()
    or public.is_super_admin()
    or (organization_id is not null and public.is_organization_organizer(organization_id))
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin', 'event_organizer']::public.institution_role[]))
  );

drop policy if exists event_regs_select on public.event_registrations;
create policy event_regs_select on public.event_registrations
  for select to authenticated
  using (
    user_id = public.app_uid()
    or public.is_super_admin()
    or exists (
      select 1 from public.events ev
      where ev.id = event_id and (ev.created_by = public.app_uid() or (ev.organization_id is not null and public.is_organization_organizer(ev.organization_id)))
    )
  );

drop policy if exists event_regs_self on public.event_registrations;
create policy event_regs_self on public.event_registrations
  for insert to authenticated
  with check (user_id = public.app_uid());

drop policy if exists event_regs_update_self on public.event_registrations;
create policy event_regs_update_self on public.event_registrations
  for update to authenticated
  using (user_id = public.app_uid())
  with check (user_id = public.app_uid());

-- Attendance Sessions & Isolated Secrets
drop policy if exists sessions_select on public.attendance_sessions;
create policy sessions_select on public.attendance_sessions
  for select to authenticated
  using (
    public.can_manage_session(id)
    or (course_offering_id is not null and public.is_offering_student(course_offering_id))
    or exists (
      select 1 from public.attendance_session_participants sp
      where sp.session_id = id and sp.user_id = public.app_uid()
    )
    or (
      event_id is not null and exists (
        select 1 from public.events ev
        where ev.id = event_id and ev.status = 'published'
      )
    )
  );

drop policy if exists sessions_manage on public.attendance_sessions;
create policy sessions_manage on public.attendance_sessions
  for all to authenticated
  using (public.can_manage_session(id))
  with check (
    public.is_super_admin()
    or opened_by = public.app_uid()
  );

drop policy if exists session_secrets_manager_only on public.attendance_session_secrets;
create policy session_secrets_manager_only on public.attendance_session_secrets
  for all to authenticated
  using (public.can_manage_session(session_id))
  with check (public.can_manage_session(session_id));

drop policy if exists session_participants_select on public.attendance_session_participants;
create policy session_participants_select on public.attendance_session_participants
  for select to authenticated
  using (user_id = public.app_uid() or public.can_manage_session(session_id));

drop policy if exists records_select on public.attendance_records;
create policy records_select on public.attendance_records
  for select to authenticated
  using (user_id = public.app_uid() or public.can_manage_session(session_id));

drop policy if exists records_manage on public.attendance_records;
create policy records_manage on public.attendance_records
  for all to authenticated
  using (public.can_manage_session(session_id))
  with check (public.can_manage_session(session_id));

-- Correction requests
drop policy if exists corrections_select on public.correction_requests;
create policy corrections_select on public.correction_requests
  for select to authenticated
  using (student_user_id = public.app_uid() or public.can_manage_session(session_id));

drop policy if exists corrections_insert_student on public.correction_requests;
create policy corrections_insert_student on public.correction_requests
  for insert to authenticated
  with check (student_user_id = public.app_uid() and status = 'pending');

drop policy if exists corrections_update_reviewer on public.correction_requests;
create policy corrections_update_reviewer on public.correction_requests
  for update to authenticated
  using (public.can_manage_session(session_id))
  with check (public.can_manage_session(session_id));

-- Audit logs (Select for managers/owners/student's own record; INSERT via SECURITY DEFINER RPCs)
drop policy if exists audit_logs_select on public.attendance_audit_logs;
create policy audit_logs_select on public.attendance_audit_logs
  for select to authenticated
  using (
    public.is_super_admin()
    or (session_id is not null and public.can_manage_session(session_id))
    or (institution_id is not null and public.has_institution_role(institution_id, array['institution_admin']::public.institution_role[]))
    or (
      attendance_record_id is not null and exists (
        select 1 from public.attendance_records ar
        where ar.id = attendance_audit_logs.attendance_record_id and ar.user_id = public.app_uid()
      )
    )
  );

-- Notifications
drop policy if exists notifications_select_self on public.user_notifications;
create policy notifications_select_self on public.user_notifications
  for select to authenticated
  using (user_id = public.app_uid());

drop policy if exists notifications_update_self on public.user_notifications;
create policy notifications_update_self on public.user_notifications
  for update to authenticated
  using (user_id = public.app_uid())
  with check (user_id = public.app_uid());
-- ============================================================================
-- Migration 0005: Transactional RPCs, Participant Snapshot & Absent Finalization
-- ============================================================================

-- 1. Claim institutional membership via pre-uploaded roster OR queue pending approval
create or replace function public.claim_institutional_onboarding(
  p_institution_id uuid,
  p_institutional_id_number text,
  p_intended_role public.institution_role,
  p_department_id uuid default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.app_uid();
  v_user_email text;
  v_roster_entry public.institutional_roster_entries%rowtype;
  v_membership_id uuid;
  v_status public.membership_status;
  v_method public.verification_method;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select lower(email) into v_user_email from public.profiles where id = v_user_id;

  -- Check pre-authorized institutional CSV roster
  select * into v_roster_entry
  from public.institutional_roster_entries
  where institution_id = p_institution_id
    and lower(email) = v_user_email
    and lower(institutional_id_number) = lower(trim(p_institutional_id_number))
    and intended_role = p_intended_role
    and claimed_by_user_id is null
  limit 1;

  if found then
    v_status := 'active';
    v_method := 'roster_match';

    update public.institutional_roster_entries
    set claimed_by_user_id = v_user_id,
        claimed_at = timezone('utc', now())
    where id = v_roster_entry.id;
  else
    v_status := 'pending_verification';
    v_method := null;
  end if;

  insert into public.institution_memberships (
    institution_id,
    user_id,
    department_id,
    institutional_id_number,
    role,
    status,
    verification_method,
    verification_note,
    verified_at
  )
  values (
    p_institution_id,
    v_user_id,
    coalesce(v_roster_entry.department_id, p_department_id),
    trim(p_institutional_id_number),
    p_intended_role,
    v_status,
    v_method,
    p_note,
    case when v_status = 'active' then timezone('utc', now()) else null end
  )
  on conflict (institution_id, user_id, role) do update
    set institutional_id_number = excluded.institutional_id_number,
        department_id = coalesce(excluded.department_id, public.institution_memberships.department_id),
        status = case
          when public.institution_memberships.status = 'active' then 'active'::public.membership_status
          else excluded.status
        end,
        verification_method = coalesce(public.institution_memberships.verification_method, excluded.verification_method),
        verification_note = coalesce(excluded.verification_note, public.institution_memberships.verification_note)
  returning id into v_membership_id;

  if v_status = 'active' and coalesce(v_roster_entry.department_id, p_department_id) is not null
     and p_intended_role in ('department_admin', 'lecturer', 'student') then
    insert into public.department_assignments (institution_id, department_id, user_id, role)
    values (
      p_institution_id,
      coalesce(v_roster_entry.department_id, p_department_id),
      v_user_id,
      p_intended_role::text
    )
    on conflict (department_id, user_id, role) do nothing;
  end if;

  return jsonb_build_object(
    'membership_id', v_membership_id,
    'status', v_status,
    'verification_method', v_method
  );
end;
$$;

-- 2. Open Attendance Session + Snapshot Eligible Roster Atomically
create or replace function public.open_attendance_session(
  p_course_offering_id uuid,
  p_event_id uuid,
  p_title text,
  p_window_minutes integer,
  p_qr_rotation_seconds integer,
  p_initial_token_hash text,
  p_require_pin boolean default false,
  p_room_pin_code text default null,
  p_require_geofence boolean default false,
  p_geofence_lat double precision default null,
  p_geofence_lng double precision default null,
  p_geofence_radius_meters integer default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := public.app_uid();
  v_inst_id uuid;
  v_org_id uuid;
  v_eligibility text;
  v_session_id uuid;
  v_dept_id uuid;
  v_ev_creator uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if (p_course_offering_id is null and p_event_id is null) or (p_course_offering_id is not null and p_event_id is not null) then
    raise exception 'Exactly one of course_offering_id or event_id must be provided';
  end if;

  if p_course_offering_id is not null then
    select institution_id, department_id into v_inst_id, v_dept_id
    from public.course_offerings where id = p_course_offering_id;

    if not found then
      raise exception 'Course offering not found';
    end if;

    if not (
      public.is_super_admin(v_actor)
      or public.has_institution_role(v_inst_id, array['institution_admin']::public.institution_role[], v_actor)
      or public.is_department_admin(v_dept_id, v_actor)
      or public.is_offering_lecturer(p_course_offering_id, v_actor)
    ) then
      raise exception 'Not authorized to open a session for this course offering';
    end if;
  else
    select institution_id, organization_id, created_by, eligibility_mode
    into v_inst_id, v_org_id, v_ev_creator, v_eligibility
    from public.events where id = p_event_id;

    if not found then
      raise exception 'Event not found';
    end if;

    if not (
      public.is_super_admin(v_actor)
      or v_ev_creator = v_actor
      or (v_org_id is not null and public.is_organization_organizer(v_org_id, v_actor))
      or (v_inst_id is not null and public.has_institution_role(v_inst_id, array['institution_admin', 'event_organizer']::public.institution_role[], v_actor))
    ) then
      raise exception 'Not authorized to open a session for this event';
    end if;
  end if;

  insert into public.attendance_sessions (
    institution_id,
    course_offering_id,
    event_id,
    opened_by,
    title,
    status,
    starts_at,
    closes_at,
    qr_rotation_seconds,
    require_pin,
    require_geofence,
    geofence_lat,
    geofence_lng,
    geofence_radius_meters,
    snapshot_taken_at
  )
  values (
    v_inst_id,
    p_course_offering_id,
    p_event_id,
    v_actor,
    trim(p_title),
    'open',
    timezone('utc', now()),
    timezone('utc', now()) + make_interval(mins => greatest(1, least(p_window_minutes, 180))),
    greatest(5, least(p_qr_rotation_seconds, 60)),
    p_require_pin,
    p_require_geofence,
    p_geofence_lat,
    p_geofence_lng,
    p_geofence_radius_meters,
    timezone('utc', now())
  )
  returning id into v_session_id;

  insert into public.attendance_session_secrets (
    session_id,
    current_token_hash,
    token_rotated_at,
    room_pin_code
  )
  values (
    v_session_id,
    p_initial_token_hash,
    timezone('utc', now()),
    case when p_require_pin then p_room_pin_code else null end
  );

  -- Snapshot eligible participants at session open
  if p_course_offering_id is not null then
    insert into public.attendance_session_participants (session_id, user_id, eligibility_source)
    select v_session_id, e.student_user_id, 'course_enrollment'
    from public.enrollments e
    where e.course_offering_id = p_course_offering_id
      and e.status = 'enrolled'
    on conflict (session_id, user_id) do nothing;
  elsif v_eligibility = 'registered_only' then
    insert into public.attendance_session_participants (session_id, user_id, eligibility_source)
    select v_session_id, r.user_id, 'event_registration'
    from public.event_registrations r
    where r.event_id = p_event_id and r.status = 'registered'
    on conflict (session_id, user_id) do nothing;
  elsif v_eligibility = 'organization_members' and v_org_id is not null then
    insert into public.attendance_session_participants (session_id, user_id, eligibility_source)
    select v_session_id, om.user_id, 'organization_membership'
    from public.organization_memberships om
    where om.organization_id = v_org_id and om.status = 'active'
    on conflict (session_id, user_id) do nothing;
  end if;

  insert into public.attendance_audit_logs (
    institution_id, session_id, actor_user_id, action, reason, metadata
  )
  values (
    v_inst_id,
    v_session_id,
    v_actor,
    'session_opened',
    'Attendance session opened and eligible participant snapshot captured',
    jsonb_build_object('window_minutes', p_window_minutes)
  );

  return v_session_id;
end;
$$;

-- 2b. Rotate Session QR Token Atomically (Authorized session managers only)
create or replace function public.rotate_session_qr_token(
  p_session_id uuid,
  p_new_token_hash text
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := public.app_uid();
  v_rotated_at timestamptz := timezone('utc', now());
  v_status text;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if not public.can_manage_session(p_session_id, v_actor) then
    raise exception 'Not authorized to rotate tokens for this session';
  end if;

  select status into v_status from public.attendance_sessions where id = p_session_id;
  if not found or v_status <> 'open' then
    raise exception 'Cannot rotate QR token for a closed session';
  end if;

  update public.attendance_session_secrets
  set previous_token_hash = current_token_hash,
      current_token_hash = p_new_token_hash,
      token_rotated_at = v_rotated_at,
      updated_at = v_rotated_at
  where session_id = p_session_id;

  return v_rotated_at;
end;
$$;

-- 3. Submit QR Attendance (Server-authoritative token check, eligibility & anomaly flags)
create or replace function public.submit_qr_attendance(
  p_session_id uuid,
  p_token_hash text,
  p_pin_code text default null,
  p_anomaly_flags jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.app_uid();
  v_session public.attendance_sessions%rowtype;
  v_secrets public.attendance_session_secrets%rowtype;
  v_grace_seconds integer;
  v_token_valid boolean := false;
  v_eligible boolean := false;
  v_event public.events%rowtype;
  v_record_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_session
  from public.attendance_sessions
  where id = p_session_id
  for share;

  if not found then
    raise exception 'Attendance session not found';
  end if;

  if v_session.status <> 'open' or timezone('utc', now()) > v_session.closes_at then
    raise exception 'Attendance session is closed or has expired';
  end if;

  select * into v_secrets
  from public.attendance_session_secrets
  where session_id = p_session_id;

  v_grace_seconds := greatest(8, v_session.qr_rotation_seconds);

  if v_secrets.current_token_hash is not null and p_token_hash = v_secrets.current_token_hash then
    v_token_valid := true;
  elsif v_secrets.previous_token_hash is not null
    and p_token_hash = v_secrets.previous_token_hash
    and v_secrets.token_rotated_at is not null
    and timezone('utc', now()) <= (v_secrets.token_rotated_at + make_interval(secs => v_grace_seconds)) then
    v_token_valid := true;
  end if;

  if not v_token_valid then
    raise exception 'QR token has expired or is invalid. Scan the active screen code.';
  end if;

  if v_session.require_pin then
    if p_pin_code is null or trim(p_pin_code) <> coalesce(v_secrets.room_pin_code, '') then
      raise exception 'Classroom PIN does not match the active session code';
    end if;
  end if;

  -- Verify participant eligibility
  if v_session.course_offering_id is not null then
    v_eligible := exists (
      select 1 from public.attendance_session_participants
      where session_id = v_session.id and user_id = v_user_id
    ) or public.is_offering_student(v_session.course_offering_id, v_user_id);

    if not v_eligible then
      raise exception 'You are not enrolled in this course offering';
    end if;
  else
    select * into v_event from public.events where id = v_session.event_id;
    if v_event.eligibility_mode = 'open_authenticated' then
      v_eligible := true;
    elsif v_event.eligibility_mode = 'institution_members' then
      v_eligible := v_event.institution_id is not null and public.is_institution_member(v_event.institution_id, v_user_id);
    elsif v_event.eligibility_mode = 'organization_members' then
      v_eligible := v_event.organization_id is not null and exists (
        select 1 from public.organization_memberships
        where organization_id = v_event.organization_id and user_id = v_user_id and status = 'active'
      );
    elsif v_event.eligibility_mode = 'registered_only' then
      v_eligible := exists (
        select 1 from public.event_registrations
        where event_id = v_event.id and user_id = v_user_id and status = 'registered'
      );
    end if;

    if not v_eligible then
      raise exception 'You are not eligible to check in to this event';
    end if;
  end if;

  -- Ensure participant appears in snapshot (covers walk-in open events)
  insert into public.attendance_session_participants (session_id, user_id, eligibility_source)
  values (v_session.id, v_user_id, case when v_session.course_offering_id is not null then 'course_enrollment' else 'walk_in' end)
  on conflict (session_id, user_id) do nothing;

  -- Duplicate / manual-override protection
  if exists (
    select 1 from public.attendance_records
    where session_id = v_session.id and user_id = v_user_id and status = 'present'
  ) then
    raise exception 'Attendance already recorded for this session';
  end if;

  if exists (
    select 1 from public.attendance_records
    where session_id = v_session.id and user_id = v_user_id and method = 'manual'
  ) then
    raise exception 'Attendance record was manually finalized by an instructor; submit a correction request if needed';
  end if;

  insert into public.attendance_records (
    session_id,
    institution_id,
    user_id,
    status,
    method,
    recorded_by,
    recorded_at,
    anomaly_flags
  )
  values (
    v_session.id,
    v_session.institution_id,
    v_user_id,
    'present',
    'qr',
    v_user_id,
    timezone('utc', now()),
    coalesce(p_anomaly_flags, '[]'::jsonb)
  )
  on conflict (session_id, user_id) do update
    set status = 'present',
        method = 'qr',
        recorded_by = v_user_id,
        recorded_at = timezone('utc', now()),
        anomaly_flags = excluded.anomaly_flags
  returning id into v_record_id;

  insert into public.attendance_audit_logs (
    institution_id, session_id, attendance_record_id, actor_user_id, action, new_status, metadata
  )
  values (
    v_session.institution_id,
    v_session.id,
    v_record_id,
    v_user_id,
    'qr_check_in',
    'present',
    jsonb_build_object('anomaly_flags', coalesce(p_anomaly_flags, '[]'::jsonb))
  );

  insert into public.user_notifications (user_id, institution_id, category, title, body, action_url)
  values (
    v_user_id,
    v_session.institution_id,
    'attendance_recorded',
    'Attendance recorded',
    'Your attendance was recorded for ' || v_session.title,
    '/student'
  );

  return jsonb_build_object(
    'record_id', v_record_id,
    'status', 'present',
    'session_title', v_session.title
  );
end;
$$;

-- 4. Close Session & Establish Absent Records for Unchecked Eligible Students
create or replace function public.close_attendance_session(
  p_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := public.app_uid();
  v_session public.attendance_sessions%rowtype;
  v_absent_count integer := 0;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if not public.can_manage_session(p_session_id, v_actor) then
    raise exception 'Not authorized to close this session';
  end if;

  select * into v_session from public.attendance_sessions where id = p_session_id for update;
  if not found then
    raise exception 'Session not found';
  end if;

  update public.attendance_sessions
  set status = 'closed',
      closed_at = coalesce(closed_at, timezone('utc', now()))
  where id = p_session_id;

  update public.attendance_session_secrets
  set current_token_hash = null,
      previous_token_hash = null,
      updated_at = timezone('utc', now())
  where session_id = p_session_id;

  with inserted as (
    insert into public.attendance_records (
      session_id, institution_id, user_id, status, method, recorded_by, recorded_at
    )
    select
      p.session_id,
      v_session.institution_id,
      p.user_id,
      'absent'::public.attendance_status,
      'system_close'::public.attendance_method,
      v_actor,
      timezone('utc', now())
    from public.attendance_session_participants p
    where p.session_id = p_session_id
      and not exists (
        select 1 from public.attendance_records r
        where r.session_id = p.session_id and r.user_id = p.user_id
      )
    returning id
  )
  select count(*) into v_absent_count from inserted;

  insert into public.attendance_audit_logs (
    institution_id, session_id, actor_user_id, action, reason, metadata
  )
  values (
    v_session.institution_id,
    p_session_id,
    v_actor,
    'session_closed',
    'Session closed and absent records established for unchecked participants',
    jsonb_build_object('absent_finalized_count', v_absent_count)
  );

  return jsonb_build_object(
    'session_id', p_session_id,
    'status', 'closed',
    'absent_finalized_count', v_absent_count
  );
end;
$$;

-- 5. Manual Attendance / Exception Override with Mandatory Reason & Audit Log
create or replace function public.mark_manual_attendance(
  p_session_id uuid,
  p_student_user_id uuid,
  p_status public.attendance_status,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := public.app_uid();
  v_session public.attendance_sessions%rowtype;
  v_prev_status public.attendance_status;
  v_record_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if not public.can_manage_session(p_session_id, v_actor) then
    raise exception 'Not authorized to update attendance for this session';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'A reason is required for manual attendance modifications';
  end if;

  select * into v_session from public.attendance_sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found';
  end if;

  select id, status into v_record_id, v_prev_status
  from public.attendance_records
  where session_id = p_session_id and user_id = p_student_user_id;

  insert into public.attendance_session_participants (session_id, user_id, eligibility_source)
  values (p_session_id, p_student_user_id, case when v_session.course_offering_id is not null then 'course_enrollment' else 'walk_in' end)
  on conflict (session_id, user_id) do nothing;

  insert into public.attendance_records (
    session_id, institution_id, user_id, status, method, recorded_by, recorded_at, manual_reason
  )
  values (
    p_session_id,
    v_session.institution_id,
    p_student_user_id,
    p_status,
    'manual',
    v_actor,
    timezone('utc', now()),
    trim(p_reason)
  )
  on conflict (session_id, user_id) do update
    set status = excluded.status,
        method = 'manual',
        recorded_by = v_actor,
        recorded_at = timezone('utc', now()),
        manual_reason = excluded.manual_reason
  returning id into v_record_id;

  insert into public.attendance_audit_logs (
    institution_id, session_id, attendance_record_id, actor_user_id, action, previous_status, new_status, reason
  )
  values (
    v_session.institution_id,
    p_session_id,
    v_record_id,
    v_actor,
    'manual_override',
    v_prev_status,
    p_status,
    trim(p_reason)
  );

  return v_record_id;
end;
$$;

-- 6. Review Student Correction Request Atomically
create or replace function public.review_correction_request(
  p_request_id uuid,
  p_decision text,
  p_review_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := public.app_uid();
  v_req public.correction_requests%rowtype;
  v_target_status public.attendance_status;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select * into v_req from public.correction_requests where id = p_request_id for update;
  if not found then
    raise exception 'Correction request not found';
  end if;

  if not public.can_manage_session(v_req.session_id, v_actor) then
    raise exception 'Not authorized to review this correction request';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Correction request has already been reviewed';
  end if;

  v_target_status := case
    when p_decision = 'approved' then v_req.requested_status
    else v_req.previous_status
  end;

  update public.correction_requests
  set status = p_decision,
      reviewed_by = v_actor,
      reviewed_at = timezone('utc', now()),
      review_note = p_review_note
  where id = p_request_id;

  update public.attendance_records
  set status = v_target_status,
      recorded_by = v_actor,
      manual_reason = coalesce(p_review_note, 'Correction ' || p_decision)
  where id = v_req.attendance_record_id;

  insert into public.attendance_audit_logs (
    institution_id,
    session_id,
    attendance_record_id,
    actor_user_id,
    action,
    previous_status,
    new_status,
    reason,
    metadata
  )
  values (
    v_req.institution_id,
    v_req.session_id,
    v_req.attendance_record_id,
    v_actor,
    'correction_' || p_decision,
    v_req.previous_status,
    v_target_status,
    coalesce(p_review_note, v_req.reason),
    jsonb_build_object('correction_request_id', p_request_id)
  );

  insert into public.user_notifications (user_id, institution_id, category, title, body, action_url)
  values (
    v_req.student_user_id,
    v_req.institution_id,
    'correction_reviewed',
    'Attendance correction ' || p_decision,
    coalesce(p_review_note, 'Your attendance correction request was ' || p_decision || '.'),
    '/student'
  );

  return jsonb_build_object(
    'request_id', p_request_id,
    'status', p_decision,
    'record_status', v_target_status
  );
end;
$$;

-- 7. Student Submits Correction Request Atomically
create or replace function public.submit_correction_request(
  p_attendance_record_id uuid,
  p_requested_status public.attendance_status,
  p_reason text,
  p_evidence_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.app_uid();
  v_record public.attendance_records%rowtype;
  v_request_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_requested_status not in ('present', 'excused') then
    raise exception 'Requested status must be present or excused';
  end if;

  select * into v_record
  from public.attendance_records
  where id = p_attendance_record_id
  for update;

  if not found then
    raise exception 'Attendance record not found';
  end if;

  if v_record.user_id <> v_user_id then
    raise exception 'You can only request corrections for your own attendance records';
  end if;

  if v_record.status = 'pending_correction' then
    raise exception 'A correction request is already pending for this record';
  end if;

  if exists (
    select 1 from public.correction_requests
    where attendance_record_id = p_attendance_record_id and status = 'pending'
  ) then
    raise exception 'A correction request is already pending for this record';
  end if;

  insert into public.correction_requests (
    attendance_record_id,
    session_id,
    institution_id,
    student_user_id,
    previous_status,
    requested_status,
    reason,
    evidence_note,
    status
  )
  values (
    v_record.id,
    v_record.session_id,
    v_record.institution_id,
    v_user_id,
    v_record.status,
    p_requested_status,
    trim(p_reason),
    p_evidence_note,
    'pending'
  )
  returning id into v_request_id;

  update public.attendance_records
  set status = 'pending_correction'
  where id = v_record.id;

  insert into public.attendance_audit_logs (
    institution_id,
    session_id,
    attendance_record_id,
    actor_user_id,
    action,
    previous_status,
    new_status,
    reason,
    metadata
  )
  values (
    v_record.institution_id,
    v_record.session_id,
    v_record.id,
    v_user_id,
    'correction_submitted',
    v_record.status,
    'pending_correction',
    trim(p_reason),
    jsonb_build_object('correction_request_id', v_request_id)
  );

  return v_request_id;
end;
$$;
-- ============================================================================
-- Migration 0006: Table / function privileges for the Neon Data API roles
-- ============================================================================
-- Supabase granted these automatically; on Neon they must be explicit.
-- RLS (migration 0004) still decides which ROWS each user can touch.
-- The `anonymous` role intentionally gets nothing: every policy is
-- "to authenticated", and there is no public data.

grant usage on schema public to authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Re-assert append-only audit logs AFTER the broad grant above.
revoke update, delete, truncate on public.attendance_audit_logs from authenticated;

-- The anonymous role must not be able to call helpers or RPCs.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anonymous') then
    revoke all on all tables in schema public from anonymous;
    revoke all on all functions in schema public from anonymous;
  end if;
end $$;

-- Functions are executable by PUBLIC by default in Postgres, so the revoke above
-- would not stop `anonymous` on its own. Lock down the sensitive RPCs and helpers.
revoke execute on all functions in schema public from public;
grant execute on all functions in schema public to authenticated;
