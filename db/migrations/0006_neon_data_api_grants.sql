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
