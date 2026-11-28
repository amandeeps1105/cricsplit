-- Paying by QR (owner, 28 Nov 2026).
-- On the first real match every UPI app refused CricSplit's "Make Payment" links to a personal
-- UPI ID ("You've exceeded the bank limit"): UPI apps no longer let another app start a payment
-- to a person. A QR code the player scans himself works (tested with ₹1 on PhonePe, Google Pay
-- and CRED). So:
--   1. The UTR is optional when a player says he paid by UPI (it is still checked when given).
--   2. When a match is finalized, each player who owes gets a WhatsApp message with his own QR
--      code (template cricsplit_match_due): data from match_due_message_data, logged as 'match_due'.

-- 1. Same as 20261127170000_payment_reference.sql, except the UTR may be left out.
create or replace function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method payment_method, p_app text, p_utr text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is not null and v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if v_utr is not null and exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by, pay_ref)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$function$;

-- 2. The new WhatsApp message in the log.
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due'));

-- Who gets the "match finalized, here's your QR" message, with what goes in it. For the captain
-- or treasurer who finalized (or the admin), right after finalize_match. Only players who have
-- logged in (and so accepted the Terms), who had a share in this match and still owe the team;
-- never the collector, and once per player and match. payee_upi is the collector's real UPI ID:
-- it goes only into the QR code, never on screen or in the message text.
create or replace function public.match_due_message_data(p_match uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, team_name text, opponent text,
               match_date date, share_paise bigint, owed_paise bigint, pay_ref text, payee_name text, payee_upi text)
language plpgsql stable security definer set search_path = public as $$
declare m public.matches; v_collector uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not (public.is_manager(m.team_id) or public.is_admin()) then perform public.deny('Not allowed'); end if;
  if m.status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = m.team_id;
  return query
  with shares as (
    select s.player_id as pid, sum(s.amount_paise)::bigint as amt
      from public.expenses e
      join public.expense_shares s on s.expense_id = e.id
     where e.match_id = p_match
     group by s.player_id
    having sum(s.amount_paise) > 0
  )
  select pr.id, m.team_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1), t.name, nullif(btrim(m.opponent), ''),
         m.match_date, sh.amt,
         greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(m.team_id, pr.id) b), 0))::bigint,
         public.pay_ref_for(m.team_id, pr.id),
         c.full_name, public.decrypt_upi(c.upi_enc)
    from shares sh
    join public.profiles pr on pr.id = sh.pid
    join public.teams t on t.id = m.team_id
    join public.profiles c on c.id = v_collector
   where pr.id <> v_collector
     and pr.phone is not null and pr.deleted_at is null
     and pr.auth_user_id is not null
     and c.upi_enc is not null
     and exists (select 1 from public.team_members tm where tm.team_id = m.team_id and tm.player_id = pr.id and tm.status = 'active')
     and greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(m.team_id, pr.id) b), 0)) > 0
     and not exists (select 1 from public.message_log l
                      where l.template = 'match_due' and l.match_id = p_match and l.player_id = pr.id and l.status = 'sent');
end;
$$;
revoke execute on function public.match_due_message_data(uuid) from public, anon;
grant execute on function public.match_due_message_data(uuid) to authenticated;
