-- =============================================================================
-- 20 Dec 2026 (owner, W29): the launch rules.
-- 1. One team per person: captain or treasurer of only one open team (switch one_team_only, ON).
--    Playing in other teams is unlimited. Closing a team frees the slot. Exempt: the admin's own account,
--    and the admin's Make captain and Merge. Nobody loses a role he already has.
-- 2. 30 current players per team unless the admin set another limit (was 50).
-- 3. Switch give_up_open, OFF: captains can only Forgive. Old Give ups stay and can still be settled.
-- =============================================================================

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open', 'reverse_open',
                 'availability_open', 'one_team_only', 'give_up_open'));
insert into public.app_settings (key, on_value) values ('one_team_only', true), ('give_up_open', false)
  on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 1. One team per person
-- -----------------------------------------------------------------------------

-- Is he captain or treasurer of an open team (other than p_except)? Internal.
create function public.runs_open_team(p_player uuid, p_except uuid) returns boolean
language sql volatile security definer set search_path = public as $$
  select exists (select 1 from public.teams
                  where closed_at is null and p_player in (captain_id, treasurer_id) and id is distinct from p_except)
$$;
revoke execute on function public.runs_open_team(uuid, uuid) from public, anon, authenticated;

-- For the "New team" buttons: would the one-team rule stop me?
create function public.one_team_stops_me() returns boolean
language sql volatile security definer set search_path = public as $$
  select public.app_open('one_team_only') and not public.is_admin_account()
     and public.me() is not null and public.runs_open_team(public.me(), null)
$$;
revoke execute on function public.one_team_stops_me() from public, anon;
grant execute on function public.one_team_stops_me() to authenticated;

-- The rule itself: whenever someone gets a role in an open team, or a closed team opens again.
-- Moving between captain and treasurer of the same team is always fine (a ban hands over that way).
create function public.guard_one_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if new.closed_at is not null or not public.app_open('one_team_only')
     or coalesce(current_setting('cricsplit.admin_roles', true), '') = '1' then
    return new;
  end if;
  for p in
    select distinct pr.id, split_part(pr.full_name, ' ', 1) as first_name
      from public.profiles pr
     where pr.id in (new.captain_id, new.treasurer_id) and not pr.is_admin
     order by pr.id
  loop
    if tg_op = 'UPDATE' and old.closed_at is null and (p.id = old.captain_id or p.id is not distinct from old.treasurer_id) then
      continue;
    end if;
    -- One at a time per person, so two requests at the same moment can't both pass.
    perform pg_advisory_xact_lock(hashtextextended('one_team:' || p.id::text, 0));
    if public.runs_open_team(p.id, new.id) then
      if p.id = public.me() then
        raise exception 'You already run another team. For now, one person can be captain or treasurer of only one open team';
      elsif tg_op = 'UPDATE' and old.closed_at is not null then
        raise exception '% already runs another team. Remove him as treasurer first, then reopen this team', p.first_name;
      end if;
      raise exception '% already runs another team. For now, one person can be captain or treasurer of only one open team', p.first_name;
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.guard_one_team() from public, anon, authenticated;
create trigger guard_one_team before insert or update of captain_id, treasurer_id, closed_at on public.teams
  for each row execute function public.guard_one_team();

-- As before, plus: the admin may go past the rule.
create or replace function public.admin_set_captain(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_old uuid;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active') then
    raise exception 'The new captain must be an active member of the team';
  end if;
  select captain_id into v_old from public.teams where id = p_team;
  perform set_config('cricsplit.admin_roles', '1', true);
  update public.teams
     set captain_id = p_player,
         treasurer_id = case when treasurer_id = p_player then null else treasurer_id end
   where id = p_team;
  perform set_config('cricsplit.admin_roles', '', true);
  perform public.admin_log(p_team, 'admin_set_captain', 'team', p_team, jsonb_build_object('from', v_old, 'to', p_player));
end;
$$;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  perform set_config('cricsplit.admin_roles', '1', true);
  perform public.merge_profiles(p_keep, p_remove, 'admin_merge_players');
  perform set_config('cricsplit.admin_roles', '', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. 30 players per team
-- -----------------------------------------------------------------------------

-- The one place the usual limit is written.
create function public.default_team_max() returns int
language sql immutable set search_path = public as $$ select 30 $$;
revoke execute on function public.default_team_max() from public, anon;
grant execute on function public.default_team_max() to authenticated;

-- The next three are as before, with the limit read from default_team_max().
create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me      uuid := public.require_me();
  v_phone   text := public.normalize_phone(p_phone);
  v_captain boolean := public.is_captain(p_team);
  v_admin   boolean := public.is_admin();
  v_player  uuid;
  v_was     public.member_status;
  v_max     int;
  v_until   timestamptz;
  v_hour    public.rate_limits;
  v_day     public.rate_limits;
begin
  if not (v_captain or v_admin) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is not null then
    select status into v_was from public.team_members where team_id = p_team and player_id = v_player;
  end if;

  -- Limits, only when this really adds someone (not the captain himself, not the admin).
  if v_was is distinct from 'active' and v_player is distinct from v_me and not v_admin then
    select coalesce(max_players, public.default_team_max()) into v_max from public.teams where id = p_team;
    if (select count(*) from public.team_members where team_id = p_team and status = 'active') >= v_max then
      perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
        'or email hello@cricsplit.com to raise the limit', v_max));
    end if;
    v_until := public.adding_paused_until(v_me);
    if v_until is not null then
      perform public.deny('Adding players is paused until ' || public.india_time(v_until)
        || ': 3 numbers you added today couldn''t get WhatsApp messages. Check the numbers with your players');
    end if;
    select * into v_hour from public.rate_limits where action = 'add_player';
    select * into v_day from public.rate_limits where action = 'add_player_day';
    if v_hour.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_hour.per) >= v_hour.max_count then
      perform public.deny(format('You can add up to %s players an hour. Please try again a little later', v_hour.max_count));
    end if;
    if v_day.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_day.per) >= v_day.max_count then
      perform public.deny(format('You can add up to %s players a day. Please try again tomorrow', v_day.max_count));
    end if;
    insert into public.rate_events (actor, action) values (v_me, 'add_player');
  end if;

  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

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

create or replace function public.add_player_allowance(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_max int;
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can add players'); end if;
  select coalesce(max_players, public.default_team_max()) into v_max from public.teams where id = p_team;
  return jsonb_build_object(
    'team_max', v_max,
    'team_default', public.default_team_max(),
    'team_count', (select count(*) from public.team_members where team_id = p_team and status = 'active'),
    'hour_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 hour')),
    'day_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player_day')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 day')),
    'paused_until', public.adding_paused_until(v_me));
end;
$$;

create or replace function public.answer_join_request(p_request uuid, p_approve boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.team_join_requests; t public.teams; v_max int;
begin
  perform public.require_me();
  select * into r from public.team_join_requests where id = p_request;
  if not found or not public.is_captain(r.team_id) then perform public.deny('Only the captain can answer this'); end if;
  -- The team first (as share_join_link does), so two approvals can't both take the last place.
  select * into t from public.teams where id = r.team_id for update;
  select * into r from public.team_join_requests where id = p_request for update;
  if not found or r.status <> 'pending' then return false; end if;

  if not coalesce(p_approve, false) then
    update public.team_join_requests set status = 'declined', decided_at = now() where id = r.id;
    perform public.notify(r.player_id, 'join_declined', 'Your request to join ' || t.name || ' wasn''t accepted', '', null, t.id);
    return true;
  end if;

  if t.closed_at is not null then raise exception 'This team is closed. Reopen it to add players'; end if;
  if not exists (select 1 from public.profiles where id = r.player_id and deleted_at is null
                  and coalesce(on_hold_until, '-infinity') <= now()) or public.standing_of(r.player_id) <> 'ok' then
    perform public.deny('This player can''t join a team right now');
  end if;
  v_max := coalesce(t.max_players, public.default_team_max());
  if (select count(*) from public.team_members where team_id = t.id and status = 'active') >= v_max then
    perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
      'or email hello@cricsplit.com to raise the limit', v_max));
  end if;
  -- Marked approved first: the "Added to" bell then says the request was approved.
  update public.team_join_requests set status = 'approved', decided_at = now() where id = r.id;
  insert into public.team_members (team_id, player_id) values (t.id, r.player_id)
  on conflict (team_id, player_id) do update set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Give up, behind a switch
-- -----------------------------------------------------------------------------

-- A missing row counts as off.
create function public.give_up_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'give_up_open'), false)
$$;
revoke execute on function public.give_up_allowed() from public, anon;
grant execute on function public.give_up_allowed() to authenticated;

-- As 20261114150000, plus the switch.
create or replace function public.write_off_dues(
  p_team uuid, p_player uuid, p_reason text, p_kind text default 'give_up',
  p_cover text default null, p_bearer uuid default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_balance bigint;
  v_payment uuid;
  v_name text;
  v_left bigint;
  v_cover bigint;
  v_exp uuid;
  w record;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if p_kind is null or p_kind not in ('forgive', 'give_up') then raise exception 'Choose Forgive or Give up'; end if;
  if p_kind = 'give_up' and not public.give_up_allowed() then
    raise exception 'Give up is switched off for now. You can forgive the dues instead, or wait until they pay';
  end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  if p_cover is not null and p_cover not in ('player', 'team') then raise exception 'Choose who covers it'; end if;
  if p_cover = 'player' and p_bearer is null then raise exception 'Choose the player who covers it'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;

  if p_cover = 'player' and not exists (
       select 1 from public.write_off_cover_options(p_team, p_player) o where o.player_id = p_bearer) then
    raise exception 'That player didn''t play in every match being written off. Choose Share with the team instead';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by,
     write_off_kind, covered_by)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me(),
     p_kind, p_cover)
  returning id into v_payment;

  if p_cover is not null then
    select full_name into v_name from public.profiles where id = p_player;
    v_left := v_balance;
    for w in select x.match_id, x.left_paise,
                    row_number() over (order by m.match_date, m.created_at, x.match_id) as n,
                    count(*) over () as total
             from public.write_off_portions(p_team, p_player) x join public.matches m on m.id = x.match_id
             order by m.match_date, m.created_at, x.match_id loop
      exit when v_left <= 0;
      -- The last match also takes anything not tied to a match (rare).
      v_cover := case when w.n = w.total then v_left else least(w.left_paise, v_left) end;
      v_left := v_left - v_cover;
      insert into public.expenses
        (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by, cover_for)
      values
        (w.match_id, p_team, v_cover, 'other', left('Covers ' || v_name || '''s written-off share', 200), p_player,
         case when p_cover = 'player' then 'single'::public.split_type else 'selected'::public.split_type end,
         public.me(), v_payment)
      returning id into v_exp;
      if p_cover = 'player' then
        insert into public.expense_shares (expense_id, player_id) values (v_exp, p_bearer);
      else
        insert into public.expense_shares (expense_id, player_id)
        select v_exp, mp.player_id from public.match_participants mp
        where mp.match_id = w.match_id and mp.player_id <> p_player and not mp.waived;
        if not found then raise exception 'Nobody else played that match to share it with. Choose a player instead'; end if;
      end if;
      perform public.resplit_expense(v_exp);
    end loop;
    perform public.refresh_pay_grade(p_player);
  end if;

  perform public.refresh_hold(p_player);
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;
