-- =============================================================================
-- Supabase refuses DELETE or UPDATE without a WHERE clause in requests from
-- the app ("DELETE requires a WHERE clause"), even inside functions. Three
-- statements did that: clearing the temporary list in save_expense (Add a
-- cost) and two in pay_grade_calc (the Form calculation). Same functions,
-- with an explicit "where true".
--
-- Also: when a bill doesn't divide exactly, the leftover rupee or two now goes
-- to the captain (was the treasurer), else whoever paid the bill. Draft
-- matches are re-split now; finalized ones keep their amounts.
-- =============================================================================

create or replace function public.save_expense(
  p_expense uuid, p_match uuid, p_amount_paise bigint, p_category public.expense_category,
  p_description text, p_paid_by uuid, p_split_type public.split_type, p_sharers jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_team  uuid := public.assert_manager_of_match(p_match);
  v_id    uuid := p_expense;
  v_count int;
  v_parts int;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be more than zero'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and player_id = p_paid_by) then
    raise exception 'The person who paid must be in the team';
  end if;

  create temp table if not exists _sharers (
    player_id uuid, adjustment public.share_adjustment, fixed_paise bigint, reason text
  ) on commit drop;
  delete from _sharers where true;
  insert into _sharers
    select (x ->> 'player_id')::uuid,
           coalesce(nullif(x ->> 'adjustment', ''), 'none')::public.share_adjustment,
           (x ->> 'fixed_paise')::bigint,
           nullif(btrim(x ->> 'reason'), '')
    from jsonb_array_elements(coalesce(p_sharers, '[]'::jsonb)) as x;

  select count(*), count(distinct player_id) into v_count, v_parts from _sharers;
  if v_count <> v_parts then raise exception 'A player appears twice in this expense'; end if;
  if exists (select 1 from _sharers s where not exists (
    select 1 from public.match_participants where match_id = p_match and player_id = s.player_id)) then
    raise exception 'Only players marked as playing can share an expense';
  end if;
  if p_split_type <> 'all' and v_count = 0 then raise exception 'Pick at least one player for this expense'; end if;
  if p_split_type = 'single' and v_count <> 1 then
    raise exception 'A single-player expense needs exactly one player';
  end if;
  if exists (select 1 from _sharers where adjustment = 'fixed' and (fixed_paise is null or fixed_paise < 0)) then
    raise exception 'A reduced fee must be zero or more';
  end if;

  if v_id is null then
    insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by)
    values (p_match, v_team, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type, public.me())
    returning id into v_id;
  else
    update public.expenses
       set amount_paise = p_amount_paise, category = p_category, description = nullif(btrim(p_description), ''),
           paid_by = p_paid_by, split_type = p_split_type, updated_at = now()
     where id = v_id and match_id = p_match;
    if not found then raise exception 'Expense not found in this match'; end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, player_id, adjustment, fixed_paise, adjustment_reason)
  select v_id, player_id, adjustment,
         case when adjustment = 'fixed' then fixed_paise end,
         case when adjustment <> 'none' then reason end
  from _sharers;
  perform public.resplit_expense(v_id);
  update public.matches set updated_at = now() where id = p_match;

  -- Log reductions and waivers with the reason, so everyone can see who changed what.
  if exists (select 1 from _sharers where adjustment <> 'none') then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    select v_team, public.me(), 'adjust_shares', 'expenses', v_id,
           jsonb_agg(jsonb_build_object('player_id', player_id, 'adjustment', adjustment,
                                        'fixed_paise', fixed_paise, 'reason', reason))
    from _sharers where adjustment <> 'none';
  end if;
  return v_id;
end;
$$;

create or replace function public.pay_grade_calc(p_dues jsonb, p_credits jsonb, p_marks jsonb, p_now timestamptz)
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
  delete from pg_resolved where true;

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
    when days <= 14 then 0.35 when days <= 30 then 0.1 else 0 end
  where true;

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

create or replace function public.resplit_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e           record;
  v_sharers   jsonb;
begin
  select ex.id, ex.match_id, ex.amount_paise, ex.paid_by, ex.split_type, t.captain_id
    into e
  from public.expenses ex join public.teams t on t.id = ex.team_id
  where ex.id = p_expense;
  if e.id is null then raise exception 'Expense not found'; end if;

  if e.split_type = 'all' then
    -- "Everyone" means everyone currently marked as playing.
    delete from public.expense_shares s
     where s.expense_id = p_expense
       and not exists (select 1 from public.match_participants mp
                       where mp.match_id = e.match_id and mp.player_id = s.player_id);
    insert into public.expense_shares (expense_id, player_id)
    select p_expense, mp.player_id from public.match_participants mp where mp.match_id = e.match_id
    on conflict do nothing;
  end if;

  select jsonb_agg(jsonb_build_object(
           'player_id', s.player_id,
           'mode', case
             when s.adjustment = 'fixed'  then 'fixed'
             when s.adjustment = 'waived' then 'waived'
             when s.adjustment = 'none' and mp.waived and e.split_type <> 'single' then 'waived'
             else 'normal' end,
           'fixed_paise', s.fixed_paise))
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.captain_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

-- Re-split draft matches so they follow the new rule.
do $$
declare v uuid;
begin
  for v in select id from public.matches where status = 'draft' loop
    perform public.resplit_match(v);
  end loop;
end $$;
