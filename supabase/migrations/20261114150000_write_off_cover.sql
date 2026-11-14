-- =============================================================================
-- Who covers a write-off (agreed 14 Nov 2026)
--
-- When the captain writes off what a player owes, he now also chooses who covers
-- it, so the loss doesn't silently land on whoever paid the match costs upfront:
--   * one player who played the match(es) (the captain can pick himself), or
--   * the team: split equally among the others who played each match.
-- The covered amount is added to their dues as a separate cost on the same match
-- ("Covers X's written-off share"), paid on the written-off player's behalf.
-- Covering someone else's write-off never counts for or against anyone's Form.
-- =============================================================================

alter table public.expenses add column cover_for uuid;   -- the write-off this cost covers
alter table public.payments add column covered_by text check (covered_by in ('player', 'team'));
grant select (cover_for) on public.expenses to authenticated;
grant select (covered_by) on public.payments to authenticated;

-- A covered write-off is settled by the covering cost, so it isn't counted again.
create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off' and direction = 'in' and covered_by is null) as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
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
  from bal
$$;


-- Form ignores covering costs: not dues for those covering, not credits for the one covered.
create or replace view public.score_dues as
  select s.player_id, m.team_id, m.id as match_id, m.finalized_at, sum(s.amount_paise)::bigint as amount_paise
  from public.expense_shares s
  join public.expenses e on e.id = s.expense_id and e.cover_for is null
  join public.matches m on m.id = e.match_id and m.status = 'finalized'
  group by s.player_id, m.team_id, m.id, m.finalized_at
  having sum(s.amount_paise) > 0;

create or replace view public.score_credits as
  select e.paid_by as player_id, e.team_id, m.finalized_at as at, e.amount_paise
  from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
  where e.cover_for is null
  union all
  select player_id, team_id, paid_at,
         case direction when 'in' then amount_paise else -amount_paise end
  from public.payments where status = 'confirmed' and method <> 'write_off';

create or replace function public.refresh_pay_grade(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_player is null then return; end if;
  v := public.pay_grade_calc(
    (with d as (
       select team_id, match_id, finalized_at, amount_paise from public.score_dues where player_id = p_player
     ), f as (
       select team_id, sum(amount_paise) as amt, max(created_at) as at
       from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'forgive'
       group by team_id
     ), r as (
       select d.*, coalesce(f.amt, 0) as famt,
              case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end as elig,
              sum(case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end)
                over (partition by d.team_id order by d.finalized_at desc, d.match_id desc
                      rows between unbounded preceding and current row) as upto
       from d left join f on f.team_id = d.team_id
     ), left_over as (
       select team_id, match_id, finalized_at,
              amount_paise - least(elig, greatest(0, famt - (upto - elig))) as amount_paise
       from r
     )
     select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at,
                                                  'amount', amount_paise)), '[]')
     from left_over where amount_paise > 0),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player and e.cover_for is null
         union all
         select team_id, paid_at, case direction when 'in' then amount_paise else -amount_paise end, status = 'claimed'
         from public.payments
         where player_id = p_player and status in ('confirmed', 'claimed') and method <> 'write_off'
       ) c),
    (select coalesce(jsonb_agg(rejected_at order by rejected_at), '[]')
       from public.payments where player_id = p_player and not_received),
    now());
  update public.profiles
     set pay_grade = v->>'grade',
         pay_points = (v->>'points')::int,
         dues_count = (v->>'dues_count')::int,
         on_time_pct = (v->>'on_time_pct')::int,
         avg_days_to_pay = (v->>'avg_days')::numeric,
         score_updated_at = now()
   where id = p_player;
end;
$$;
revoke execute on function public.refresh_pay_grade(uuid) from public, anon, authenticated;

-- What's still unpaid, match by match (newest dues are the unpaid ones).
create function public.write_off_portions(p_team uuid, p_player uuid)
returns table (match_id uuid, left_paise bigint)
language sql stable security definer set search_path = public as $$
  select a.match_id, (a.amt - a.paid)::bigint
  from public.match_allocation(p_team) a
  where a.player_id = p_player and a.paid < a.amt
$$;
revoke execute on function public.write_off_portions(uuid, uuid) from public, anon, authenticated;

-- For the write-off form: players who played every match being written off.
create function public.write_off_cover_options(p_team uuid, p_player uuid)
returns table (player_id uuid, full_name text)
language plpgsql stable security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  select count(*) into v_n from public.write_off_portions(p_team, p_player);
  return query
    select pr.id, pr.full_name
    from public.match_participants mp
    join public.write_off_portions(p_team, p_player) w on w.match_id = mp.match_id
    join public.profiles pr on pr.id = mp.player_id
    where mp.player_id <> p_player
    group by pr.id, pr.full_name
    having count(*) = v_n and v_n > 0
    order by lower(pr.full_name);
end;
$$;
revoke execute on function public.write_off_cover_options(uuid, uuid) from public, anon;
grant execute on function public.write_off_cover_options(uuid, uuid) to authenticated;

drop function if exists public.write_off_dues(uuid, uuid, text, text);
create function public.write_off_dues(
  p_team uuid, p_player uuid, p_reason text, p_kind text default 'give_up',
  p_cover text default null, p_bearer uuid default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_balance bigint;
  v_payment uuid;
  v_name text;
  v_left bigint;
  v_cover bigint;
  v_exp uuid;
  w record;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if p_kind is null or p_kind not in ('forgive', 'give_up') then raise exception 'Choose Forgive or Give up'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  if p_cover is not null and p_cover not in ('player', 'team') then raise exception 'Choose who covers it'; end if;
  if p_cover = 'player' and p_bearer is null then raise exception 'Choose the player who covers it'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;

  if p_cover = 'player' and not exists (
       select 1 from public.write_off_cover_options(p_team, p_player) o where o.player_id = p_bearer) then
    raise exception 'That player didn''t play in every match being written off. Choose Share with the team instead';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by,
     write_off_kind, covered_by)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me(),
     p_kind, p_cover)
  returning id into v_payment;

  if p_cover is not null then
    select full_name into v_name from public.profiles where id = p_player;
    v_left := v_balance;
    for w in select x.match_id, x.left_paise,
                    row_number() over (order by m.match_date, m.created_at, x.match_id) as n,
                    count(*) over () as total
             from public.write_off_portions(p_team, p_player) x join public.matches m on m.id = x.match_id
             order by m.match_date, m.created_at, x.match_id loop
      exit when v_left <= 0;
      -- The last match also takes anything not tied to a match (rare).
      v_cover := case when w.n = w.total then v_left else least(w.left_paise, v_left) end;
      v_left := v_left - v_cover;
      insert into public.expenses
        (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by, cover_for)
      values
        (w.match_id, p_team, v_cover, 'other', left('Covers ' || v_name || '''s written-off share', 200), p_player,
         case when p_cover = 'player' then 'single'::public.split_type else 'selected'::public.split_type end,
         public.me(), v_payment)
      returning id into v_exp;
      if p_cover = 'player' then
        insert into public.expense_shares (expense_id, player_id) values (v_exp, p_bearer);
      else
        insert into public.expense_shares (expense_id, player_id)
        select v_exp, mp.player_id from public.match_participants mp
        where mp.match_id = w.match_id and mp.player_id <> p_player and not mp.waived;
        if not found then raise exception 'Nobody else played that match to share it with. Choose a player instead'; end if;
      end if;
      perform public.resplit_expense(v_exp);
    end loop;
    perform public.refresh_pay_grade(p_player);
  end if;

  perform public.refresh_hold(p_player);
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;
revoke execute on function public.write_off_dues(uuid, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.write_off_dues(uuid, uuid, text, text, text, uuid) to authenticated;

-- Marking a given-up debt paid after all also cancels any covering costs.
create or replace function public.settle_write_off(p_payment uuid, p_method public.payment_method) returns void
language plpgsql security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment for update;
  if not found or w.method <> 'write_off' or w.direction <> 'in' or w.write_off_kind <> 'give_up' or w.status <> 'confirmed' then
    raise exception 'That isn''t a given-up debt';
  end if;
  if not public.is_manager(w.team_id) then perform public.deny('Only the captain or treasurer can do this'); end if;
  if p_method not in ('upi', 'cash') then raise exception 'Choose UPI or cash'; end if;
  update public.payments
     set status = 'rejected', rejected_at = now(), rejected_reason = 'Paid after the write-off'
   where id = p_payment;
  -- Whoever covered it no longer owes it (anything they already paid comes back to them).
  delete from public.expenses where cover_for = p_payment;
  perform public.record_payment(w.team_id, w.player_id, w.amount_paise, 'in', p_method, now(), 'Paid after the write-off');
  perform public.refresh_hold(w.player_id);
end;
$$;
