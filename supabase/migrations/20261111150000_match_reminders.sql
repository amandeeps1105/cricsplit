-- Who still owes for a match, for the captain's "Remind who hasn't paid" WhatsApp message.
--
-- The oldest-match-first rule now lives in one internal function, used by both
-- the team page's match progress and the per-match reminder, so they always agree.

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
  bal as (
    select b.player_id as pid,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as covered,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise - b.pending_claims_paise)) as covered_review
    from public.balances_for(p_team, null) b
  ),
  run as (
    select sh.*, coalesce(b.covered, 0) as covered, coalesce(b.covered_review, 0) as covered_review,
           sum(sh.amt) over (partition by sh.pid order by sh.match_date, sh.created_at, sh.mid
                             rows between unbounded preceding and current row) as upto
    from shares sh left join bal b on b.pid = sh.pid
  )
  select r.mid, r.pid, r.amt,
         least(r.amt, greatest(0, r.covered - (r.upto - r.amt)))::bigint,
         least(r.amt, greatest(0, r.covered_review - (r.upto - r.amt)))::bigint
  from run r
$$;
-- Internal: callers check who may see what.
revoke execute on function public.match_allocation(uuid) from public, anon, authenticated;

create or replace function public.team_match_progress(p_team uuid)
returns table (
  match_id uuid, due_paise bigint, paid_paise bigint, players_due int, players_paid int,
  my_share_paise bigint, my_left_paise bigint, my_in_review boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_collector uuid;
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  select m.id,
         coalesce(sum(p.amt) filter (where p.player_id <> v_collector), 0)::bigint,
         coalesce(sum(p.paid) filter (where p.player_id <> v_collector), 0)::bigint,
         (count(p.player_id) filter (where p.player_id <> v_collector))::int,
         (count(p.player_id) filter (where p.player_id <> v_collector and p.paid = p.amt))::int,
         (max(p.amt) filter (where p.player_id = v_me))::bigint,
         (max(p.amt - p.paid) filter (where p.player_id = v_me))::bigint,
         coalesce(bool_or(p.paid < p.amt and p.paid_review = p.amt) filter (where p.player_id = v_me), false)
  from public.matches m
  left join public.match_allocation(p_team) p on p.match_id = m.id
  where m.team_id = p_team
  group by m.id;
end;
$$;

-- Captain / treasurer only: each player still owing for this match, and what's left.
create function public.match_unpaid(p_match uuid)
returns table (player_id uuid, full_name text, left_paise bigint, in_review boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_team uuid;
  v_collector uuid;
begin
  select m.team_id, coalesce(t.treasurer_id, t.captain_id) into v_team, v_collector
  from public.matches m join public.teams t on t.id = m.team_id where m.id = p_match;
  if v_team is null or not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can do this'); end if;
  return query
  select a.player_id, pr.full_name, (a.amt - a.paid)::bigint, a.paid_review = a.amt
  from public.match_allocation(v_team) a
  join public.profiles pr on pr.id = a.player_id
  where a.match_id = p_match and a.paid < a.amt and a.player_id <> v_collector
  order by a.amt - a.paid desc, pr.full_name;
end;
$$;

revoke execute on function public.match_unpaid(uuid) from public, anon;
grant execute on function public.match_unpaid(uuid) to authenticated;
