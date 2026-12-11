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
