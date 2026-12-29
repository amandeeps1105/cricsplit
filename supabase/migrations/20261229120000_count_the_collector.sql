-- =============================================================================
-- 29 Dec 2026 (owner): "10 of 10 paid" on a match of 11 left out the captain. Now it says 11 of 11.
-- team_match_progress(): players_due and players_paid also count whoever collects the money (the treasurer, else the captain), when he
-- has a share in the match. He counts as paid: his share is team money he already holds, so there is nothing for him to send.
-- Everyone else is counted as before (a cost he paid upfront covers his own share first). A waived player has no share: not counted.
-- Only these two counts change. What is still to collect, stages, reminders, balances and Form stay the same.
-- No table, data or permission changes. Works with the website that's Live now.
-- =============================================================================
begin;

create or replace function public.team_match_progress(p_team uuid)
returns table (
  match_id uuid, due_paise bigint, paid_paise bigint, players_due int, players_paid int,
  my_share_paise bigint, my_left_paise bigint, my_in_review boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_collector uuid;
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  select m.id,
         coalesce(sum(p.amt) filter (where p.player_id <> v_collector), 0)::bigint,
         coalesce(sum(p.paid) filter (where p.player_id <> v_collector), 0)::bigint,
         count(p.player_id)::int,
         (count(p.player_id) filter (where p.player_id = v_collector or p.paid = p.amt))::int,
         (max(p.amt) filter (where p.player_id = v_me))::bigint,
         (max(p.amt - p.paid) filter (where p.player_id = v_me))::bigint,
         coalesce(bool_or(p.paid < p.amt and p.paid_review = p.amt) filter (where p.player_id = v_me), false)
  from public.matches m
  left join public.match_allocation(p_team) p on p.match_id = m.id
  where m.team_id = p_team
  group by m.id;
end;
$$;

commit;
