-- =============================================================================
-- 28 Dec 2026 (owner's GO): the "who can read what" rules stay fast with thousands of teams. Nobody's access changes.
-- Before: for every row the database asked "is he in this row's team?" (a function call per row, for every team in the app).
-- Now: it asks once "which teams is he in, and which does he run?" and compares each row with that list.
--   (select f()) in a rule = worked out once per question, not once per row.
-- Same people, same rows: supabase/tests/read_rules_test.sql compares old and new for every kind of person and every table.
-- Only the 11 read rules below. The rules for adding and changing things are functions, and stay as they are.
-- No table, no data and no other permission changes. Works with the website that's Live now.
-- =============================================================================
begin;

-- The teams he is or was in (same as is_member()).
create function public.my_team_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(tm.team_id), '{}') from public.team_members tm where tm.player_id = public.me()
$$;

-- The teams he runs, as captain or treasurer (same as is_manager(): not while his account is on hold).
create function public.my_managed_team_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x.id), '{}') from (
    select t.id from public.teams t where t.captain_id = public.me_active()
    union
    select t.id from public.teams t where t.treasurer_id = public.me_active()) x
$$;

-- Himself, and the players of the teams he runs (same as can_view_player(), the admin aside).
create function public.my_player_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x.player_id), '{}') from (
    select public.me() as player_id
    union
    select tm.player_id from public.team_members tm
     where tm.team_id in (select t.id from public.teams t where t.captain_id = public.me()
                          union select t.id from public.teams t where t.treasurer_id = public.me())) x
   where x.player_id is not null
$$;

-- Each answers only about the person asking. The rules run as him, so he must be allowed to call them; logged out: no.
revoke execute on function public.my_team_ids(), public.my_managed_team_ids(), public.my_player_ids() from public, anon;
grant execute on function public.my_team_ids(), public.my_managed_team_ids(), public.my_player_ids() to authenticated;

create index if not exists teams_captain_id_idx on public.teams (captain_id);
create index if not exists teams_treasurer_id_idx on public.teams (treasurer_id) where treasurer_id is not null;

alter policy profiles_read on public.profiles using (
  id = any ((select public.my_player_ids())::uuid[]) or (select public.is_admin()));
alter policy teams_read on public.teams using (
  id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy team_members_read on public.team_members using (
  team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy matches_read on public.matches using (
  team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy match_participants_read on public.match_participants using (
  exists (select 1 from public.matches m where m.id = match_participants.match_id
           and (m.team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()))));
alter policy expenses_read on public.expenses using (
  team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy expense_shares_read on public.expense_shares using (
  player_id = any ((select public.my_player_ids())::uuid[]) or (select public.is_admin())
  or exists (select 1 from public.expenses e where e.id = expense_shares.expense_id
              and e.team_id = any ((select public.my_managed_team_ids())::uuid[]))
  or exists (select 1 from public.expenses e join public.match_participants mp on mp.match_id = e.match_id
              where e.id = expense_shares.expense_id and mp.player_id = (select public.me())));
alter policy payments_read on public.payments using (
  player_id = any ((select public.my_player_ids())::uuid[]) or (select public.is_admin())
  or team_id = any ((select public.my_managed_team_ids())::uuid[]));
alter policy audit_read on public.audit_log using (
  (select public.is_admin()) or team_id = any ((select public.my_managed_team_ids())::uuid[])
  or (team_id = any ((select public.my_team_ids())::uuid[]) and entity = any (array['matches', 'expenses'])));
alter policy money_transfers_read on public.money_transfers using (
  team_id = any ((select public.my_managed_team_ids())::uuid[]) or (select public.is_admin())
  or from_player = (select public.me()) or to_player = (select public.me()));
alter policy notifications_own on public.notifications using (player_id = (select public.me()));

commit;
