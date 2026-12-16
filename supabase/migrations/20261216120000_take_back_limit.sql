-- =============================================================================
-- "Take it back": a limit, a count for the captain, clearer "too late" messages (owner, 16 Dec 2026)
--
-- * A player can take back at most 2 payments per team in 7 days. The third is refused:
--   "You've taken back 2 payments in this team this week. Ask your captain to help."
--   Stops the loop "send a made-up UTR, take it back before the captain marks Not received,
--   send it again". No late mark for taking back (an honest typo stays free).
-- * The captain/treasurer (and the admin) see how many payments each player took back in the
--   last 30 days, on his In Review card: team_taken_back_counts(team). Database-checked.
-- * Same moment: if the player took a payment back just before the captain taps Approve or
--   Not received, the captain is told so in plain words (before: "Only pending payments can be
--   confirmed" / "That payment was already rejected"). Only the wording changes; the database
--   already lets just one of them through.
-- =============================================================================

create or replace function public.take_back_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments; v_recent int;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.player_id is distinct from public.me() or not v.claimed_by_player or v.direction <> 'in' then
    perform public.deny('You can only take back your own payment');
  end if;
  if v.status <> 'claimed' then
    raise exception 'Only a payment that''s still In Review can be taken back';
  end if;
  -- Two taps at the same moment can't both slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended('take_back|' || v.team_id || '|' || v.player_id, 0));
  select count(*) into v_recent from public.payments
   where team_id = v.team_id and player_id = v.player_id and reject_kind = 'withdrawn'
     and rejected_at > now() - interval '7 days';
  if v_recent >= 2 then
    raise exception 'You''ve taken back 2 payments in this team this week. Ask your captain to help';
  end if;
  update public.payments
     set status = 'rejected', reject_kind = 'withdrawn', not_received = false,
         rejected_at = now(), rejected_reason = 'Taken back by the player'
   where id = p_payment and status = 'claimed';
  if not found then raise exception 'Only a payment that''s still In Review can be taken back'; end if;
end;
$$;
revoke execute on function public.take_back_payment(uuid) from public, anon;
grant execute on function public.take_back_payment(uuid) to authenticated;

-- How many payments each player took back in the last 30 days (captain, treasurer, admin only).
create function public.team_taken_back_counts(p_team uuid)
returns table (player_id uuid, taken_back int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can see this');
  end if;
  return query
    select p.player_id, count(*)::int
      from public.payments p
     where p.team_id = p_team and p.reject_kind = 'withdrawn' and p.rejected_at > now() - interval '30 days'
     group by p.player_id;
end;
$$;
revoke execute on function public.team_taken_back_counts(uuid) from public, anon;
grant execute on function public.team_taken_back_counts(uuid) to authenticated;

-- Approve: as before (16 Dec, approve_with_method), with a plain message when the player took it back first.
create or replace function public.confirm_payment(p_payment uuid, p_method public.payment_method default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_player uuid; v_kind text;
begin
  select team_id, player_id into v_team, v_player from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can confirm payments');
  end if;
  if p_method is not null and p_method not in ('upi', 'cash') then
    raise exception 'Pick UPI or cash';
  end if;
  update public.payments
     set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
         pay_app = case when p_method is null or p_method = method then pay_app
                        when p_method = 'cash' then null
                        else 'other_upi' end,
         utr = case when p_method = 'cash' and method <> 'cash' then null else utr end,
         method = coalesce(p_method, method)
   where id = p_payment and status = 'claimed';
  if not found then
    select reject_kind into v_kind from public.payments where id = p_payment;
    if v_kind = 'withdrawn' then
      raise exception '% took this payment back, so there''s nothing to approve', public.notif_first_name(v_player);
    end if;
    raise exception 'Only pending payments can be confirmed';
  end if;
  perform public.try_complete_deletion(v_player);
end;
$$;
revoke execute on function public.confirm_payment(uuid, public.payment_method) from public, anon;
grant execute on function public.confirm_payment(uuid, public.payment_method) to authenticated;

-- Not received / reverse: as before (11 Dec, reverse_switch), with the same plain message.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments; v_kind text;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off' and not public.is_admin() and not public.reverse_allowed() then
    raise exception 'Reversing payments is switched off. Contact the CricSplit admin if something''s wrong';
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
  if not found then
    select reject_kind into v_kind from public.payments where id = p_payment;
    if v_kind = 'withdrawn' then
      raise exception '% took this payment back, so there''s nothing to mark', public.notif_first_name(v.player_id);
    end if;
    raise exception 'That payment was already rejected';
  end if;
end;
$$;
