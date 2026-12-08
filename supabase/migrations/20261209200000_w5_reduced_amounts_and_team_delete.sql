-- =============================================================================
-- W5 (owner, 9 Dec 2026).
--
-- * Waiver lines: a waived cost shows no amount, just which cost ("Waived (Ground Fee): Player of the match").
--   A reduced fee shows by how much the captain/treasurer reduced it: what he'd have paid without the
--   reduction minus what he pays (normal_share). E.g. ₹20 between two payers, one reduced to ₹5:
--   "Reduced ₹5 (Ground Fee): Birthday" (not ₹10, which included what the other player took over).
--   Payments and Home → Activity use the same rule, and show no amount for waived fees.
-- * Deleting a team: the admin now has the same rule as the captain: only a team with no finalized matches,
--   payments or handovers (test or mistaken teams). A real team is closed instead, so players keep their records.
-- =============================================================================

-- What a player would pay for a cost without his own waiver or reduction: the cost, less the other players'
-- reduced fees, shared among the other full payers and him.
create function public.normal_share(p_expense uuid, p_player uuid) returns bigint
language sql stable set search_path = public as $$
  select round((e.amount_paise - coalesce(sum(x.amount_paise) filter (where x.adjustment = 'fixed'), 0))::numeric
               / (count(*) filter (where x.adjustment in ('none', 'charged') and x.amount_paise > 0) + 1))::bigint
    from public.expenses e
    left join public.expense_shares x on x.expense_id = e.id and x.player_id <> p_player
   where e.id = p_expense
   group by e.amount_paise
$$;
revoke execute on function public.normal_share(uuid, uuid) from public, anon, authenticated;

create or replace function public.waiver_notes(p_match uuid, p_player uuid) returns text[]
language sql stable set search_path = public as $$
  with mp as (
    select waived, waive_reason, unwaive_reason, unwaived_at
    from public.match_participants where match_id = p_match and player_id = p_player
  ),
  costs as (
    select e.created_at, e.id, e.category, s.adjustment, s.adjustment_reason, s.amount_paise,
           public.normal_share(e.id, p_player) as normal
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where e.match_id = p_match and e.adjustment_id is null and s.adjustment in ('waived', 'fixed')
  ),
  lines as (
    select 0 as o, null::timestamptz as at, null::uuid as id,
           case when waived then 'Waived' || coalesce(': ' || waive_reason, '')
                when unwaived_at is not null then 'Waiver removed' || coalesce(': ' || unwaive_reason, '') end as t
    from mp
    union all
    select 1, created_at, id,
           case when adjustment = 'waived' then 'Waived'
                when normal > amount_paise then 'Reduced ' || public.rupees_text(normal - amount_paise)
                else 'Reduced fee' end
           || ' (' || public.cat_label(category) || ')' || coalesce(': ' || adjustment_reason, '')
    from costs
  )
  select coalesce(array_agg(t order by o, at, id), '{}') from lines where t is not null
$$;

-- saved_paise: only reductions count (by how much each was reduced); waived fees have no amount.
create or replace function public.waivers_for(p_player uuid)
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  with lines as (
    select m.id as match_id, m.team_id, t.name as team_name, m.match_date, m.opponent, m.finalized_at,
           mp.waived as match_waived, mp.waive_reason, e.created_at, s.adjustment, s.adjustment_reason,
           s.amount_paise, case when s.adjustment = 'fixed' then public.normal_share(e.id, p_player) end as normal
      from public.match_participants mp
      join public.matches m on m.id = mp.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
      join public.expenses e on e.match_id = m.id and e.adjustment_id is null
      join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.player_id = p_player
  )
  select match_id, team_id, team_name, match_date,
         coalesce('vs ' || nullif(btrim(opponent), ''), 'Match'), finalized_at,
         case when sum(amount_paise) = 0 then 'waived' else 'reduced' end,
         case when sum(amount_paise) = 0 then 0
              else coalesce(sum(greatest(normal - amount_paise, 0)) filter (where adjustment = 'fixed'), 0) end::bigint,
         coalesce(max(waive_reason) filter (where match_waived),
                  string_agg(distinct adjustment_reason, '; ') filter (where adjustment in ('waived', 'fixed')))
    from lines
   group by match_id, team_id, team_name, match_date, opponent, finalized_at
  having bool_or(match_waived) or bool_or(adjustment in ('waived', 'fixed'))
$$;

-- Delete a team: captain or admin, and only while nothing real has happened in it.
create or replace function public.delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_players uuid[]; v_name text; p uuid;
begin
  select name into v_name from public.teams where id = p_team;
  if v_name is null then raise exception 'Team not found'; end if;
  if not (public.is_admin() or public.is_captain(p_team)) then perform public.deny('Only the captain can delete the team'); end if;
  if exists (select 1 from public.matches where team_id = p_team and status = 'finalized')
     or exists (select 1 from public.payments where team_id = p_team)
     or exists (select 1 from public.money_transfers where team_id = p_team) then
    raise exception 'This team has finalized matches or payments, so it can''t be deleted. Settle up and close it instead';
  end if;
  select array_agg(player_id) into v_players from public.team_members where team_id = p_team;
  -- Children first (their audit entries reference the team), then the log, then the team.
  delete from public.expenses where team_id = p_team;
  delete from public.matches where team_id = p_team;
  delete from public.payments where team_id = p_team;
  delete from public.money_transfers where team_id = p_team;
  delete from public.team_members where team_id = p_team;
  delete from public.audit_log where team_id = p_team;
  delete from public.teams where id = p_team;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, public.me(), 'delete_team', 'teams', p_team, jsonb_build_object('name', v_name));
  foreach p in array coalesce(v_players, '{}') loop
    perform public.refresh_pay_grade(p);
  end loop;
end;
$$;
