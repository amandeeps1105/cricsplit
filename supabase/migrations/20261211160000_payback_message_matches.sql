-- =============================================================================
-- 11 Dec 2026 (owner): the approved cricsplit_money_sent names the match(es) a pay-back is for
-- ("… paid you {{4}} by {{5}} as team owed you for {{6}}"). recorded_payment_message_data now also
-- lists, for money out, the matches this pay-back settles (what the team owed per match = upfront
-- less share there; paid back oldest match first). Otherwise as 20261211100000.
-- =============================================================================
create or replace function public.recorded_payment_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, recorder_name text, team_name text,
               direction text, method text, amount_paise bigint, left_paise bigint, owed_back_paise bigint,
               proof_path text, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  w public.payments;
  v_owed bigint;
  v_bal bigint;
  v_pending bigint;
  v_after bigint;
  v_before bigint;
begin
  select * into w from public.payments where id = p_payment;
  if not found or w.created_by is distinct from public.me() or not public.is_manager(w.team_id) then
    perform public.deny('Only the captain or treasurer who recorded it can do this');
  end if;
  if w.status <> 'confirmed' or w.claimed_by_player or w.method not in ('upi', 'cash')
     or w.created_at < now() - interval '10 minutes' then
    return;
  end if;
  select coalesce(b.owed_paise, 0), coalesce(b.balance_paise, 0), coalesce(b.pending_claims_paise, 0)
    into v_owed, v_bal, v_pending
    from public.balances_for(w.team_id, w.player_id) b;
  -- How much of his match shares is covered, now and just before this payment.
  v_after := v_owed - greatest(0, v_bal);
  v_before := v_owed - greatest(0, v_bal + w.amount_paise);
  return query
    with shares as (
      select m.id as mid, m.match_date, m.created_at, m.opponent, sum(s.amount_paise)::bigint as amt
      from public.matches m
      join public.expenses e on e.match_id = m.id
      join public.expense_shares s on s.expense_id = e.id
      where m.team_id = w.team_id and m.status = 'finalized' and s.player_id = w.player_id
      group by 1, 2, 3, 4
      having sum(s.amount_paise) > 0
    ),
    run as (
      select sh.*, sum(sh.amt) over (order by sh.match_date, sh.created_at, sh.mid
                                     rows between unbounded preceding and current row) as upto
      from shares sh
    )
    select w.player_id, w.team_id, p.phone,
           split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1),
           t.name, w.direction::text, w.method::text, w.amount_paise,
           greatest(0, v_bal - v_pending)::bigint,
           greatest(0, -v_bal)::bigint,
           case when w.proof_deleted_at is null then w.proof_path end,
           case when w.direction = 'in' then coalesce(
             (select jsonb_agg(jsonb_build_object('match_date', r.match_date, 'opponent', r.opponent)
                               order by r.match_date, r.created_at, r.mid)
                from run r where r.upto - r.amt < v_after and r.upto > v_before),
             '[]'::jsonb) else coalesce(
             -- Money out: the matches this pay-back settles. What the team owed per match (upfront less
             -- share there); everything paid back so far comes off the oldest match first.
             (select jsonb_agg(jsonb_build_object('match_date', x.match_date, 'opponent', x.opponent)
                               order by x.match_date, x.created_at, x.mid)
                from (select s.*, sum(s.amt) over (order by s.match_date, s.created_at, s.mid
                                                  rows between unbounded preceding and current row) as upto,
                             sum(s.amt) over () as total
                        from (select m.id as mid, m.match_date, m.created_at, m.opponent::text as opponent,
                                     (up.amt - coalesce(sh.amt, 0))::bigint as amt
                                from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
                                       where e.paid_by = w.player_id group by 1) up
                                join public.matches m on m.id = up.match_id and m.team_id = w.team_id and m.status = 'finalized'
                                left join (select e.match_id, sum(s2.amount_paise)::bigint as amt
                                             from public.expenses e join public.expense_shares s2 on s2.expense_id = e.id
                                            where s2.player_id = w.player_id group by 1) sh on sh.match_id = up.match_id
                               where up.amt - coalesce(sh.amt, 0) > 0) s) x
               where x.upto > greatest(0, x.total - greatest(0, -v_bal) - w.amount_paise)
                 and x.upto - x.amt < greatest(0, x.total - greatest(0, -v_bal))),
             '[]'::jsonb) end
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and p.deleted_at is null;
end;
$$;
