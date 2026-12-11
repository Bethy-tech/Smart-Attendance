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
