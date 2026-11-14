-- =============================================================================
-- Admin panel, phase 2 (agreed 14 Nov 2026)
--
--  1. The admin can add or remove players in any team. Removing keeps what
--     they owe, exactly as when the captain removes someone. Both show in the
--     team's Activity.
--  2. Per player: "can't start teams". The database refuses a new team from
--     that player, whatever the app switches say.
--  3. Sign-ups switch. While off, a new number can't create an account. Players
--     who are already on CricSplit (including players a captain added who log
--     in for the first time, and returning players whose number is remembered)
--     still can. Checked when the login is created, before any code is sent.
--  4. Admin powers need a fresh check: the admin's extra access only works for
--     30 minutes after entering a WhatsApp code (or signing in with Google).
--     As a normal captain and player, nothing changes.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 4. Fresh check for admin powers
-- ---------------------------------------------------------------------------

-- The account is the admin's (whether or not he has confirmed recently).
create function public.is_admin_account() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where auth_user_id = auth.uid()), false)
$$;
revoke execute on function public.is_admin_account() from public, anon;
grant execute on function public.is_admin_account() to authenticated;

-- Admin powers: the admin account AND a code entered in the last 30 minutes.
-- Every admin-only function and every "the admin can also see this" rule
-- already goes through is_admin(), so they all get the check.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_account()
     and exists (select 1 from auth.users where id = auth.uid() and last_sign_in_at > now() - interval '30 minutes')
$$;

-- What the /admin page needs: is it the admin, until when the check lasts, and
-- which number to send the code to (only ever the admin's own).
create function public.admin_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin_account() then jsonb_build_object('admin', false)
  else jsonb_build_object(
    'admin', true,
    'fresh_until', (select u.last_sign_in_at + interval '30 minutes' from auth.users u
                    where u.id = auth.uid() and u.last_sign_in_at > now() - interval '30 minutes'),
    'login_phone', (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()))
  end
$$;
revoke execute on function public.admin_check() from public, anon;
grant execute on function public.admin_check() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Per player: can't start teams
-- ---------------------------------------------------------------------------

alter table public.profiles add column can_create_teams boolean not null default true;

create function public.admin_set_can_create_teams(p_player uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  update public.profiles set can_create_teams = coalesce(p_on, true) where id = p_player and deleted_at is null;
  if not found then raise exception 'Player not found'; end if;
  perform public.admin_log(null, 'admin_set_team_block', 'profiles', p_player, jsonb_build_object('on', coalesce(p_on, true)));
end;
$$;
revoke execute on function public.admin_set_can_create_teams(uuid, boolean) from public, anon;
grant execute on function public.admin_set_can_create_teams(uuid, boolean) to authenticated;

-- The players the admin has stopped from starting teams (for the admin's list).
create function public.admin_blocked_from_teams() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query select id from public.profiles where not can_create_teams and deleted_at is null;
end;
$$;
revoke execute on function public.admin_blocked_from_teams() from public, anon;
grant execute on function public.admin_blocked_from_teams() to authenticated;

-- For the "New team" screen: may I start a team (ignoring the app-wide switch)?
create function public.can_i_create_teams() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select can_create_teams from public.profiles where id = public.me()), true)
$$;
revoke execute on function public.can_i_create_teams() from public, anon;
grant execute on function public.can_i_create_teams() to authenticated;

-- The guard on new teams and matches. The admin's own account may always
-- create (as a captain he doesn't need the fresh check for that).
create or replace function public.guard_creation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin_account() then return new; end if;
  if tg_table_name = 'teams' and not public.app_open('teams_open') then
    perform public.deny('Starting new teams is paused while CricSplit is being tested. It opens soon');
  end if;
  if tg_table_name = 'teams' and not public.can_i_create_teams() then
    perform public.deny('You can''t start new teams. Ask the admin if you need one');
  end if;
  if tg_table_name = 'matches' and not public.app_open('matches_open') then
    perform public.deny('Adding new matches is paused while CricSplit is being tested. It opens soon');
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sign-ups switch
-- ---------------------------------------------------------------------------

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open'));
insert into public.app_settings (key, on_value) values ('signups_open', true) on conflict (key) do nothing;

-- The login screen asks this (no number involved, so it reveals nothing about
-- who is on CricSplit) to explain a refused sign-up.
create function public.signups_open() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_open('signups_open')
$$;
revoke execute on function public.signups_open() from public;
grant execute on function public.signups_open() to anon, authenticated;

-- Runs before Supabase Auth saves a new login. Supabase creates the login when
-- the code is requested, so a refused number never gets a code.
create function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
begin
  if public.app_open('signups_open') then return new; end if;
  if v_phone is not null and (
       exists (select 1 from public.profiles where phone = v_phone and deleted_at is null)
    or exists (select 1 from public.former_numbers
               where fingerprint = public.phone_fingerprint(v_phone) and expires_at > now())) then
    return new;
  end if;
  raise exception 'New sign-ups are paused' using errcode = '42501';
end;
$$;
revoke execute on function public.guard_signup() from public, anon, authenticated;

create trigger guard_signup before insert on auth.users
  for each row execute function public.guard_signup();

-- The switch itself: same as the other app switches (admin_set_switch).

-- ---------------------------------------------------------------------------
-- 1. Admin adds or removes players in any team
-- ---------------------------------------------------------------------------

create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me      uuid := public.require_me();
  v_phone   text := public.normalize_phone(p_phone);
  v_captain boolean := public.is_captain(p_team);
  v_player  uuid;
  v_was     public.member_status;
begin
  if not (v_captain or public.is_admin()) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  select status into v_was from public.team_members where team_id = p_team and player_id = v_player;
  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';

  if not v_captain and v_was is distinct from 'active' then
    perform public.admin_log(p_team, 'admin_add_player', 'team_members', v_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = v_player)));
  end if;
  return v_player;
end;
$$;

create or replace function public.remove_player(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_captain boolean := public.is_captain(p_team);
begin
  if not (v_captain or public.is_admin()) then perform public.deny('Only the captain can remove players'); end if;
  if exists (select 1 from public.teams where id = p_team and captain_id = p_player) then
    perform public.deny('Hand over captaincy before leaving the team');
  end if;
  update public.teams set treasurer_id = null where id = p_team and treasurer_id = p_player;
  -- What they owe stays on the team's books: removing only ends the membership.
  update public.team_members set status = 'removed', left_at = now()
   where team_id = p_team and player_id = p_player and status = 'active';
  if not found then raise exception 'Player is not an active member of this team'; end if;
  if not v_captain then
    perform public.admin_log(p_team, 'admin_remove_player', 'team_members', p_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = p_player)));
  end if;
end;
$$;

-- The WhatsApp invite also goes out when the admin adds someone. It names the
-- team's captain either way.
create or replace function public.invite_message_data(p_team uuid, p_player uuid)
returns table (phone text, first_name text, captain_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can invite players'); end if;
  return query
    select p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select c.full_name from public.profiles c where c.id = t.captain_id)), ' ', 1), t.name
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team and tm.status = 'active'
    join public.teams t on t.id = p_team
    where p.id = p_player and p.auth_user_id is null and p.phone is not null and p.deleted_at is null
      and not exists (select 1 from public.message_log l where l.template = 'team_invite'
                      and l.player_id = p_player and l.team_id = p_team and l.status = 'sent');
end;
$$;
