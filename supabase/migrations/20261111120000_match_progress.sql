-- How far each match's money has come in, for the match list on the team page.
--
-- A player's payments go to the team, not to one match, so they clear that
-- player's matches oldest first (by match date). This only decides which match
-- shows as paid; what anyone owes in total is unchanged.
--
-- Per match: what the players (not the person collecting) owe for it, how much
-- of that is paid, and how many have paid in full. Plus, for the person asking:
-- their own share, what's left of it, and whether a payment In Review covers it.

create function public.team_match_progress(p_team uuid)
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
    -- How much of each player's dues their money covers: approved, and approved + In Review.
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
  ),
  per as (
    select r.mid, r.pid, r.amt,
           least(r.amt, greatest(0, r.covered - (r.upto - r.amt))) as paid,
           least(r.amt, greatest(0, r.covered_review - (r.upto - r.amt))) as paid_review
    from run r
  )
  select m.id,
         coalesce(sum(p.amt) filter (where p.pid <> v_collector), 0)::bigint,
         coalesce(sum(p.paid) filter (where p.pid <> v_collector), 0)::bigint,
         (count(p.pid) filter (where p.pid <> v_collector))::int,
         (count(p.pid) filter (where p.pid <> v_collector and p.paid = p.amt))::int,
         (max(p.amt) filter (where p.pid = v_me))::bigint,
         (max(p.amt - p.paid) filter (where p.pid = v_me))::bigint,
         coalesce(bool_or(p.paid < p.amt and p.paid_review = p.amt) filter (where p.pid = v_me), false)
  from public.matches m
  left join per p on p.mid = m.id
  where m.team_id = p_team
  group by m.id;
end;
$$;

revoke execute on function public.team_match_progress(uuid) from public, anon;
grant execute on function public.team_match_progress(uuid) to authenticated;
