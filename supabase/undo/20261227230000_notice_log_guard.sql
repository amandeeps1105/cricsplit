-- Undo of 20261227230000_notice_log_guard.sql.
-- Puts back: the 11 trigger functions as callable (harmless; Postgres refuses to call a trigger directly).
-- The refusal in log_account_notice() is NOT undone: without it a logged-out call can write to the message log, and an undo
-- must never leave a function more open than it should be. If sending notices breaks, tell Claude; don't loosen the check.
-- Data lost: nothing.
-- Website: works with either version, so nothing to roll back first.
begin;
grant execute on function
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
to anon, authenticated;
commit;
