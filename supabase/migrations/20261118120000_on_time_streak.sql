-- =============================================================================
-- On-time streak (agreed 18 Nov 2026, with the Pavilion redesign)
--
-- "7 on time in a row" on the player's Form card: how many of their latest
-- match dues in a row were paid within 3 days of the match being finalized,
-- the same "on time" that Form uses (ON_TIME_DAYS in src/lib/money/payScore.ts).
--
-- Read-only. It reuses Form's own calculation (pay_grade_calc) on the same
-- inputs that refresh_pay_grade uses, and changes nothing: no money, no grades.
--   Newest first: a due still inside its 3 days (unpaid) or In Review is skipped
--   (not decided yet); the first late or overdue due, or a payment marked
--   "Not received", ends the streak.
-- Each player sees only their own streak.
-- =============================================================================

-- The three inputs Form is worked out from, for one player. Same queries as
-- refresh_pay_grade (20261114150000_write_off_cover.sql); a database test checks
-- that the grade worked out from these matches every stored grade.
create function public.pay_grade_inputs(p_player uuid, out dues jsonb, out credits jsonb, out marks jsonb)
language sql stable security definer set search_path = public as $$
  select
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
       from public.payments where player_id = p_player and not_received)
$$;
revoke execute on function public.pay_grade_inputs(uuid) from public, anon, authenticated;

-- The streak from Form's inputs (pure calculation, like pay_grade_calc; tested directly).
create function public.on_time_streak_calc(p_dues jsonb, p_credits jsonb, p_marks jsonb, p_now timestamptz) returns int
language plpgsql volatile set search_path = public as $$
declare
  v_streak int := 0;
  r record;
begin
  -- Fills the session's temporary pg_resolved table (one row per due); nothing else is written.
  perform public.pay_grade_calc(p_dues, p_credits, p_marks, p_now);
  -- A payment marked "Not received" is a late mark, as in Form, so it ends the streak too.
  for r in
    select * from (
      select at, unpaid, in_review, days > 3 as late from pg_resolved
      union all
      select m::text::timestamptz, false, false, true
      from jsonb_array_elements_text(coalesce(p_marks, '[]')) m
    ) items
    order by at desc
  loop
    if r.in_review or (r.unpaid and not r.late) then continue; end if;
    exit when r.unpaid or r.late;
    v_streak := v_streak + 1;
  end loop;
  return v_streak;
end;
$$;
revoke execute on function public.on_time_streak_calc(jsonb, jsonb, jsonb, timestamptz) from public, anon, authenticated;

-- The signed-in player's current run of on-time payments (0 if none, null if not signed in).
create function public.my_on_time_streak() returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_in record;
begin
  if v_me is null then return null; end if;
  select * into v_in from public.pay_grade_inputs(v_me);
  return public.on_time_streak_calc(v_in.dues, v_in.credits, v_in.marks, now());
end;
$$;
revoke execute on function public.my_on_time_streak() from public, anon;
grant execute on function public.my_on_time_streak() to authenticated;
