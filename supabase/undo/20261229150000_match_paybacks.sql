-- Undo of 20261229150000_match_paybacks.sql.
-- Puts back: the match page without "Paid back" and "To get" (it shows the plain sum again).
-- Data lost: nothing.
-- Website: works with either version, so nothing to roll back first.
begin;
drop function if exists public.match_paybacks(uuid);
commit;
