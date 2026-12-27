-- =============================================================================
-- 27 Dec 2026: a logged-out call could add a false line to the message log (Admin -> Messages).
-- log_account_notice() accepts the server key or the player himself. Logged out, "is it the player?" was
-- neither yes nor no (null), so the refusal was skipped. Now anything but a clear yes is refused.
-- Also: 11 internal trigger functions come off the list of functions that can be called from outside. Nobody could
-- run them that way (Postgres refuses to call a trigger directly); the triggers themselves work as before.
-- Changes no table and no data. Doesn't depend on any other waiting SQL file.
-- =============================================================================
begin;

create or replace function public.log_account_notice(p_notice bigint, p_channel text, p_status text, p_detail text default null,
  p_key text default null, p_meta_id text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid; v_kind text;
begin
  select player_id, kind into v_player, v_kind from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or coalesce(v_player = public.me(), false)) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values (case when v_kind like 'team\_request\_%' then v_kind else 'account_changed' end, p_channel, v_player, p_status,
          left(p_detail, 300), case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;

revoke execute on function
  public.forget_notifications(),
  public.guard_creation(),
  public.guard_share_sign(),
  public.guard_team_roles(),
  public.notify_account(),
  public.notify_adjustment(),
  public.notify_match(),
  public.notify_member(),
  public.notify_payment(),
  public.notify_question(),
  public.notify_team()
from public, anon, authenticated;

commit;
