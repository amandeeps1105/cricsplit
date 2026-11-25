-- Reverse locks 30 days after approval (owner, 25 Nov 2026).
-- Captains and treasurers can reverse an approved payment only within 30 days of it
-- being approved (or recorded). After that only the admin can. "Not received" on a
-- payment still In Review, and the 7-day Undo, are unchanged.
-- Same function as before (20261123200000_notifications.sql) plus the time check.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off'
     and coalesce(v.confirmed_at, v.paid_at) < now() - interval '30 days'
     and not public.is_admin() then
    raise exception 'This payment was approved more than 30 days ago and can''t be reversed. Contact the admin if something''s wrong';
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
