-- =============================================================================
-- A second lock on the tables (agreed 16 Nov 2026)
--
-- Every table already has row security, and the app never writes to a table
-- directly: every change goes through a checked function. Supabase still hands
-- out broad table rights to "anon" (not logged in) and "authenticated"
-- (logged in) by default, which the row rules then block. This takes those
-- rights away too, so a mistake in a rule could never open a table:
--  * nobody but the database itself may insert, change, delete or empty a table;
--  * people who aren't logged in can't read any table;
--  * tables and sequences added later start with no rights at all (each
--    migration grants what it needs, as they already do).
-- Reads that logged-in players need (their own teams, matches and so on) keep
-- working: those are granted per table and guarded by row security.
-- =============================================================================

revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke select on all tables in schema public from anon;
revoke all on all sequences in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon;
