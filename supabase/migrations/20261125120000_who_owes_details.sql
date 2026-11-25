-- Who owes what: more detail per player on a finalized match (owner, 25 Nov 2026).
-- Changes the 19 Nov rule ("no amounts left, no dates", 20261119120000_match_transparency.sql):
--   * everyone who played now sees, for each player, how much of his share of this
--     match is covered and the dates of the payments that covered it;
--   * the captain, treasurer and admin also see how each was paid (app name or cash,
--     never a UPI ID or UTR) and since when a payment has been In Review.
-- Still private: phone numbers, UPI IDs, UTRs, a player's dues in other matches.

-- One player's approved payments that went to one match (oldest match first, the
-- same rule as match_payment_dates), with how each was paid.
create or replace function public.match_payments_for(p_team uuid, p_player uuid, p_match uuid)
returns table (ts timestamptz, method text, pay_app text)
language sql stable security definer set search_path = public as $$
  with dues as (
    select m.id as mid, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3
    having sum(s.amount_paise) > 0
  ),
  this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from dues d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise, p.method::text as method, p.pay_app,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
    from public.balances_for(p_team, p_player) b
  ),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select pays.ts, pays.method, pays.pay_app
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
  order by pays.ts
$$;
revoke execute on function public.match_payments_for(uuid, uuid, uuid) from public, anon, authenticated;

-- For the "Who owes what" list. Anyone who played, the captain, treasurer or admin.
create or replace function public.match_pay_details(p_match uuid)
returns table (player_id uuid, status text, amt bigint, paid bigint, paid_dates date[], methods text[], review_since timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status text; v_collector uuid; v_all boolean;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  v_all := public.is_admin() or public.is_manager(v_team);
  if not (v_all or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = public.me())) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  select a.player_id,
         case when a.player_id = v_collector then 'collector'
              when a.paid >= a.amt then 'paid'
              when a.paid_review >= a.amt then 'review'
              when a.paid > 0 then 'part'
              else 'unpaid' end,
         a.amt, a.paid,
         case when a.paid > 0 and a.player_id <> v_collector then
           (select coalesce(array_agg(distinct (f.ts at time zone 'Asia/Kolkata')::date order by (f.ts at time zone 'Asia/Kolkata')::date), '{}')
              from public.match_payments_for(v_team, a.player_id, p_match) f) end,
         case when v_all and a.paid > 0 and a.player_id <> v_collector then
           (select coalesce(array_agg(distinct coalesce(f.pay_app, f.method)), '{}')
              from public.match_payments_for(v_team, a.player_id, p_match) f) end,
         case when v_all and a.paid_review > a.paid then
           (select min(p.paid_at) from public.payments p
             where p.team_id = v_team and p.player_id = a.player_id and p.status = 'claimed' and p.direction = 'in') end
  from public.match_allocation(v_team) a
  where a.match_id = p_match;
end;
$$;
revoke execute on function public.match_pay_details(uuid) from public, anon;
grant execute on function public.match_pay_details(uuid) to authenticated;
