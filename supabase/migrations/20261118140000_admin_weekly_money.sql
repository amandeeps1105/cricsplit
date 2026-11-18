-- =============================================================================
-- Admin overview chart (agreed 18 Nov 2026, Pavilion redesign)
--
-- admin_weekly_money(p_weeks): money per week across every team, oldest first,
-- weeks starting Monday in Indian time, including weeks with nothing.
--   collected_paise  approved payments in (no write-offs), counted the same way as
--                    "Collected" in admin_overview(), by the week they were paid
--   dues_paise       match costs that went live: finalized matches' costs, by the
--                    week the match was finalized
-- Read-only, admins only (same check as the other admin numbers).
-- =============================================================================

create function public.admin_weekly_money(p_weeks int default 12)
returns table (week date, collected_paise bigint, dues_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  v_weeks int := least(greatest(coalesce(p_weeks, 12), 2), 52);
  v_this date := date_trunc('week', (now() at time zone 'Asia/Kolkata'))::date;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    with weeks as (
      select (v_this - 7 * g)::date as week from generate_series(0, v_weeks - 1) g
    ), paid as (
      select date_trunc('week', p.paid_at at time zone 'Asia/Kolkata')::date as week, sum(p.amount_paise) as amt
        from public.payments p
       where p.status = 'confirmed' and p.direction = 'in' and p.method <> 'write_off'
         and p.paid_at >= (v_this - 7 * (v_weeks - 1))::timestamp at time zone 'Asia/Kolkata'
       group by 1
    ), dues as (
      select date_trunc('week', m.finalized_at at time zone 'Asia/Kolkata')::date as week, sum(e.amount_paise) as amt
        from public.matches m
        join public.expenses e on e.match_id = m.id
       where m.status = 'finalized' and m.finalized_at is not null
         and m.finalized_at >= (v_this - 7 * (v_weeks - 1))::timestamp at time zone 'Asia/Kolkata'
       group by 1
    )
    select w.week, coalesce(paid.amt, 0)::bigint, coalesce(dues.amt, 0)::bigint
      from weeks w
      left join paid on paid.week = w.week
      left join dues on dues.week = w.week
     order by w.week;
end;
$$;
revoke execute on function public.admin_weekly_money(int) from public, anon;
grant execute on function public.admin_weekly_money(int) to authenticated;
