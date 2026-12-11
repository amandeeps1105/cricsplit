-- =============================================================================
-- 11 Dec 2026 (owner): Payments → History names the match(es) each payment was for.
-- team_payment_matches(): for one team, each approved payment's matches (captain, treasurer, admin).
--  * Money in: the same rule as "Your payments" (my_payment_matches): upfront covers its own match
--    first; other credits count first, then approved payments in the order they were approved,
--    oldest match date first. A payment past every match he owes for has no match.
--  * A pay-back: what the team owed him per match (upfront less share there), in the order the
--    matches were first finalized (20261211180000); what was settled other than by pay-backs counts
--    first, then pay-backs in time order.
-- =============================================================================

create function public.team_payment_matches(p_team uuid)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_player uuid;
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  for v_player in
    select distinct p.player_id from public.payments p
     where p.team_id = p_team and p.status = 'confirmed' and p.method in ('upi', 'cash')
  loop
    -- Money in.
    return query
    with slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(p_team, v_player) d
    ),
    mine as (
      select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts
        from public.payments p
       where p.team_id = p_team and p.player_id = v_player and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status = 'confirmed'
    ),
    pays as (select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.ts, mine.id) as cum from mine),
    base as (
      select greatest(0, public.player_covered_paise(p_team, v_player) - coalesce((select sum(amount_paise) from mine), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date) order by slots.match_date)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;

    -- Pay-backs.
    return query
    with surplus as (
      select m.id as mid, m.opponent::text as opponent, m.match_date, m.created_at,
             coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
             (up.amt - coalesce(sh.amt, 0))::bigint as amt
        from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
               where e.paid_by = v_player group by 1) up
        join public.matches m on m.id = up.match_id and m.team_id = p_team and m.status = 'finalized'
        left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                     from public.expenses e join public.expense_shares s on s.expense_id = e.id
                    where s.player_id = v_player group by 1) sh on sh.match_id = up.match_id
       where up.amt - coalesce(sh.amt, 0) > 0
    ),
    slots as (
      select s.opponent, s.match_date,
             sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
             sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
        from surplus s
    ),
    outs as (
      select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts
        from public.payments p
       where p.team_id = p_team and p.player_id = v_player and p.direction = 'out'
         and p.method in ('upi', 'cash') and p.status = 'confirmed'
    ),
    paid as (select outs.id, outs.amount_paise, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
    base as (
      -- Settled so far (all the team owed him, less what it owes now), less the pay-backs: counted first.
      select greatest(0, coalesce((select sum(amt) from surplus), 0)
                         - greatest(0, -coalesce((select b.balance_paise from public.balances_for(p_team, v_player) b), 0))
                         - coalesce((select sum(amount_paise) from outs), 0)) as other
    )
    select paid.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date) order by slots.lo)
      from paid cross join base
      join slots on slots.lo < base.other + paid.cum and slots.hi > base.other + paid.cum - paid.amount_paise
     group by paid.id;
  end loop;
end;
$$;
revoke execute on function public.team_payment_matches(uuid) from public, anon;
grant execute on function public.team_payment_matches(uuid) to authenticated;
