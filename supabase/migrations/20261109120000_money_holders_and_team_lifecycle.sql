-- =============================================================================
-- Who holds the team money, hand-overs, and closing or deleting a team
--
-- Money custody: every payment now records who actually received it (or paid
-- it out): payments.handled_by. "Holding" is worked out per person, so if the
-- treasurer changes, the old treasurer still shows what he holds until he
-- hands it over or pays players back with it. money_transfers records a
-- hand-over of team money between two people (recorded by the receiver).
--
-- Teams: the captain can delete a team that has no finalized matches and no
-- payments, or close a team once everything is settled (history kept, hidden
-- under "Closed teams", no new matches). The admin can delete any team.
-- =============================================================================

alter table public.payments
  add column handled_by uuid references public.profiles (id) on delete set null;

-- Until now the collector (treasurer, else captain) held everything.
update public.payments p
   set handled_by = coalesce(t.treasurer_id, t.captain_id)
  from public.teams t
 where t.id = p.team_id and p.method <> 'write_off' and p.handled_by is null;

create table public.money_transfers (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  from_player  uuid not null references public.profiles (id),
  to_player    uuid not null references public.profiles (id),
  amount_paise bigint not null check (amount_paise > 0),
  method       public.payment_method not null check (method in ('upi', 'cash')),
  note         text check (length(note) <= 200),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (from_player <> to_player)
);
create index on public.money_transfers (team_id);
alter table public.money_transfers enable row level security;
create policy money_transfers_read on public.money_transfers for select to authenticated
  using (public.is_manager(team_id) or public.is_admin() or public.me() in (from_player, to_player));
grant select on public.money_transfers to authenticated;
grant select (handled_by) on public.payments to authenticated;
create trigger audit_money_transfers after insert on public.money_transfers
  for each row execute function public.audit();

alter table public.teams add column closed_at timestamptz;

-- How much team money one person is holding right now.
create function public.money_held(p_team uuid, p_player uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select case when not (public.is_member(p_team) or public.is_admin()) then 0::bigint else
  coalesce((
    select sum(case direction when 'in' then amount_paise else -amount_paise end)
    from public.payments
    where team_id = p_team and handled_by = p_player and status = 'confirmed' and method <> 'write_off'
  ), 0)
  + coalesce((select sum(amount_paise) from public.money_transfers where team_id = p_team and to_player = p_player), 0)
  - coalesce((select sum(amount_paise) from public.money_transfers where team_id = p_team and from_player = p_player), 0)
  end
$$;

create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off') as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal
$$;

create or replace function public.claim_payment(
  p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text, p_utr text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team))
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;

create or replace function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me)
  returning id into v_id;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;

create or replace function public.upi_for_payment(p_team uuid, p_player uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_collector uuid;
begin
  if v_me is null then return null; end if;
  select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = p_team;
  if v_collector is null then return null; end if;
  if p_player = v_me
     or (p_player = v_collector and exists (select 1 from public.team_members where team_id = p_team and player_id = v_me))
     or ((v_me = v_collector or public.money_held(p_team, v_me) > 0)
         and exists (select 1 from public.team_members where team_id = p_team and player_id = p_player)) then
    return (select public.decrypt_upi(upi_enc) from public.profiles where id = p_player);
  end if;
  return null;
end;
$$;

create or replace function public.create_match(
  p_team uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_match uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can create matches'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add matches';
  end if;
  insert into public.matches (team_id, match_date, opponent, venue, created_by)
  values (p_team, p_match_date, nullif(btrim(p_opponent), ''), nullif(btrim(p_venue), ''), public.me())
  returning id into v_match;
  perform public.set_participants(v_match, coalesce(p_players, '{}'));
  return v_match;
end;
$$;

create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me     uuid := public.require_me();
  v_phone  text := public.normalize_phone(p_phone);
  v_player uuid;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return v_player;
end;
$$;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_keep is null or p_remove is null or p_keep = p_remove then raise exception 'Pick two different players'; end if;
  select * into k from public.profiles where id = p_keep for update;
  if not found then raise exception 'Player to keep not found'; end if;
  select * into r from public.profiles where id = p_remove for update;
  if not found then raise exception 'Player to merge not found'; end if;
  if k.auth_user_id is not null and r.auth_user_id is not null then
    raise exception 'Both accounts have their own login. Delete the unused login in Supabase (Authentication, Users) first, then merge';
  end if;
  if r.is_admin and not k.is_admin then raise exception 'Keep the admin account, not the other one'; end if;

  select coalesce(mt.opponent, 'a match') || ' on ' || to_char(mt.match_date, 'DD Mon YYYY') into v_clash
  from public.match_participants a
  join public.match_participants b on b.match_id = a.match_id and b.player_id = p_remove
  join public.matches mt on mt.id = a.match_id
  where a.player_id = p_keep limit 1;
  if v_clash is null then
    select 'an expense in ' || coalesce(mt.opponent, 'a match') into v_clash
    from public.expense_shares a
    join public.expense_shares b on b.expense_id = a.expense_id and b.player_id = p_remove
    join public.expenses e on e.id = a.expense_id join public.matches mt on mt.id = e.match_id
    where a.player_id = p_keep limit 1;
  end if;
  if v_clash is not null then
    raise exception 'Both accounts are in %. Remove one of them from it first', v_clash;
  end if;

  -- Team memberships: keep the better status where both are members.
  for m in select * from public.team_members where player_id = p_remove loop
    if exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_keep) then
      if m.status = 'active' then
        update public.team_members set status = 'active', left_at = null
         where team_id = m.team_id and player_id = p_keep;
      end if;
      delete from public.team_members where team_id = m.team_id and player_id = p_remove;
    else
      update public.team_members set player_id = p_keep where team_id = m.team_id and player_id = p_remove;
    end if;
  end loop;

  update public.match_participants set player_id = p_keep where player_id = p_remove;
  update public.expense_shares set player_id = p_keep where player_id = p_remove;
  update public.expenses set paid_by = p_keep where paid_by = p_remove;
  update public.expenses set created_by = p_keep where created_by = p_remove;
  update public.payments set player_id = p_keep where player_id = p_remove;
  update public.payments set created_by = p_keep where created_by = p_remove;
  update public.payments set confirmed_by = p_keep where confirmed_by = p_remove;
  update public.teams set captain_id = p_keep where captain_id = p_remove;
  update public.teams set treasurer_id = p_keep where treasurer_id = p_remove;
  update public.teams set treasurer_id = null where captain_id = p_keep and treasurer_id = p_keep;
  update public.teams set created_by = p_keep where created_by = p_remove;
  update public.matches set created_by = p_keep where created_by = p_remove;
  update public.profiles set created_by = p_keep where created_by = p_remove;
  update public.audit_log set actor_id = p_keep where actor_id = p_remove;
  update public.payments set handled_by = p_keep where handled_by = p_remove;
  -- A hand-over between the two accounts is one person handing money to himself: drop it.
  delete from public.money_transfers
   where (from_player = p_remove and to_player = p_keep) or (from_player = p_keep and to_player = p_remove);
  update public.money_transfers set from_player = p_keep where from_player = p_remove;
  update public.money_transfers set to_player = p_keep where to_player = p_remove;
  update public.money_transfers set created_by = p_keep where created_by = p_remove;

  -- Login, number and details: the kept account keeps its own, and takes the
  -- other's where it has none.
  update public.profiles set auth_user_id = null, phone = null where id = p_remove;
  update public.profiles
     set auth_user_id = coalesce(k.auth_user_id, r.auth_user_id),
         phone = coalesce(k.phone, r.phone),
         verified_at = coalesce(k.verified_at, r.verified_at),
         history_consent_at = coalesce(k.history_consent_at, r.history_consent_at),
         upi_id = case when k.upi_id is null then r.upi_id else k.upi_id end,
         upi_enc = case when k.upi_id is null then r.upi_enc else k.upi_enc end,
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, 'admin_merge_players', 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
end;
$$;

-- The receiver confirms he got team money from someone holding it
-- (e.g. the old treasurer hands it to the new one). Only the captain or
-- treasurer can receive; no more than the person actually holds.
create function public.record_handover(p_team uuid, p_from uuid, p_amount_paise bigint, p_method public.payment_method, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_held bigint; v_id uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can receive team money'); end if;
  if p_from = v_me then raise exception 'Pick who handed the money to you'; end if;
  if p_method not in ('upi', 'cash') then raise exception 'Hand-overs are by UPI or cash'; end if;
  v_held := public.money_held(p_team, p_from);
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Enter the amount you received'; end if;
  if p_amount_paise > v_held then
    raise exception 'They only hold %', '₹' || to_char(v_held / 100.0, 'FM999,99,99,990.00');
  end if;
  insert into public.money_transfers (team_id, from_player, to_player, amount_paise, method, note, created_by)
  values (p_team, p_from, v_me, p_amount_paise, p_method, nullif(btrim(p_note), ''), v_me)
  returning id into v_id;
  return v_id;
end;
$$;

-- For someone holding team money (e.g. a former treasurer): who the team
-- owes, so he can pay them back out of it. Captain/treasurer see this anyway.
create function public.players_owed(p_team uuid)
returns table (player_id uuid, full_name text, avatar_url text, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.money_held(p_team, public.me()) > 0) then
    perform public.deny('Only the captain, treasurer or someone holding team money can see this');
  end if;
  return query
    select b.player_id, p.full_name, p.avatar_url, (-b.net_paise)::bigint
    from public.balances_for(p_team, null) b join public.profiles p on p.id = b.player_id
    where b.net_paise < 0
    order by p.full_name;
end;
$$;

-- What a team needs before it can be deleted or closed (captain/admin).
create function public.team_lifecycle(p_team uuid)
returns table (finalized int, drafts int, payments int, transfers int, unsettled int, in_review int, holding int, closed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can do this'); end if;
  return query select
    (select count(*)::int from public.matches where team_id = p_team and status = 'finalized'),
    (select count(*)::int from public.matches where team_id = p_team and status = 'draft'),
    (select count(*)::int from public.payments where team_id = p_team),
    (select count(*)::int from public.money_transfers where team_id = p_team),
    (select count(*)::int from public.balances_for(p_team, null) b where b.net_paise <> 0),
    (select count(*)::int from public.payments where team_id = p_team and status = 'claimed'),
    (select count(*)::int from public.balances_for(p_team, null) b where b.held_paise <> 0),
    (select t.closed_at from public.teams t where t.id = p_team);
end;
$$;

-- Delete a team completely. The captain may only while nothing has really
-- happened in it (no finalized matches, no payments); the admin always.
create function public.delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_players uuid[]; v_name text; p uuid;
begin
  select name into v_name from public.teams where id = p_team;
  if v_name is null then raise exception 'Team not found'; end if;
  if not public.is_admin() then
    if not public.is_captain(p_team) then perform public.deny('Only the captain can delete the team'); end if;
    if exists (select 1 from public.matches where team_id = p_team and status = 'finalized')
       or exists (select 1 from public.payments where team_id = p_team)
       or exists (select 1 from public.money_transfers where team_id = p_team) then
      raise exception 'This team has finalized matches or payments, so it can''t be deleted. Settle up and close it instead';
    end if;
  end if;
  select array_agg(player_id) into v_players from public.team_members where team_id = p_team;
  -- Children first (their audit entries reference the team), then the log, then the team.
  delete from public.expenses where team_id = p_team;
  delete from public.matches where team_id = p_team;
  delete from public.payments where team_id = p_team;
  delete from public.money_transfers where team_id = p_team;
  delete from public.team_members where team_id = p_team;
  delete from public.audit_log where team_id = p_team;
  delete from public.teams where id = p_team;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, public.me(), 'delete_team', 'teams', p_team, jsonb_build_object('name', v_name));
  foreach p in array coalesce(v_players, '{}') loop
    perform public.refresh_pay_grade(p);
  end loop;
end;
$$;

-- Close a settled team: history stays (and everyone's Form with it), no new
-- matches or players. reopen_team undoes it.
create function public.close_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can close the team'); end if;
  select * into v from public.team_lifecycle(p_team);
  if v.drafts > 0 then raise exception 'Finalize or delete the draft matches first'; end if;
  if v.in_review > 0 then raise exception 'Approve or reject the payments In Review first'; end if;
  -- Everyone square (net 0): nobody owes, nobody is owed, and anyone holding
  -- team money is owed exactly that much (it's theirs to keep).
  if v.unsettled > 0 then raise exception 'Everyone has to be settled first: someone still owes, is owed, or holds team money to pass on'; end if;
  update public.teams set closed_at = now() where id = p_team and closed_at is null;
end;
$$;

create function public.reopen_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can reopen the team'); end if;
  update public.teams set closed_at = null where id = p_team;
end;
$$;

grant select (closed_at) on public.teams to authenticated;
revoke execute on function public.money_held(uuid, uuid) from public, anon;
revoke execute on function public.record_handover(uuid, uuid, bigint, public.payment_method, text) from public, anon;
revoke execute on function public.team_lifecycle(uuid) from public, anon;
revoke execute on function public.players_owed(uuid) from public, anon;
grant execute on function public.players_owed(uuid) to authenticated;
revoke execute on function public.delete_team(uuid) from public, anon;
revoke execute on function public.close_team(uuid) from public, anon;
revoke execute on function public.reopen_team(uuid) from public, anon;
grant execute on function public.money_held(uuid, uuid) to authenticated;
grant execute on function public.record_handover(uuid, uuid, bigint, public.payment_method, text) to authenticated;
grant execute on function public.team_lifecycle(uuid) to authenticated;
grant execute on function public.delete_team(uuid) to authenticated;
grant execute on function public.close_team(uuid) to authenticated;
grant execute on function public.reopen_team(uuid) to authenticated;
revoke execute on function public.balances_for(uuid, uuid) from public, anon, authenticated;
