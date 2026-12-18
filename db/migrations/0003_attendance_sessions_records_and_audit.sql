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
