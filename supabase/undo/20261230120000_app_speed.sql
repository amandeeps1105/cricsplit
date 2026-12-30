-- Undo of 20261230120000_app_speed.sql.
-- Puts back: the slower "which match was this payment for" and "until when can it be reversed" (same answers),
-- the player list and a match's "who paid" as they were, and removes app_screen().
-- Data lost: nothing.
-- App and website: work without it, so nothing to roll back first (the app goes back to asking for each piece by itself).
begin;

drop function if exists public.app_screen(text, uuid);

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

create or replace function public.team_reverse_until(p_team uuid)
returns table (payment_id uuid, reverse_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can see this');
  end if;
  return query
    select p.id, public.payment_reverse_until(p.id)
      from public.payments p
     where p.team_id = p_team and p.status = 'confirmed' and p.method <> 'write_off';
end;
$$;

create or replace function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int, whatsapp_ok boolean
)
language plpgsql stable security definer set search_path = public as $$
declare v_manager boolean := public.is_manager(p_team);
begin
  if not (public.is_member(p_team) or public.is_admin()) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or public.is_admin() or p.id in (t.captain_id, t.treasurer_id) or p.id = public.me()
                then p.upi_id end,
           case when v_manager or p.id = public.me() then p.phone
                when public.is_admin() then public.mask_phone(p.phone) end,
           p.player_types, p.pay_grade, p.dues_count,
           case when v_manager or public.is_admin() then p.whatsapp_unreachable_at is null end
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;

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

create or replace function public.match_proofs(p_match uuid)
returns table (player_id uuid, payment_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_me uuid := public.me();
begin
  select m.team_id into v_team from public.matches m where m.id = p_match and m.status = 'finalized';
  if v_team is null or v_me is null then return; end if;
  return query
    select mp.player_id, f.payment_id
      from public.match_participants mp
      cross join lateral public.match_payment_ids_for(v_team, mp.player_id, p_match) f
     where mp.match_id = p_match and f.has_proof
       and (mp.player_id = v_me or public.is_manager(v_team));
end;
$$;

commit;
