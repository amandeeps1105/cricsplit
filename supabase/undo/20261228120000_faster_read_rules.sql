-- Undo of 20261228120000_faster_read_rules.sql.
-- Puts back: the 11 read rules exactly as they were (the same people see the same rows; only slower with many teams).
-- Data lost: nothing.
-- Website: works with either version, so nothing to roll back first.
begin;

alter policy profiles_read on public.profiles using (public.can_view_player(id));
alter policy teams_read on public.teams using (public.is_member(id) or public.is_admin());
alter policy team_members_read on public.team_members using (public.is_member(team_id) or public.is_admin());
alter policy matches_read on public.matches using (public.is_member(team_id) or public.is_admin());
alter policy match_participants_read on public.match_participants using (
  exists (select 1 from public.matches m where m.id = match_participants.match_id and (public.is_member(m.team_id) or public.is_admin())));
alter policy expenses_read on public.expenses using (public.is_member(team_id) or public.is_admin());
alter policy expense_shares_read on public.expense_shares using (
  public.can_view_player(player_id)
  or exists (select 1 from public.expenses e where e.id = expense_shares.expense_id and public.is_manager(e.team_id))
  or exists (select 1 from public.expenses e join public.match_participants mp on mp.match_id = e.match_id
              where e.id = expense_shares.expense_id and mp.player_id = public.me()));
alter policy payments_read on public.payments using (public.can_view_player(player_id) or public.is_manager(team_id));
alter policy audit_read on public.audit_log using (
  public.is_admin() or public.is_manager(team_id) or (public.is_member(team_id) and entity = any (array['matches', 'expenses'])));
alter policy money_transfers_read on public.money_transfers using (
  public.is_manager(team_id) or public.is_admin() or (public.me() = from_player or public.me() = to_player));
alter policy notifications_own on public.notifications using (player_id = public.me());

drop index if exists public.teams_captain_id_idx;
drop index if exists public.teams_treasurer_id_idx;
drop function if exists public.my_team_ids();
drop function if exists public.my_managed_team_ids();
drop function if exists public.my_player_ids();
commit;
