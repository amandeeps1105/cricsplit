-- Undo for 20261229200000_push_notifications.sql: phones stop getting pop-ups; the bell is untouched.
-- Data lost by undoing: the phones' push addresses (each phone registers again by itself once push is back) and the groups
-- players switched off in Profile (they'd have to switch them off again). No bell items, payments or matches are touched.
-- Website: any version (the website never used push). App: 0.6.0 keeps working; it just gets no pop-ups and the Profile
-- switches say they couldn't be saved.
-- pg_net stays installed (Supabase's own extension; other things may use it).
begin;

drop trigger if exists push_after_notify on public.notifications;
drop function if exists public.push_notification();
drop function if exists public.push_targets(uuid);
drop function if exists public.my_push_off();
drop function if exists public.set_push_group(text, boolean);
drop function if exists public.forget_push_token(text);
drop function if exists public.register_push_token(text, text);
drop function if exists public.push_group(text);
drop table if exists public.push_tokens;
alter table public.profiles drop column if exists push_off;

commit;
