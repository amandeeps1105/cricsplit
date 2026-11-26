-- "Your payments": which match(es) each of my payments paid for (owner, 26 Nov 2026).
-- Text only on the player's own payments (Payments tab and a team's Pay screen).
-- Same oldest-match-first rule as everywhere (match_payments_for): other credits count
-- first, then approved payments in the order they were approved, then payments still
-- In Review (the matches they will cover once approved). A payment that reaches past
-- every match he owes for has no match ("Paid ahead"). Rejected payments and pay-backs
-- get nothing here.
create or replace function public.my_payment_matches(p_team uuid default null)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_team uuid;
begin
  if v_me is null then return; end if;
  for v_team in
    select distinct p.team_id from public.payments p
     where p.player_id = v_me and (p_team is null or p.team_id = p_team)
  loop
    return query
    with dues as (
      select m.id as mid, m.opponent, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
        from public.matches m
        join public.expenses e on e.match_id = m.id
        join public.expense_shares s on s.expense_id = e.id and s.player_id = v_me
       where m.team_id = v_team and m.status = 'finalized'
       group by m.id
      having sum(s.amount_paise) > 0
    ),
    slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from dues d
    ),
    covered as (
      select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
        from public.balances_for(v_team, v_me) b
    ),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v_team and p.player_id = v_me and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (
      select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum
        from mine
    ),
    base as (
      select greatest(0, coalesce((select total from covered), 0)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date)
                     order by slots.match_date desc)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;
  end loop;
end;
$$;
revoke execute on function public.my_payment_matches(uuid) from public, anon;
grant execute on function public.my_payment_matches(uuid) to authenticated;
