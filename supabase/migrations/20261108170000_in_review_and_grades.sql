-- =============================================================================
-- "In Review" payments and Pay Grade calculation
--  * A player says "I've paid": picks the app (or cash) and, for UPI, enters
--    the 12-digit UTR. The time is locked and the payment is In Review until
--    the captain or treasurer approves it or marks it "Not received".
--  * The same UTR can't be used twice (unless the earlier one was rejected).
--  * "Not received" on a player's own claim leaves a late mark on his grade.
--  * Grades are calculated in the database (mirrors src/lib/money/payScore.ts),
--    from the first match, whenever a payment or finalized match changes, and
--    every night (unpaid dues get later as days pass).
-- =============================================================================

alter table public.payments
  add column pay_app text check (pay_app in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi')),
  add column claimed_by_player boolean not null default false,
  add column not_received boolean not null default false,
  add column rejected_at timestamptz;

-- Old claims (before this migration) were all made by players.
update public.payments set claimed_by_player = true where status = 'claimed' or (created_by = player_id and confirmed_by is distinct from player_id);

create unique index payments_utr_once on public.payments (upper(utr)) where utr is not null and status <> 'rejected';
create index payments_not_received on public.payments (player_id) where not_received;

-- ---------------------------------------------------------------------------
-- Player says "I've paid"
-- ---------------------------------------------------------------------------
drop function public.claim_payment(uuid, bigint, text);

create function public.claim_payment(
  p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text, p_utr text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;

-- Rejects a payment In Review ("Not received"), or reverses a confirmed
-- payment entered by mistake. Only a player's own claim that was never
-- received leaves a late mark.
drop function public.reject_payment(uuid, text);

create function public.reject_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments
     set not_received = (status = 'claimed' and claimed_by_player),
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pay Grade. pay_grade_calc is the pure calculation (tested against the
-- app's TypeScript on thousands of random cases); refresh_pay_grade feeds it
-- one player's data and saves the result.
--   p_dues:    [{team, match, at, amount}]   finalized matches with a share > 0
--   p_credits: [{team, at, amount, review}]  upfront spends, payments in (+),
--                                            refunds (-); review = In Review
--   p_marks:   [at, ...]                     "Not received" times
-- ---------------------------------------------------------------------------
create function public.pay_grade_calc(p_dues jsonb, p_credits jsonb, p_marks jsonb, p_now timestamptz)
returns jsonb
language plpgsql volatile set search_path = public as $$
declare
  r record;
  v_i int := 0;
  v_weighted float8 := 0;
  v_weights float8 := 0;
  v_w float8;
  v_never_late boolean := true;
  v_count int;
  v_paid int;
  v_decided int;
  v_on_time int;
  v_sum_days bigint;
  v_avg float8;
begin
  create temp table if not exists pg_resolved (
    at timestamptz, unpaid boolean, in_review boolean, days int, points float8
  ) on commit drop;
  delete from pg_resolved;

  insert into pg_resolved
  with d as (
    select x->>'team' as team, x->>'match' as match, (x->>'at')::timestamptz as at, (x->>'amount')::bigint as amount
    from jsonb_array_elements(coalesce(p_dues, '[]')) x
    where (x->>'amount')::bigint > 0
  ), dc as (
    select d.*, sum(amount) over (partition by team order by at, match rows unbounded preceding) as cum
    from d
  ), c as (
    select x->>'team' as team, (x->>'at')::timestamptz as at, (x->>'amount')::bigint as amount,
           coalesce((x->>'review')::boolean, false) as review, ord
    from jsonb_array_elements(coalesce(p_credits, '[]')) with ordinality as t(x, ord)
  ), tl as (
    select team, at, review,
           sum(amount) over (partition by team order by at, ord rows unbounded preceding) as total_all,
           sum(case when review then 0 else amount end) over (partition by team order by at, ord rows unbounded preceding) as total_ok
    from c
  ), res as (
    select dc.at as due_at,
           (select min(tl.at) from tl where tl.team = dc.team and not tl.review and tl.total_ok >= dc.cum) as covered,
           exists (select 1 from tl where tl.team = dc.team and tl.total_all >= dc.cum) as any_cover
    from dc
  ), res2 as (
    select due_at,
           case when covered is null then null else greatest(covered, due_at) end as paid_at,
           covered is null and any_cover as in_review
    from res
  )
  select due_at, paid_at is null, in_review,
         greatest(0, floor(extract(epoch from (coalesce(paid_at, p_now) - due_at)) / 86400))::int,
         0
  from res2;

  update pg_resolved set points = case
    when days <= 1 then 1 when days <= 3 then 0.85 when days <= 7 then 0.65
    when days <= 14 then 0.35 when days <= 30 then 0.1 else 0 end;

  select count(*), count(*) filter (where not unpaid),
         count(*) filter (where not unpaid or days > 3),
         count(*) filter (where not unpaid and days <= 3),
         coalesce(sum(days) filter (where not unpaid), 0)
    into v_count, v_paid, v_decided, v_on_time, v_sum_days
  from pg_resolved where not in_review;

  if v_count < 1 then
    return jsonb_build_object('grade', null, 'points', null, 'dues_count', v_count,
      'on_time_pct', case when v_decided > 0 then floor(100.0 * v_on_time / v_decided + 0.5)::int end,
      'avg_days', case when v_paid > 0 then floor(10.0 * v_sum_days / v_paid + 0.5) / 10 end);
  end if;

  for r in
    select * from (
      select at, unpaid, days > 3 as late, points from pg_resolved where not in_review
      union all
      select m::text::timestamptz, false, true, 0::float8
      from jsonb_array_elements_text(coalesce(p_marks, '[]')) m
    ) items
    order by at desc
  loop
    if v_i >= 20 and not r.unpaid then
      v_i := v_i + 1;
      continue;
    end if;
    if r.late then v_never_late := false; end if;
    v_w := case when r.unpaid then 1 else power(0.9::float8, v_i) end;
    v_weighted := v_weighted + v_w * r.points;
    v_weights := v_weights + v_w;
    v_i := v_i + 1;
  end loop;

  v_avg := v_weighted / v_weights;
  return jsonb_build_object(
    'grade', case when v_never_late then 'A+' when v_avg >= 0.8 then 'A' when v_avg >= 0.6 then 'B'
                  when v_avg >= 0.4 then 'C' when v_avg >= 0.2 then 'D' else 'E' end,
    'points', floor(100 * v_avg + 0.5)::int,
    'dues_count', v_count,
    'on_time_pct', case when v_decided > 0 then floor(100.0 * v_on_time / v_decided + 0.5)::int end,
    'avg_days', case when v_paid > 0 then floor(10.0 * v_sum_days / v_paid + 0.5) / 10 end);
end;
$$;

create function public.refresh_pay_grade(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_player is null then return; end if;
  v := public.pay_grade_calc(
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at, 'amount', amount_paise)), '[]')
       from public.score_dues where player_id = p_player),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player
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

create function public.refresh_all_pay_grades() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select distinct player_id from public.score_dues
           union select distinct player_id from public.payments where not_received
  loop
    perform public.refresh_pay_grade(r.player_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Recalculate whenever something that feeds the grade changes.
create function public.pay_grade_on_payment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_pay_grade(coalesce(new.player_id, old.player_id));
  return null;
end;
$$;

create function public.pay_grade_on_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.finalized_at is not distinct from old.finalized_at then
    return null;
  end if;
  for r in
    select s.player_id from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = coalesce(new.id, old.id)
    union
    select e.paid_by from public.expenses e where e.match_id = coalesce(new.id, old.id)
  loop
    perform public.refresh_pay_grade(r.player_id);
  end loop;
  return null;
end;
$$;

-- Shares or upfront spends edited on an already finalized match.
create function public.pay_grade_on_share() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_finalized boolean;
begin
  select m.status = 'finalized' into v_finalized
  from public.expenses e join public.matches m on m.id = e.match_id
  where e.id = coalesce(new.expense_id, old.expense_id);
  if v_finalized then perform public.refresh_pay_grade(coalesce(new.player_id, old.player_id)); end if;
  return null;
end;
$$;

create function public.pay_grade_on_expense() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_finalized boolean;
begin
  select status = 'finalized' into v_finalized from public.matches where id = coalesce(new.match_id, old.match_id);
  if v_finalized then
    perform public.refresh_pay_grade(old.paid_by);
    if tg_op <> 'DELETE' and new.paid_by is distinct from old.paid_by then perform public.refresh_pay_grade(new.paid_by); end if;
    if tg_op = 'INSERT' then perform public.refresh_pay_grade(new.paid_by); end if;
  end if;
  return null;
end;
$$;

create trigger pay_grade_payments after insert or update or delete on public.payments
  for each row execute function public.pay_grade_on_payment();
create trigger pay_grade_matches after update or delete on public.matches
  for each row execute function public.pay_grade_on_match();
create trigger pay_grade_shares after insert or update or delete on public.expense_shares
  for each row execute function public.pay_grade_on_share();
create trigger pay_grade_expenses after insert or update or delete on public.expenses
  for each row execute function public.pay_grade_on_expense();

-- Permissions: players call claim/reject through the app; the grade helpers
-- are internal only.
revoke execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text) from public, anon;
revoke execute on function public.reject_payment(uuid, text) from public, anon;
grant execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text) to authenticated;
grant execute on function public.reject_payment(uuid, text) to authenticated;
revoke execute on function public.pay_grade_calc(jsonb, jsonb, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.refresh_pay_grade(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_all_pay_grades() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_payment() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_match() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_share() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_expense() from public, anon, authenticated;
grant select (pay_app, claimed_by_player, not_received, rejected_at) on public.payments to authenticated;

-- Nightly refresh at 03:00 India time (21:30 UTC), using Supabase's pg_cron.
-- If pg_cron isn't available the rest still works; grades then refresh only
-- when payments or matches change.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-pay-grades';
  perform cron.schedule('cricsplit-pay-grades', '30 21 * * *', 'select public.refresh_all_pay_grades()');
exception when others then
  raise notice 'Nightly grade refresh not scheduled (pg_cron unavailable): %', sqlerrm;
end $$;

-- Work out everyone's grade now.
select public.refresh_all_pay_grades();
