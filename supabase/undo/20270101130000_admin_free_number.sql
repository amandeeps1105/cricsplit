-- Undo of 20270101130000_admin_free_number.sql.
-- Takes away: "Free a Deleted Number" in Admin -> Players -> Deleted. The 30-day rule is untouched either way.
-- Data lost: nothing (numbers already freed stay free).
-- Website: works with either version; the admin's Free button just shows an error until the website is rolled back too.
begin;
drop function if exists public.admin_free_number(text);
commit;
