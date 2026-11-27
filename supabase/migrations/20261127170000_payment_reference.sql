-- Payment reference (owner, 27 Nov 2026; idea from the upi-gateway repo).
-- Every payment a player makes to his team's collector gets a short reference such as
-- "CS-7K2Q9A". The Pay screen puts it in the UPI payment note, so the treasurer can spot
-- it in his bank or UPI app, and the payment row keeps it so the In Review card can say
-- what to look for. Later it can be used to match payments automatically.
--
-- The reference is worked out, not stored in advance: it depends on the team, the
-- player and how many payments he has submitted there. So it stays the same while he
-- pays (even if the Pay screen reloads after the UPI app) and changes once he submits.
-- It is a label, not a secret.

alter table public.payments add column if not exists pay_ref text;
alter table public.payments drop constraint if exists payments_pay_ref_format;
alter table public.payments add constraint payments_pay_ref_format
  check (pay_ref is null or pay_ref ~ '^CS-[0-9A-F]{6}$');
grant select (pay_ref) on public.payments to authenticated;

-- The reference for the next payment this player submits in this team.
create or replace function public.pay_ref_for(p_team uuid, p_player uuid)
returns text
language sql stable security definer set search_path = public as $$
  select 'CS-' || upper(substr(md5(
    p_team::text || ':' || p_player::text || ':' ||
    (select count(*) from public.payments p
      where p.team_id = p_team and p.player_id = p_player and p.claimed_by_player)::text
  ), 1, 6));
$$;
revoke execute on function public.pay_ref_for(uuid, uuid) from public, anon, authenticated;

-- For the Pay screen: my next reference in a team I'm in (null otherwise).
create or replace function public.my_pay_ref(p_team uuid)
returns text
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null or not public.is_member(p_team) then return null; end if;
  return public.pay_ref_for(p_team, v_me);
end;
$$;
revoke execute on function public.my_pay_ref(uuid) from public, anon;
grant execute on function public.my_pay_ref(uuid) to authenticated;

-- Same as before (20261127090000_account_standing.sql), plus the reference on the row.
-- Same arguments, so the app keeps working unchanged.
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
