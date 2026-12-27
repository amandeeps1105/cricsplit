-- Undo of 20261227120000_report_matches.sql.
-- Puts back: Disputes and Your Reports without the match rows (and the player's page without the payment date).
-- Data lost: nothing.
-- Website: works with either version, so nothing to roll back first.
begin;
drop function if exists public.report_matches(uuid);
drop function if exists public.payment_match_ids(uuid);
commit;
