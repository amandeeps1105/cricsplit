-- CricSplit LIVE clean-out, step 2 of 2: DELETES ALL TEST DATA. Can't be undone
-- (except from the nightly backup). Run only after step 1 looked right.
--
-- Keeps: your account only (the one admin), with your name, number and UPI ID.
-- Deletes: every team, match, cost, payment and hand-over; every other player and
-- their login; the activity log. Your Form starts fresh; the app switches stay as they are.
-- Everything happens together: if anything fails, nothing is deleted.

begin;

do $$
declare
  v_admin uuid;
  v_admin_auth uuid;
begin
  if (select count(*) from public.profiles where is_admin) <> 1 then
    raise exception 'Stopped: expected exactly 1 admin account. Nothing was deleted.';
  end if;
  select id, auth_user_id into v_admin, v_admin_auth from public.profiles where is_admin;
  if v_admin_auth is null then
    raise exception 'Stopped: the admin account has no login. Nothing was deleted.';
  end if;

  -- Money and matches first, then teams, then people.
  delete from public.payments;
  delete from public.money_transfers;
  delete from public.expenses;            -- their shares go with them
  delete from public.match_participants;
  delete from public.matches;
  delete from public.team_members;
  delete from public.teams;
  delete from public.audit_log;

  delete from public.profiles where id <> v_admin;
  delete from auth.users where id <> v_admin_auth;

  -- Your own account: fresh Form, no leftover photo link (re-upload your photo after).
  update public.profiles
     set pay_grade = null, dues_count = 0, avatar_url = null, deletion_requested_at = null
   where id = v_admin;
end $$;

-- What's left (should be: 1 profile, 1 login, everything else 0).
select 'profiles' as what, count(*) from public.profiles
union all select 'logins', count(*) from auth.users
union all select 'teams', count(*) from public.teams
union all select 'matches', count(*) from public.matches
union all select 'payments', count(*) from public.payments
union all select 'activity log', count(*) from public.audit_log;

commit;
