-- =============================================================================
-- 29 Dec 2026 (owner): the match page shows when a player who paid upfront was paid back: how much, on which day, and how.
-- match_paybacks(): one row for each player who paid more upfront in this match than his share: what he paid, his share, what the team
-- still owes him for it, and his pay-backs for it. Same rules as the match PDF (match_paybacks_for) and team_owed_back_by_match().
--  * Who may ask: the same people as match_pay_details() (whoever played, the captain, the treasurer, the admin).
--  * How it was paid (UPI or cash): only the captain, the treasurer, the admin, and the player himself. Never a UPI ID or UTR.
--  * Whoever collects the team's money isn't listed: he keeps his from what the players pay.
-- Adds one function; changes no table, no data, no permission and no other function. Works with the website that's Live now.
-- =============================================================================
begin;

create function public.match_paybacks(p_match uuid)
returns table (player_id uuid, upfront_paise bigint, share_paise bigint, left_paise bigint, paid_back jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_team uuid; v_status text; v_collector uuid; v_all boolean;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  v_all := public.is_admin() or public.is_manager(v_team);
  if not (v_all or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = v_me)) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  with money as (
    select e.match_id as mid, e.paid_by as pid, e.amount_paise as up, 0::bigint as sh from public.expenses e where e.team_id = v_team
    union all
    select e.match_id, s.player_id, 0::bigint, s.amount_paise
      from public.expenses e join public.expense_shares s on s.expense_id = e.id where e.team_id = v_team
  ),
  surplus as (
    select x.pid, x.mid, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin, m.created_at,
           sum(x.up)::bigint as up, sum(x.sh)::bigint as sh, (sum(x.up) - sum(x.sh))::bigint as amt
      from money x join public.matches m on m.id = x.mid and m.team_id = v_team and m.status = 'finalized'
     where x.pid is distinct from v_collector
       and x.pid in (select e.paid_by from public.expenses e where e.match_id = p_match)
     group by x.pid, x.mid, fin, m.created_at
    having sum(x.up) - sum(x.sh) > 0
  ),
  run as (
    select s.*, sum(s.amt) over (partition by s.pid) as total,
           sum(s.amt) over (partition by s.pid order by s.fin, s.created_at, s.mid
                            rows between unbounded preceding and current row) as upto
      from surplus s
  )
  select r.pid, r.up, r.sh,
         -- What's been settled so far (total - owed now) comes off the match finalized first.
         least(r.amt, greatest(0, r.upto - greatest(0, r.total - b.owed)))::bigint,
         coalesce((select jsonb_agg(jsonb_build_object('date', (x.ts at time zone 'Asia/Kolkata')::date, 'amount_paise', x.part,
                                                       'method', case when v_all or r.pid = v_me then x.method end) order by x.ts)
                     from public.match_paybacks_for(v_team, r.pid, p_match) x), '[]'::jsonb)
    from run r
    cross join lateral (select greatest(0, -coalesce((select f.balance_paise from public.balances_for(v_team, r.pid) f), 0)) as owed) b
   where r.mid = p_match;
end;
$$;
revoke execute on function public.match_paybacks(uuid) from public, anon;
grant execute on function public.match_paybacks(uuid) to authenticated;

commit;
