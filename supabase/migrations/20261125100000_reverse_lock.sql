-- Reverse freezes 3 weeks after the match (owner, 25 Nov 2026).
-- Captains and treasurers can reverse an approved payment until the LATER of:
--   * 3 weeks after the match it paid for was finalized (costs in, collecting started).
--     If one payment paid for several matches, the newest of them counts.
--   * 7 days after the payment was approved (so a late payment can still be checked).
-- A payment that paid for no match (an advance, a pay-back) uses its own approval date
-- in place of the match. After that only the admin can reverse.
-- "Not received" on a payment still In Review, and the 7-day Undo, are unchanged.
-- Safe to run again (replaces the first, 30-day version of this file).

-- When Reverse freezes for one payment (null: not an approved payment).
-- Which matches a payment paid for: the same oldest-match-first rule as
-- match_payment_dates (20261114230000_match_statements.sql).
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
    -- Dues already covered (by payments and by other credits, which count first).
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) into v_total
      from public.balances_for(v.team_id, v.player_id) b;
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

    with dues as (
      select m.id as mid, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
             m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
        from public.matches m
        join public.expenses e on e.match_id = m.id
        join public.expense_shares s on s.expense_id = e.id and s.player_id = v.player_id
       where m.team_id = v.team_id and m.status = 'finalized'
       group by m.id
      having sum(s.amount_paise) > 0
    ),
    slots as (
      select fin, sum(amt) over (order by match_date, created_at, mid) - amt as lo,
             sum(amt) over (order by match_date, created_at, mid) as hi
        from dues
    )
    select max(fin) into v_base from slots
     where slots.lo < v_hi and slots.hi > v_lo and v_lo < coalesce(v_total, 0);
  end if;

  return greatest(coalesce(v_base, v_at) + interval '21 days', v_at + interval '7 days');
end;
$$;
revoke execute on function public.payment_reverse_until(uuid) from public, anon, authenticated;

-- For the Payments screen: when Reverse freezes, for each approved payment in a team.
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
revoke execute on function public.team_reverse_until(uuid) from public, anon;
grant execute on function public.team_reverse_until(uuid) to authenticated;

-- Same function as before (20261123200000_notifications.sql) plus the freeze.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off'
     and now() >= public.payment_reverse_until(p_payment)
     and not public.is_admin() then
    raise exception 'Reversing is frozen for this payment (3 weeks after the match). Contact the admin if something''s wrong';
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         reject_kind = case when status = 'claimed' then 'not_received'
                            when coalesce(p_never_arrived, false) then 'never_arrived' else 'mistake' end,
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;
