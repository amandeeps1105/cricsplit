-- =============================================================================
-- Players allowed per team, set in Admin; team requests follow it (owner, GO 20 Dec 2026; docs/NEXT-BUILDS.md W30).
--
--  * The usual limit (30) was fixed in default_team_max(). It's now a number the admin changes under App switches. Every
--    team without a limit of its own follows it at once; nobody is removed if it's lowered.
--  * A request to start a team can't ask for more players than that.
--  * 3 requests in 7 days (it was 30 days).
-- Needs 20261220180000_team_start_requests.sql first. Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create table public.app_numbers (
  key        text primary key check (key in ('team_max_players')),
  value      int not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  check (key <> 'team_max_players' or value between 2 and 500)
);
insert into public.app_numbers (key, value) values ('team_max_players', 30);
alter table public.app_numbers enable row level security;   -- no policies: only through the functions below
revoke all on public.app_numbers from anon, authenticated;

-- The one place the usual limit is read (30 if the row is ever missing).
create or replace function public.default_team_max() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.app_numbers where key = 'team_max_players'), 30)
$$;

create function public.admin_set_default_team_max(p_max int) returns void
language plpgsql security definer set search_path = public as $$
declare v_was int := public.default_team_max();
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_max is null or p_max not between 2 and 500 then raise exception 'Enter a number from 2 to 500'; end if;
  if p_max = v_was then return; end if;
  insert into public.app_numbers (key, value, updated_by) values ('team_max_players', p_max, public.me())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  perform public.admin_log(null, 'admin_set_default_team_max', 'app_numbers', null, jsonb_build_object('max', p_max, 'was', v_was));
end;
$$;
revoke execute on function public.admin_set_default_team_max(int) from public, anon;
grant execute on function public.admin_set_default_team_max(int) to authenticated;

-- The limit can now go up to 500, so the stored number may too.
alter table public.team_start_requests drop constraint team_start_requests_players_check;
alter table public.team_start_requests add constraint team_start_requests_players_check check (players between 2 and 500);

-- As before, with 7 days instead of 30.
create or replace function public.team_start_problem(p_player uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare p public.profiles; v_third timestamptz;
begin
  select * into p from public.profiles where id = p_player and deleted_at is null;
  if not found or p.phone is null or p.history_consent_at is null then
    return 'Finish setting up your account first, then ask to start a team';
  end if;
  if p.suspended_until > now() then return public.hold_message(p.suspended_until); end if;
  if p.banned_at is not null or p.on_hold_until > now() then
    return 'Your account is on hold, so you can''t ask to start a team right now';
  end if;
  if not p.can_create_teams then return 'You can''t start new teams. Ask the admin if you need one'; end if;
  if public.app_open('one_team_only') and public.runs_open_team(p_player, null) then
    return 'You already run a team. For now, one person can be captain or treasurer of only one open team';
  end if;
  select asked_at into v_third from public.team_start_requests
   where player_id = p_player and asked_at > now() - interval '7 days' order by asked_at desc offset 2 limit 1;
  if v_third is not null then
    return 'You''ve sent 3 requests in 7 days, the most allowed. You can send another from '
      || to_char((v_third + interval '7 days') at time zone 'Asia/Kolkata', 'FMDD Mon');
  end if;
  return null;
end;
$$;

-- As before, with the number of players checked against the limit set in Admin.
create or replace function public.ask_to_start_team(p_team_name text, p_city text, p_players int, p_heard text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_open text; v_problem text; v_name text; v_city text; v_who text; v_max int := public.default_team_max(); a record;
begin
  -- One at a time per person, so a double tap sends one.
  perform pg_advisory_xact_lock(hashtextextended('team_start:' || v_me::text, 0));
  select status into v_open from public.team_start_requests
   where player_id = v_me and (status in ('pending', 'waitlisted') or (status = 'approved' and used_at is null));
  if found then return v_open; end if;
  if public.app_open('teams_open') or public.is_admin_account() then
    raise exception 'You don''t need to ask: you can start your team now. Refresh the page';
  end if;
  v_problem := public.team_start_problem(v_me);
  if v_problem is not null then perform public.deny(v_problem); end if;

  v_name := public.clean_team_name(p_team_name);
  v_city := public.clean_free_text(p_city, 40);
  if v_city is null or length(v_city) < 2 or v_city !~ '[A-Za-z]' then raise exception 'Enter your city'; end if;
  if public.has_link(v_city) then perform public.deny('Web links aren''t allowed here'); end if;
  if p_players is null or p_players < 2 then raise exception 'Enter roughly how many players you have (at least 2)'; end if;
  if p_players > v_max then
    raise exception 'A team can have up to % players for now. Need more? Email hello@cricsplit.com', v_max;
  end if;
  if p_heard is null or p_heard not in ('friend', 'captain', 'whatsapp', 'search', 'social', 'other') then
    raise exception 'Choose how you heard about CricSplit';
  end if;
  insert into public.team_start_requests (player_id, team_name, city, players, heard)
  values (v_me, v_name, v_city, p_players, p_heard);

  select coalesce(public.notif_text(full_name, 50), 'A player') into v_who from public.profiles where id = v_me;
  for a in select id from public.profiles where is_admin and deleted_at is null loop
    perform public.notify(a.id, 'team_request', v_who || ' wants to start ' || v_name,
      v_city || ', about ' || p_players || ' players.', '/admin/team-requests');
  end loop;
  return 'pending';
end;
$$;
