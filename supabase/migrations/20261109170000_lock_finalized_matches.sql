-- =============================================================================
-- Finalized matches are locked
--  * No adding, editing or deleting costs, players or waivers, and no editing
--    the match, once it's finalized (until now the database still allowed it,
--    silently changing dues players may already have paid).
--  * reopen_match(): the captain or treasurer can reopen a finalized match to
--    fix a mistake. Its dues disappear until it's finalized again.
--  * Finalizing again keeps the ORIGINAL finalize time, so reopening never
--    gives anyone extra days on their Form.
-- =============================================================================

alter table public.matches add column first_finalized_at timestamptz;
update public.matches set first_finalized_at = finalized_at where finalized_at is not null and first_finalized_at is null;

-- Used by every change to a match (players, waivers, costs, details, delete, finalize).
create or replace function public.assert_manager_of_match(p_match uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status public.match_status;
begin
  select team_id, status into v_team, v_status from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can do this'); end if;
  if v_status = 'finalized' then
    raise exception 'This match is finalized and locked. Reopen it to make changes';
  end if;
  return v_team;
end;
$$;

create or replace function public.finalize_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_manager_of_match(p_match);
  if not exists (select 1 from public.expenses where match_id = p_match) then
    raise exception 'Add at least one expense before finalizing';
  end if;
  -- A reopened match keeps its first finalize time (the Form clock).
  update public.matches
     set status = 'finalized',
         finalized_at = coalesce(first_finalized_at, now()),
         first_finalized_at = coalesce(first_finalized_at, now()),
         updated_at = now()
   where id = p_match and status = 'draft';
  if not found then raise exception 'This match is already finalized'; end if;
end;
$$;

create function public.reopen_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can reopen a match'); end if;
  if exists (select 1 from public.teams where id = v_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen the team first';
  end if;
  update public.matches set status = 'draft', finalized_at = null, updated_at = now()
   where id = p_match and status = 'finalized';
  if not found then raise exception 'This match isn''t finalized'; end if;
end;
$$;

grant select (first_finalized_at) on public.matches to authenticated;
revoke execute on function public.reopen_match(uuid) from public, anon;
grant execute on function public.reopen_match(uuid) to authenticated;
