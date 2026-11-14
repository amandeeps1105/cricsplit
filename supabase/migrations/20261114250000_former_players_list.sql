-- =============================================================================
-- Former players list (agreed 14 Nov 2026)
--
-- A team's "Former players" shows only people who left AND have history there:
-- played a match, shared or paid a cost, made or received a payment, or passed
-- team money on. Someone who never did any of that isn't listed at all.
-- Each row says enough to tell people apart even when the account was deleted
-- (the name is erased then): when they left, matches played, and what they
-- still owe or are owed.
-- =============================================================================

create function public.team_former_players(p_team uuid)
returns table (player_id uuid, full_name text, deleted boolean, left_at timestamptz, matches int,
               owes_paise bigint, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  return query
  with gone as (
    select tm.player_id, tm.left_at from public.team_members tm
    where tm.team_id = p_team and tm.status = 'removed'
  ),
  played as (
    select mp.player_id, count(distinct m.id)::int as n
    from public.match_participants mp join public.matches m on m.id = mp.match_id
    where m.team_id = p_team and m.status = 'finalized'
    group by 1
  ),
  bal as (select b.player_id, b.net_paise from public.balances_for(p_team, null) b)
  select g.player_id, p.full_name, p.deleted_at is not null, g.left_at, coalesce(pl.n, 0),
         greatest(0, coalesce(b.net_paise, 0))::bigint, greatest(0, -coalesce(b.net_paise, 0))::bigint
  from gone g
  join public.profiles p on p.id = g.player_id
  left join played pl on pl.player_id = g.player_id
  left join bal b on b.player_id = g.player_id
  where exists (select 1 from public.match_participants mp join public.matches m on m.id = mp.match_id
                where m.team_id = p_team and mp.player_id = g.player_id)
     or exists (select 1 from public.expense_shares s join public.expenses e on e.id = s.expense_id
                where e.team_id = p_team and s.player_id = g.player_id)
     or exists (select 1 from public.expenses e where e.team_id = p_team and e.paid_by = g.player_id)
     or exists (select 1 from public.payments pay where pay.team_id = p_team and pay.player_id = g.player_id)
     or exists (select 1 from public.money_transfers t where t.team_id = p_team and g.player_id in (t.from_player, t.to_player))
  order by g.left_at desc nulls last, p.full_name;
end;
$$;
revoke execute on function public.team_former_players(uuid) from public, anon;
grant execute on function public.team_former_players(uuid) to authenticated;
