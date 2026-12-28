-- =============================================================================
-- 28 Dec 2026 (owner): the sums behind Home, Dues and Payments stay fast as CricSplit grows. No amount changes.
--  * balances_for(): it added up every team in the app, then kept the one asked for. Now it reads only that team's (or that
--    player's) costs, payments and hand-overs. Same formula, same answers; with 300 teams, 39 s became 0.7 s.
--    plan_cache_mode: Postgres plans it for the team actually asked for, so it can use the team's index.
--  * "materialized": one sum that is the same for every match was worked out again for each match; now once.
-- Changes no table, no data, no permission, and nothing about who can see what.
-- =============================================================================
begin;

create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
begin
  return query
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    where (p_team is null or e.team_id = p_team) and (p_player is null or s.player_id = p_player)
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    where (p_team is null or e.team_id = p_team) and (p_player is null or e.paid_by = p_player)
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off' and direction = 'in' and covered_by is null) as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments
    where (p_team is null or team_id = p_team) and (p_player is null or player_id = p_player)
    group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
        and (p_team is null or team_id = p_team) and (p_player is null or handled_by = p_player)
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      where (p_team is null or team_id = p_team) and (p_player is null or to_player = p_player)
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
      where (p_team is null or team_id = p_team) and (p_player is null or from_player = p_player)
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal;
end;
$$;

create or replace function public.team_payment_matches(p_team uuid)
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
    base as materialized (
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
    base as materialized (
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
    base as materialized (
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
  done as materialized (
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

-- Only where 20261227120000_report_matches.sql has been run (Live gets that one with the new look): it brings its own copy.
do $do$
begin
  if to_regprocedure('public.payment_match_ids(uuid)') is null then return; end if;
  execute $fn$
create or replace function public.payment_match_ids(p_payment uuid) returns setof uuid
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
    base as materialized (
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
  base as materialized (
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
$fn$;
end;
$do$;

commit;
