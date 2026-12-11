-- =============================================================================
-- 11 Dec 2026 (owner): admin switch "Captains can reverse payments" (reverse_open), OFF by default.
-- While off, the database refuses a captain's or treasurer's reverse of an approved payment (so the
-- phone app, which still shows Reverse until 0.5.3, is covered too). The admin can always reverse.
-- "Not received" on a payment still In Review, and Undo, are unchanged. Reverse is meant to come
-- back later in a Pro version.
-- =============================================================================

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open', 'reverse_open'));
insert into public.app_settings (key, on_value) values ('reverse_open', false) on conflict (key) do nothing;

-- Is reversing allowed for captains and treasurers? (A missing row counts as off.)
create function public.reverse_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'reverse_open'), false)
$$;
revoke execute on function public.reverse_allowed() from public, anon;
grant execute on function public.reverse_allowed() to authenticated;

-- As 20261125100000, plus the switch.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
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
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;
