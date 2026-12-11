-- =============================================================================
-- 11 Dec 2026 (owner): a player who paid a cost upfront showed a wrong "paid on" date for that match
-- (Ammy paid ₹40 for the ground, his share was ₹10; the match said "Paid 6 December · Cash", a
-- payment that was really for an older match).
--
-- Why: when the dates were worked out, money that wasn't a payment (his upfront) was counted
-- against his OLDEST match, which pushed his real payments one match later. What's right: what a
-- player paid upfront in a match covers his own share in that same match first. Only what's left
-- of his shares is matched with his payments, oldest match first, as before.
--
-- Two helpers carry the rule; every place that names "which match a payment paid for" uses them:
-- the match's Who owes what (dates, how paid, screenshots), the match PDF, "Your payments", the
-- Pay screen's note, and when Reverse freezes. What anyone owes, and match_allocation's
-- Paid / Part paid, don't change: only which payment is named for which match.
-- =============================================================================

-- A player's shares per finalized match, less what he paid upfront in that same match (only
-- what's still to be covered by payments or other credits; matches fully covered drop out).
create function public.player_match_dues(p_team uuid, p_player uuid)
returns table (mid uuid, opponent text, match_date date, created_at timestamptz, fin timestamptz, amt bigint)
language sql stable security definer set search_path = public as $$
  with sh as (
    select e.match_id, sum(s.amount_paise)::bigint as amt
      from public.expenses e join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
     group by 1
  ),
  up as (
    select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = p_player group by 1
  )
  select m.id, m.opponent::text, m.match_date, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at),
         (sh.amt - least(sh.amt, coalesce(up.amt, 0)))::bigint
    from sh
    join public.matches m on m.id = sh.match_id and m.team_id = p_team and m.status = 'finalized'
    left join up on up.match_id = m.id
   where sh.amt > 0 and sh.amt - least(sh.amt, coalesce(up.amt, 0)) > 0
$$;
revoke execute on function public.player_match_dues(uuid, uuid) from public, anon, authenticated;

-- How much of those shares is covered (by payments and other credits): everything covered,
-- less what his own upfront covered in the same matches.
create function public.player_covered_paise(p_team uuid, p_player uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select greatest(0,
    coalesce((select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) from public.balances_for(p_team, p_player) b), 0)
    - coalesce((
        select sum(least(sh.amt, coalesce(up.amt, 0)))
          from (select e.match_id, sum(s.amount_paise)::bigint as amt
                  from public.expenses e join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
                  join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
                 group by 1) sh
          left join (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = p_player group by 1) up
            on up.match_id = sh.match_id
         where sh.amt > 0), 0))::bigint
$$;
revoke execute on function public.player_covered_paise(uuid, uuid) from public, anon, authenticated;

-- The match PDF's dates.
create or replace function public.match_payment_dates(p_team uuid, p_player uuid, p_match uuid) returns date[]
language sql stable security definer set search_path = public as $$
  with this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from public.player_match_dues(p_team, p_player) d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (select public.player_covered_paise(p_team, p_player) as total),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select coalesce(array_agg(distinct (pays.ts at time zone 'Asia/Kolkata')::date order by (pays.ts at time zone 'Asia/Kolkata')::date), '{}')
  from pays, slot, other
  -- this payment's slice of money overlaps this match's slice of dues
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;

-- Who owes what: the payments that went to this match, with how each was paid.
create or replace function public.match_payments_for(p_team uuid, p_player uuid, p_match uuid)
returns table (ts timestamptz, method text, pay_app text)
language sql stable security definer set search_path = public as $$
  with this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from public.player_match_dues(p_team, p_player) d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise, p.method::text as method, p.pay_app,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (select public.player_covered_paise(p_team, p_player) as total),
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

-- The match screen's screenshots: the payments that went to this match.
create or replace function public.match_payment_ids_for(p_team uuid, p_player uuid, p_match uuid)
returns table (payment_id uuid, has_proof boolean)
language sql stable security definer set search_path = public as $$
  with this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from public.player_match_dues(p_team, p_player) d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select p.id, p.amount_paise, p.proof_path is not null and p.proof_deleted_at is null as has_proof,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (select public.player_covered_paise(p_team, p_player) as total),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select pays.id, pays.has_proof
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;

-- "Your payments": which match(es) each of my payments paid for.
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
    with slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v_team, v_me) d
    ),
    covered as (select public.player_covered_paise(v_team, v_me) as total),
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

-- The Pay screen's note: the matches I still owe for, with what's left on each.
create or replace function public.my_open_matches(p_team uuid)
returns table (opponent text, match_date date, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  return query
  with slots as (
    select d.opponent, d.match_date, d.created_at, d.mid,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
      from public.player_match_dues(p_team, v_me) d
  ),
  covered as (select public.player_covered_paise(p_team, v_me) as total),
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

-- When Reverse freezes for one payment: which matches it paid for, by the same rule.
create or replace function public.payment_reverse_until(p_payment uuid) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare
  v        public.payments;
  v_at     timestamptz;
  v_total  bigint;
  v_all    bigint;
  v_before bigint;
  v_lo     bigint;
  v_hi     bigint;
  v_base   timestamptz;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.status <> 'confirmed' or v.method = 'write_off' then return null; end if;
  v_at := coalesce(v.confirmed_at, v.paid_at);

  if v.direction = 'in' and v.method in ('upi', 'cash') then
    v_total := public.player_covered_paise(v.team_id, v.player_id);
    select coalesce(sum(p.amount_paise), 0) into v_all
      from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status = 'confirmed';
    select coalesce(sum(p.amount_paise), 0) into v_before
      from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
       and (coalesce(p.confirmed_at, p.paid_at), p.id) < (v_at, v.id);
    v_lo := greatest(0, coalesce(v_total, 0) - v_all) + v_before;
    v_hi := v_lo + v.amount_paise;

    with slots as (
      select d.fin, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v.team_id, v.player_id) d
    )
    select max(fin) into v_base from slots
     where slots.lo < v_hi and slots.hi > v_lo and v_lo < coalesce(v_total, 0);
  end if;

  return greatest(coalesce(v_base, v_at) + interval '21 days', v_at + interval '7 days');
end;
$$;
