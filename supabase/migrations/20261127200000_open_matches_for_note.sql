-- The UPI payment note (owner, 27 Nov 2026): "CS-DB559E Sky Hawks v Royal Strikers 4 Nov".
-- For the Pay screen: the matches I still owe for in a team, oldest first, with what's left
-- on each after everything I've paid or submitted (approved or In Review). Same oldest-first
-- rule as "Your payments" (my_payment_matches): other credits count first, then my payments.
-- The Pay screen walks this list with the amount being paid to name the match(es) it covers.
create or replace function public.my_open_matches(p_team uuid)
returns table (opponent text, match_date date, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  return query
  with dues as (
    select m.id as mid, m.opponent, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
      from public.matches m
      join public.expenses e on e.match_id = m.id
      join public.expense_shares s on s.expense_id = e.id and s.player_id = v_me
     where m.team_id = p_team and m.status = 'finalized'
     group by m.id
    having sum(s.amount_paise) > 0
  ),
  slots as (
    select d.opponent, d.match_date, d.created_at, d.mid,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
      from dues d
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
      from public.balances_for(p_team, v_me) b
  ),
  mine as (
    select p.amount_paise, p.status
      from public.payments p
     where p.team_id = p_team and p.player_id = v_me and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
  ),
  done as (
    select greatest(0, coalesce((select total from covered), 0)
                       - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0))
           + coalesce((select sum(amount_paise) from mine), 0) as upto
  )
  select slots.opponent::text, slots.match_date, (slots.hi - greatest(slots.lo, done.upto))::bigint
    from slots cross join done
   where slots.hi > done.upto
   order by slots.match_date, slots.created_at, slots.mid;
end;
$$;
revoke execute on function public.my_open_matches(uuid) from public, anon;
grant execute on function public.my_open_matches(uuid) to authenticated;
