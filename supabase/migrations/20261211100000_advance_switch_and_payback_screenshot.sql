-- =============================================================================
-- 11 Dec 2026 (owner):
--  1. Admin switch "advance_open" (Admin → App switches): may a player pay more than he
--     owes (kept as credit for his next matches)? OFF by default. While off, the database
--     refuses a captain's recorded payment, or a player's "I've paid", that is more than the
--     player owes right now (money already In Review counts as paid). Pay-backs, refunds
--     and credits players already have are not affected.
--  2. Paying a player back by UPI (record_payment, money out): the screenshot is required,
--     because it is sent to the player on WhatsApp. Cash needs none.
--  3. recorded_payment_message_data(): what the WhatsApp message after a recorded payment
--     needs, including which matches the money cleared (oldest unpaid match first, the same
--     rule as everywhere else).
--  4. message_log: the three new WhatsApp templates.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. The switch
alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open'));
insert into public.app_settings (key, on_value) values ('advance_open', false) on conflict (key) do nothing;

-- Is paying in advance allowed? (A missing row counts as off.) Anyone signed in may ask.
create function public.advance_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'advance_open'), false)
$$;
revoke execute on function public.advance_allowed() from public, anon;
grant execute on function public.advance_allowed() to authenticated;

-- The guard, used by record_payment (money in) and claim_payment. While the switch is off,
-- the amount may not be more than what the player owes now, less what's already In Review.
-- Locks the player's team row so two payments at once can't both slip past it.
create function public.check_advance(p_team uuid, p_player uuid, p_amount bigint, p_own boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bal bigint;
  v_pending bigint;
  v_left bigint;
  v_first text;
begin
  if public.advance_allowed() then return; end if;
  perform 1 from public.team_members where team_id = p_team and player_id = p_player for update;
  select greatest(0, b.balance_paise), b.pending_claims_paise into v_bal, v_pending
    from public.balances_for(p_team, p_player) b;
  v_bal := coalesce(v_bal, 0);
  v_pending := coalesce(v_pending, 0);
  v_left := greatest(0, v_bal - v_pending);
  if p_amount <= v_left then return; end if;
  if p_own then
    if v_left = 0 and v_pending > 0 then
      raise exception 'What you owe is already In Review, and paying in advance is switched off';
    elsif v_left = 0 then
      raise exception 'You don''t owe anything right now, and paying in advance is switched off';
    end if;
    raise exception 'You owe % right now. Paying in advance is switched off, so pay % or less',
      public.notif_rupees(v_left), public.notif_rupees(v_left);
  end if;
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'This player') into v_first
    from public.profiles where id = p_player;
  if v_left = 0 and v_pending > 0 then
    raise exception '% has already sent what they owe and it''s In Review. Approve that payment instead. Advance payments are switched off', v_first;
  elsif v_left = 0 then
    raise exception '% doesn''t owe anything right now. Advance payments are switched off', v_first;
  end if;
  raise exception '% owes %. Advance payments are switched off, so record % or less',
    v_first, public.notif_rupees(v_left), public.notif_rupees(v_left);
end;
$$;
-- Internal: only the payment functions call it.
revoke execute on function public.check_advance(uuid, uuid, bigint, boolean) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Record a payment / Pay players back: the advance guard (money in) and the required
--    screenshot for a UPI pay-back (money out). Otherwise as 20261205110000.
create or replace function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null, p_proof text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  if p_method <> 'upi' then v_proof := null; end if;
  if p_direction = 'out' and p_method = 'upi' and v_proof is null then
    raise exception 'Add the screenshot of the UPI payment you sent';
  end if;
  if p_direction = 'in' then perform public.check_advance(p_team, p_player, p_amount_paise, false); end if;
  if v_proof is not null then v_hash := public.take_payment_proof_for(v_proof, p_team, p_player, v_me); end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by,
     proof_path, proof_hash, proof_added_at)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me,
     v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;

-- The player's "I've paid": the advance guard. Otherwise as 20261205100000.
create or replace function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text,
                                                p_utr text, p_proof text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  perform public.check_advance(p_team, v_me, p_amount_paise, true);
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is not null and v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if v_proof is null and v_utr is null then
      raise exception 'Add your payment screenshot, or the UTR if you can''t';
    end if;
    if v_utr is not null and exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
    if v_proof is not null then v_hash := public.take_payment_proof(v_proof, p_team, v_me); end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
    v_proof := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by,
     pay_ref, proof_path, proof_hash, proof_added_at)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end,
          v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. What the WhatsApp message after a recorded payment needs. Only for the captain or
--    treasurer who recorded it, within 10 minutes; empty for anything else (a player's own
--    claim, a write-off, a deleted player). For money in: what's left to pay and the matches
--    this money cleared (the same oldest-match-first rule as match_allocation). For money
--    out: what the team still owes the player, and the screenshot's file name.
create function public.recorded_payment_message_data(p_payment uuid)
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
             '[]'::jsonb) else '[]'::jsonb end
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and p.deleted_at is null;
end;
$$;
revoke execute on function public.recorded_payment_message_data(uuid) from public, anon;
grant execute on function public.recorded_payment_message_data(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. The new WhatsApp templates in the message log.
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot'));
