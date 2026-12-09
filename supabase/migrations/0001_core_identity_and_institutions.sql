-- ============================================================================
-- Migration 0001: Core Identity, Multi-Tenant Institutions, Roles & Onboarding
-- ============================================================================

create extension if not exists "pgcrypto";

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

-- Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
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

-- Auto-create profile row when auth.users record is created
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'User'), '@', 1))
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
