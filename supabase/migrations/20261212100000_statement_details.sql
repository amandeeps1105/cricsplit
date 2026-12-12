-- =============================================================================
-- 12 Dec 2026 (owner): a clearer match PDF. admin_match_statement also returns, per player: what he
-- paid upfront in this match, what the team owed him for it and still owes, his pay-backs for this
-- match (date, cash/UPI, amount), and how each payment for it was made; and when the match was first
-- finalized (a waiver's date). Methods are display words ("UPI", "Cash"): never a UPI ID or UTR. Otherwise as 20261206100000.
-- =============================================================================

-- A player's pay-backs that settled this match: what the team owed him per match (upfront less
-- share there) in the order matches were first finalized; settled otherwise first, then pay-backs in
-- time order (the same rule as team_payment_matches). `part` = how much of the pay-back was for it.
create function public.match_paybacks_for(p_team uuid, p_player uuid, p_match uuid)
returns table (ts timestamptz, method text, part bigint)
language sql stable security definer set search_path = public as $$
  with surplus as (
    select m.id as mid, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
           (up.amt - coalesce(sh.amt, 0))::bigint as amt
      from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
             where e.paid_by = p_player group by 1) up
      join public.matches m on m.id = up.match_id and m.team_id = p_team and m.status = 'finalized'
      left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                   from public.expenses e join public.expense_shares s on s.expense_id = e.id
                  where s.player_id = p_player group by 1) sh on sh.match_id = up.match_id
     where up.amt - coalesce(sh.amt, 0) > 0
  ),
  slots as (
    select s.mid, sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
           sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
      from surplus s
  ),
  outs as (
    select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts, p.method::text as method
      from public.payments p
     where p.team_id = p_team and p.player_id = p_player and p.direction = 'out'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  paid as (select outs.*, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
  base as (
    select greatest(0, coalesce((select sum(amt) from surplus), 0)
                       - greatest(0, -coalesce((select b.balance_paise from public.balances_for(p_team, p_player) b), 0))
                       - coalesce((select sum(amount_paise) from outs), 0)) as other
  )
  select paid.ts, paid.method,
         (least(sl.hi, base.other + paid.cum) - greatest(sl.lo, base.other + paid.cum - paid.amount_paise))::bigint
    from paid cross join base
    join slots sl on sl.mid = p_match
   where sl.lo < base.other + paid.cum and sl.hi > base.other + paid.cum - paid.amount_paise
   order by paid.ts
$$;
revoke execute on function public.match_paybacks_for(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.admin_match_statement(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  v_team   public.teams;
  v_ref    text;
  v_token  text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  v_label  text;
  v_costs  jsonb;
  v_rows   jsonb;
  v_total  bigint;
  v_paid   bigint;
  v_count  int;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first. A draft can still change'; end if;
  select * into v_team from public.teams where id = m.team_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'category', e.category, 'description', e.description, 'amount_paise', e.amount_paise,
           'paid_by', coalesce(pb.full_name, 'Former player')) order by e.created_at, e.id), '[]'::jsonb),
         coalesce(sum(e.amount_paise), 0)
    into v_costs, v_total
  from public.expenses e left join public.profiles pb on pb.id = e.paid_by and pb.deleted_at is null
  where e.match_id = p_match;

  with sh as (
    select s.player_id, sum(s.amount_paise)::bigint as share
    from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = p_match group by 1
  ),
  people as (
    select mp.player_id, mp.waived, mp.waive_reason from public.match_participants mp where mp.match_id = p_match
    union
    select sh.player_id, false, null from sh where not exists (select 1 from public.match_participants mp
                                                               where mp.match_id = p_match and mp.player_id = sh.player_id)
  ),
  alloc as (select a.player_id, a.paid from public.match_allocation(m.team_id) a where a.match_id = p_match),
  up as (
    select e.paid_by as player_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.match_id = p_match group by 1
  ),
  owed as (select o.player_id, o.owed_paise from public.team_owed_back_by_match(m.team_id) o where o.match_id = p_match),
  lines as (
    select pp.player_id, coalesce(pr.full_name, 'Former player') as name, pp.waived, pp.waive_reason,
           coalesce(sh.share, 0) as share, coalesce(al.paid, 0) as paid,
           pp.player_id = coalesce(v_team.treasurer_id, v_team.captain_id) as collector,
           case when coalesce(al.paid, 0) > 0 then public.match_payment_dates(m.team_id, pp.player_id, p_match) else '{}'::date[] end as dates,
           coalesce(u.amt, 0) as upfront,
           coalesce(ow.owed_paise, 0) as owed_left,
           case when coalesce(al.paid, 0) > 0 then coalesce((select jsonb_agg(jsonb_build_object(
               'date', (x.ts at time zone 'Asia/Kolkata')::date, 'method', case when x.method = 'upi' then 'UPI' else 'Cash' end, 'app', x.pay_app) order by x.ts)
             from public.match_payments_for(m.team_id, pp.player_id, p_match) x), '[]'::jsonb) else '[]'::jsonb end as paid_how,
           coalesce((select jsonb_agg(jsonb_build_object('date', (b.ts at time zone 'Asia/Kolkata')::date, 'method', case when b.method = 'upi' then 'UPI' else 'Cash' end,
                                                          'amount_paise', b.part) order by b.ts)
             from public.match_paybacks_for(m.team_id, pp.player_id, p_match) b), '[]'::jsonb) as paid_back
    from people pp
    left join sh on sh.player_id = pp.player_id
    left join alloc al on al.player_id = pp.player_id
    left join up u on u.player_id = pp.player_id
    left join owed ow on ow.player_id = pp.player_id
    left join public.profiles pr on pr.id = pp.player_id and pr.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', r.name, 'waived', r.waived, 'waive_reason', r.waive_reason, 'share_paise', r.share,
           'notes', to_jsonb(public.waiver_notes(p_match, r.player_id)),
           'paid_paise', case when r.collector then r.share else r.paid end,
           'left_paise', case when r.collector then 0 else r.share - r.paid end,
           'collector', r.collector, 'paid_on', to_jsonb(r.dates),
           'upfront_paise', r.upfront, 'owed_paise', greatest(0, r.upfront - r.share), 'owed_left_paise', r.owed_left,
           'paid_how', r.paid_how, 'paid_back', r.paid_back) order by r.waived, lower(r.name)), '[]'::jsonb),
         coalesce(sum(case when r.collector then r.share else r.paid end), 0), count(*)
    into v_rows, v_paid, v_count
  from lines r;

  v_ref := 'CS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.match_statement_seq')::text, 5, '0');
  v_label := to_char(m.match_date, 'FMDD Mon YYYY') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), '');
  insert into public.match_statements (ref, token, match_id, team_id, issued_by, fingerprint, team_name, match_label,
                                       total_paise, players, collected_paise)
  values (v_ref, v_token, p_match, m.team_id, public.me(), public.match_fingerprint(p_match), v_team.name, v_label,
          v_total, v_count, v_paid);
  perform public.admin_log(m.team_id, 'admin_match_statement', 'matches', p_match, jsonb_build_object('ref', v_ref));

  return jsonb_build_object(
    'ref', v_ref, 'token', v_token, 'issued_at', now(),
    'team_name', v_team.name, 'match_date', m.match_date, 'opponent', m.opponent, 'venue', m.venue,
    'finalized_at', m.finalized_at, 'first_finalized_at', coalesce(m.first_finalized_at, m.finalized_at), 'match_label', v_label,
    'costs', v_costs, 'players', v_rows,
    'total_paise', v_total, 'collected_paise', v_paid, 'left_paise', v_total - v_paid);
end;
$$;
revoke execute on function public.admin_match_statement(uuid) from public, anon;
grant execute on function public.admin_match_statement(uuid) to authenticated;
