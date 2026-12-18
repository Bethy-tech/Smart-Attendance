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
