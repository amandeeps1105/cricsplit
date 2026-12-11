-- =============================================================================
-- 11 Dec 2026 (owner):
--  1. match_allocation: what a player paid upfront in a match covers his own share in that
--     match first (as 20261211120000 does for payment dates); the rest of what's covered goes
--     oldest match first, as before. Totals don't change, only which match is paid.
--  2. team_owed_back_by_match(): what the team owes each player, per match (the Dues filter and
--     the "Pay players back" card). Per match: what he paid upfront less his share there; what
--     has been paid back (or used up) comes off the oldest match first. Money owed that isn't
--     from any match (paid in advance) comes back with no match.
--  3. match_owed_message_data(): the WhatsApp at finalizing for a player the team owes for this
--     match (template cricsplit_match_owed). Not the collector; only registered, current players
--     with WhatsApp, once per match.
-- =============================================================================

-- 1. Which match each player's money has paid.
create or replace function public.match_allocation(p_team uuid)
returns table (match_id uuid, player_id uuid, amt bigint, paid bigint, paid_review bigint)
language sql stable security definer set search_path = public as $$
  with shares as (
    select m.id as mid, m.match_date, m.created_at, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3, 4
    having sum(s.amount_paise) > 0
  ),
  up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  own as (
    -- His own upfront in a match covers his share there first.
    select sh.*, least(sh.amt, coalesce(u.amt, 0)) as self
    from shares sh left join up u on u.mid = sh.mid and u.pid = sh.pid
  ),
  bal as (
    select b.player_id as pid,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as covered,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise - b.pending_claims_paise)) as covered_review
    from public.balances_for(p_team, null) b
  ),
  run as (
    select o.*, o.amt - o.self as eff,
           greatest(0, coalesce(b.covered, 0) - sum(o.self) over (partition by o.pid)) as cov,
           greatest(0, coalesce(b.covered_review, 0) - sum(o.self) over (partition by o.pid)) as cov_review,
           sum(o.amt - o.self) over (partition by o.pid order by o.match_date, o.created_at, o.mid
                                     rows between unbounded preceding and current row) as upto
    from own o left join bal b on b.pid = o.pid
  )
  select r.mid, r.pid, r.amt,
         (r.self + least(r.eff, greatest(0, r.cov - (r.upto - r.eff))))::bigint,
         (r.self + least(r.eff, greatest(0, r.cov_review - (r.upto - r.eff))))::bigint
  from run r
$$;
revoke execute on function public.match_allocation(uuid) from public, anon, authenticated;

-- 2. What the team owes each player, per match (captain, treasurer, admin).
create function public.team_owed_back_by_match(p_team uuid)
returns table (player_id uuid, match_id uuid, opponent text, match_date date, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_collector uuid;
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  with up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  sh as (
    select e.match_id as mid, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.expenses e join public.expense_shares s on s.expense_id = e.id
    join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  surplus as (
    select u.pid, u.mid, m.opponent::text as opponent, m.match_date, m.created_at,
           (u.amt - coalesce(s.amt, 0))::bigint as amt
    from up u join public.matches m on m.id = u.mid
    left join sh s on s.mid = u.mid and s.pid = u.pid
    where u.amt - coalesce(s.amt, 0) > 0
  ),
  owed as (
    select b.player_id as pid, greatest(0, -b.balance_paise)::bigint as now
    from public.balances_for(p_team, null) b
    where b.balance_paise < 0 and b.player_id is distinct from v_collector
  ),
  run as (
    select s.*, o.now,
           sum(s.amt) over (partition by s.pid) as total,
           sum(s.amt) over (partition by s.pid order by s.match_date, s.created_at, s.mid
                            rows between unbounded preceding and current row) as upto
    from surplus s join owed o on o.pid = s.pid
  )
  -- What's been settled (total - now) comes off the oldest match first.
  select r.pid, r.mid, r.opponent, r.match_date,
         least(r.amt, greatest(0, r.upto - greatest(0, r.total - r.now)))::bigint
  from run r
  where least(r.amt, greatest(0, r.upto - greatest(0, r.total - r.now))) > 0
  union all
  -- Owed beyond what any match explains (paid in advance): no match.
  select o.pid, null::uuid, null::text, null::date,
         (o.now - coalesce((select sum(s.amt) from surplus s where s.pid = o.pid), 0))::bigint
  from owed o
  where o.now > coalesce((select sum(s.amt) from surplus s where s.pid = o.pid), 0);
end;
$$;
revoke execute on function public.team_owed_back_by_match(uuid) from public, anon;
grant execute on function public.team_owed_back_by_match(uuid) to authenticated;

-- 3. The WhatsApp at finalizing for a player the team owes for this match.
create function public.match_owed_message_data(p_match uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, team_name text, opponent text,
               match_date date, upfront_paise bigint, share_paise bigint, owed_paise bigint, collector_name text)
language plpgsql stable security definer set search_path = public as $$
declare m public.matches; v_collector uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not (public.is_manager(m.team_id) or public.is_admin()) then perform public.deny('Not allowed'); end if;
  if m.status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = m.team_id;
  return query
  with up as (
    select e.paid_by as pid, sum(e.amount_paise)::bigint as amt from public.expenses e where e.match_id = p_match group by 1
  ),
  sh as (
    select s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.expenses e join public.expense_shares s on s.expense_id = e.id where e.match_id = p_match group by 1
  )
  select pr.id, m.team_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1), t.name, nullif(btrim(m.opponent), ''),
         m.match_date, u.amt, coalesce(s.amt, 0)::bigint,
         -- For this match, but never more than the team owes him overall.
         least(u.amt - coalesce(s.amt, 0), -b.balance_paise)::bigint,
         split_part(btrim(c.full_name), ' ', 1)
    from up u
    left join sh s on s.pid = u.pid
    join public.profiles pr on pr.id = u.pid
    join public.teams t on t.id = m.team_id
    join public.profiles c on c.id = v_collector
    cross join lateral public.balances_for(m.team_id, pr.id) b
   where pr.id <> v_collector
     and u.amt - coalesce(s.amt, 0) > 0
     and b.balance_paise < 0
     and pr.phone is not null and pr.deleted_at is null and pr.auth_user_id is not null
     and exists (select 1 from public.team_members tm where tm.team_id = m.team_id and tm.player_id = pr.id and tm.status = 'active')
     and not exists (select 1 from public.message_log l
                      where l.template = 'match_owed' and l.match_id = p_match and l.player_id = pr.id and l.status = 'sent');
end;
$$;
revoke execute on function public.match_owed_message_data(uuid) from public, anon;
grant execute on function public.match_owed_message_data(uuid) to authenticated;

alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot',
                      'match_owed'));
