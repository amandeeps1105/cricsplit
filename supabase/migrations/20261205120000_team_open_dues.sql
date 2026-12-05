-- =============================================================================
-- Record a payment: "For which match?" (owner, 5 Dec 2026; docs/NEXT-BUILDS.md T3, option A).
--
-- What each player still owes per finalized match (the same oldest-match-first allocation as
-- everywhere), for the captain/treasurer's Record a payment form: pick a match, see who owes
-- for it and how much, and see in "Check before you record" which match(es) the money will
-- clear. Money is still not tied to a match: it clears the oldest unpaid match first.
-- =============================================================================
create function public.team_open_dues(p_team uuid)
returns table (player_id uuid, match_id uuid, opponent text, match_date date, ord int,
               amt bigint, left_paise bigint, review_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_collector uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
    select a.player_id, m.id, m.opponent, m.match_date,
           (row_number() over (partition by a.player_id order by m.match_date, m.created_at, m.id))::int,
           a.amt, (a.amt - a.paid)::bigint, greatest(0, a.paid_review - a.paid)::bigint
      from public.match_allocation(p_team) a
      join public.matches m on m.id = a.match_id
     where a.paid < a.amt and a.player_id is distinct from v_collector
     order by m.match_date desc, m.created_at desc;
end;
$$;
revoke execute on function public.team_open_dues(uuid) from public, anon;
grant execute on function public.team_open_dues(uuid) to authenticated;
