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
