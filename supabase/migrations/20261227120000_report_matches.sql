-- =============================================================================
-- 27 Dec 2026 (owner): Disputes and Your Reports show the match, with a link to it.
-- report_matches(): for each report, the match(es) it is about and, for a payment, the day it was paid.
--  * With a team: that team's disputes, the same ones team_disputes() lists (captain and treasurer only).
--    Without: the player's own reports, the same ones my_reports() lists. Nobody sees a report he couldn't see before.
--  * A payment's matches follow the same rule as "Your payments" and Payments -> History (my_payment_matches,
--    team_payment_matches): approved money and money In Review clear the oldest match first; a pay-back is for the matches the
--    team owed him for. Paid in advance, not received or reversed = no match.
-- Adds two functions; changes no table, no permission and no other function.
-- =============================================================================
begin;

-- One payment's matches. Internal: only report_matches() calls it.
create function public.payment_match_ids(p_payment uuid) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.method not in ('upi', 'cash') then return; end if;

  if v.direction = 'in' then
    if v.status not in ('confirmed', 'claimed') then return; end if;
    return query
    with slots as (
      select d.mid,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v.team_id, v.player_id) d
    ),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum from mine),
    base as (
      select greatest(0, public.player_covered_paise(v.team_id, v.player_id)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select slots.mid
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     where pays.id = v.id;
    return;
  end if;

  if v.status <> 'confirmed' then return; end if;
  return query
  with surplus as (
    select m.id as mid, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
           (up.amt - coalesce(sh.amt, 0))::bigint as amt
      from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = v.player_id group by 1) up
      join public.matches m on m.id = up.match_id and m.team_id = v.team_id and m.status = 'finalized'
      left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                   from public.expenses e join public.expense_shares s on s.expense_id = e.id
                  where s.player_id = v.player_id group by 1) sh on sh.match_id = up.match_id
     where up.amt - coalesce(sh.amt, 0) > 0
  ),
  slots as (
    select s.mid, sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
           sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
      from surplus s
  ),
  outs as (
    select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'out'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  paid as (select outs.id, outs.amount_paise, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
  base as (
    select greatest(0, coalesce((select sum(amt) from surplus), 0)
                       - greatest(0, -coalesce((select b.balance_paise from public.balances_for(v.team_id, v.player_id) b), 0))
                       - coalesce((select sum(amount_paise) from outs), 0)) as other
  )
  select slots.mid
    from paid cross join base
    join slots on slots.lo < base.other + paid.cum and slots.hi > base.other + paid.cum - paid.amount_paise
   where paid.id = v.id;
end;
$$;
revoke execute on function public.payment_match_ids(uuid) from public, anon, authenticated;

create function public.report_matches(p_team uuid default null)
returns table (report_id uuid, paid_at timestamptz, team_name text, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  if p_team is not null and not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    with mine as (
      (select r.id, r.team_id, r.payment_id, r.match_id from public.reports r
        where p_team is not null and r.team_id = p_team and r.kind = 'dispute' and r.status <> 'withdrawn'
          and (r.status in ('open', 'looking') or r.closed_at > now() - interval '90 days'))
      union all
      (select r.id, r.team_id, r.payment_id, r.match_id from public.reports r
        where p_team is null and r.reporter_id = v_me and r.status <> 'withdrawn' and r.target_kind <> 'player'
        order by r.created_at desc limit 50)
    )
    select x.id, p.paid_at, t.name::text,
           coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'opponent', m.opponent, 'match_date', m.match_date, 'venue', m.venue)
                                      order by m.match_date, m.created_at)
                       from public.matches m
                      where m.team_id = x.team_id and public.is_member(m.team_id)
                        and (m.id = x.match_id or m.id in (select public.payment_match_ids(x.payment_id)))), '[]'::jsonb)
      from mine x
      join public.teams t on t.id = x.team_id
      left join public.payments p on p.id = x.payment_id;
end;
$$;
revoke execute on function public.report_matches(uuid) from public, anon;
grant execute on function public.report_matches(uuid) to authenticated;

commit;
