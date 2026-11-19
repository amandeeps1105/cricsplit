-- =============================================================================
-- Open match splits (agreed 19 Nov 2026, option B)
--
-- So nobody can quietly charge some players more than others, everyone who
-- played a match sees how that match was split:
--  * each player's share of each cost (including reduced fees and waivers,
--    which were already visible), and
--  * for a finalized match, whether each player has paid their share of it:
--    Paid, In Review, Part paid or Not paid (no amounts left, no dates).
-- Still private: phone numbers, UPI IDs, a player's total dues across matches
-- and his payment history (captain, treasurer and the player himself only).
-- =============================================================================

-- Shares: also readable by anyone who played in that share's match.
drop policy expense_shares_read on public.expense_shares;
create policy expense_shares_read on public.expense_shares for select to authenticated
  using (
    public.can_view_player(player_id)
    or exists (select 1 from public.expenses e where e.id = expense_id and public.is_manager(e.team_id))
    or exists (select 1 from public.expenses e
               join public.match_participants mp on mp.match_id = e.match_id
               where e.id = expense_id and mp.player_id = public.me())
  );

-- Per player, whether his share of this finalized match is paid. Payments clear
-- each player's oldest match first, the same way as everywhere else.
--   paid       his share of this match is covered
--   review     covered once a payment that's In Review is approved
--   part       some of it is covered
--   unpaid     none of it yet
--   collector  the treasurer (or captain): he collects, so he doesn't pay himself
create function public.match_paid_status(p_match uuid)
returns table (player_id uuid, status text)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status text; v_collector uuid;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not (public.is_admin() or public.is_manager(v_team)
          or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = public.me())) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  select a.player_id,
         case when a.player_id = v_collector then 'collector'
              when a.paid >= a.amt then 'paid'
              when a.paid_review >= a.amt then 'review'
              when a.paid > 0 then 'part'
              else 'unpaid' end
  from public.match_allocation(v_team) a
  where a.match_id = p_match;
end;
$$;
revoke execute on function public.match_paid_status(uuid) from public, anon;
grant execute on function public.match_paid_status(uuid) to authenticated;
