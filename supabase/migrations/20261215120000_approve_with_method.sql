-- =============================================================================
-- Approve a payment as paid another way (owner, 15 Dec 2026)
--
-- A player can say "I've paid" by UPI and then hand the money over in cash (or the other
-- way round). Before, the captain/treasurer could only approve it as the player picked, so
-- the history and the match PDF showed the wrong method; recording the cash instead is
-- refused while the claim is In Review (advance payments off), and "Not received" would
-- give the player a late mark he doesn't deserve.
--
-- confirm_payment gets an optional p_method:
--   * null (or the same method): approve exactly as before.
--   * 'cash' on a UPI claim: approved as cash; the app and UTR are cleared, like a cash claim.
--     The screenshot (if any) stays as it is and is deleted on the usual 30-day schedule.
--   * 'upi' on a cash claim: approved as UPI, app "Other UPI app" (we don't know which).
-- The amount and the player's locked payment time never change, so Form is unaffected.
-- The audit log keeps the row before and after (who approved, from what, to what).
-- =============================================================================

drop function public.confirm_payment(uuid);

create function public.confirm_payment(p_payment uuid, p_method public.payment_method default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_player uuid;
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
  if not found then raise exception 'Only pending payments can be confirmed'; end if;
  perform public.try_complete_deletion(v_player);
end;
$$;

revoke execute on function public.confirm_payment(uuid, public.payment_method) from public, anon;
grant execute on function public.confirm_payment(uuid, public.payment_method) to authenticated;
