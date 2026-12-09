-- ============================================================================
-- Seed 0001: Idempotent AASTU Pilot Structural Setup (No fake attendance data)
-- Run manually on hosted Supabase SQL Editor after applying migrations 0001-0005.
-- ============================================================================

with inst as (
  insert into public.institutions (name, short_name, slug, country, city, allowed_email_domains)
  values (
    'Addis Ababa Science and Technology University',
    'AASTU',
    'aastu',
    'Ethiopia',
    'Addis Ababa',
    array['aastu.edu.et', 'aastustudent.edu.et']
  )
  on conflict (slug) do update set name = excluded.name
  returning id
),
yr as (
  insert into public.academic_years (institution_id, name, starts_on, ends_on, is_current)
  select id, '2026/2027', date '2026-09-01', date '2027-07-15', true from inst
  on conflict (institution_id, name) do update set is_current = true
  returning id, institution_id
),
term as (
  insert into public.academic_terms (institution_id, academic_year_id, name, term_number, starts_on, ends_on, is_current)
  select institution_id, id, 'Semester I', 1, date '2026-09-14', date '2027-01-31', true from yr
  on conflict (academic_year_id, term_number) do update set is_current = true
  returning id
),
dept_se as (
  insert into public.departments (institution_id, code, name, description)
  select id, 'SENG', 'Software Engineering', 'College of Electrical and Mechanical Engineering — Software Engineering' from inst
  on conflict (institution_id, code) do update set name = excluded.name
  returning id, institution_id
),
dept_cs as (
  insert into public.departments (institution_id, code, name, description)
  select id, 'CS', 'Computer Science', 'School of Computing — Computer Science' from inst
  on conflict (institution_id, code) do update set name = excluded.name
  returning id
)
insert into public.organizations (institution_id, name, slug, kind, description)
select id, 'GDG on Campus AASTU', 'gdg-aastu', 'community', 'Google Developer Group AASTU student technology chapter' from inst
on conflict (slug) do nothing;

insert into public.organizations (institution_id, name, slug, kind, description)
select id, 'AWS Cloud Club AASTU', 'aws-cloud-club-aastu', 'club', 'AWS student cloud engineering club at AASTU'
from public.institutions where slug = 'aastu'
on conflict (slug) do nothing;
