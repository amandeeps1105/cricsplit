-- =============================================================================
-- Leftover rupees are shared out (owner, 18 Dec 2026; code review of 17 Dec, finding 5).
--
-- Everyone on a normal share still gets the share rounded DOWN to the rupee. The whole rupees left over now go
-- out Rs 1 each: the captain first (else the person who paid, else the fixed fallback), then the other players on
-- a normal share in the match's player-list order (A to Z by name). Any paise go to the captain. Before, the
-- captain took all of it: up to Rs 1 less than the number of players.
--   Rs 109.99 among 11: captain 10.99, nine players 10, one player 9.   Rs 2,199 among 22: 100 each, one player 99.
--
-- compute_split must stay identical to allocate() in shared/money/split.ts (supabase/tests/split_parity.mjs).
-- It gives the rupees out in the order of p_sharers, so its callers (resplit_expense, add_adjustment) pass the
-- players in list order; name_key must stay identical to nameKey() in shared/player-order.ts.
-- Finalized matches keep their amounts. Draft matches are NOT re-split here: a draft follows the new rule the next
-- time its costs, players or waivers are changed.
-- =============================================================================

-- The player-list order: name without capitals (A-Z only, the same on every server and phone), then the player's id.
create or replace function public.name_key(p_name text) returns text
language sql immutable set search_path = public as $$
  select translate(p_name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz')
$$;
revoke execute on function public.name_key(text) from public, anon, authenticated;

create or replace function public.compute_split(p_amount bigint, p_sharers jsonb, p_absorbers uuid[])
returns table (player_id uuid, amount_paise bigint)
language plpgsql immutable set search_path = public as $$
declare
  v_fixed bigint;
  v_n     bigint;
  v_rem   bigint;
  v_per   bigint := 0;
  v_diff  bigint := 0;
  v_extra bigint := 0;
  v_paise bigint := 0;
  v_abs   text;
begin
  if (select count(*) from jsonb_array_elements(p_sharers) x where x ->> 'mode' = 'fixed'
        and coalesce((x ->> 'fixed_paise')::bigint, -1) < 0) > 0 then
    raise exception 'A reduced fee must be zero or more';
  end if;
  select coalesce(sum((x ->> 'fixed_paise')::bigint) filter (where x ->> 'mode' = 'fixed'), 0),
         count(*) filter (where x ->> 'mode' = 'normal')
    into v_fixed, v_n
  from jsonb_array_elements(p_sharers) x;

  v_rem := p_amount - v_fixed;
  if v_rem < 0 then raise exception 'The reduced fees add up to more than the bill'; end if;
  if v_n = 0 and v_rem > 0 then raise exception 'At least one player has to pay the rest of this bill'; end if;

  if v_n > 0 then
    -- Round down to the rupee per head (integer maths only). What's left is always less than Rs 1 per head:
    -- v_extra whole rupees, given out one each, and v_paise for the absorber.
    v_per := (v_rem / (v_n * 100)) * 100;
    v_diff := v_rem - v_per * v_n;
    v_extra := v_diff / 100;
    v_paise := v_diff % 100;

    select a::text into v_abs
    from unnest(p_absorbers) with ordinality as u(a, ord)
    where a is not null and exists (
      select 1 from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' and x ->> 'player_id' = a::text)
    order by ord limit 1;
    if v_abs is null then
      select x ->> 'player_id' into v_abs from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' order by (x ->> 'player_id') collate "C" limit 1;
    end if;
  end if;

  return query
    select (s.x ->> 'player_id')::uuid,
           case s.x ->> 'mode'
             when 'fixed'  then (s.x ->> 'fixed_paise')::bigint
             when 'waived' then 0::bigint
             else v_per + case when s.turn <= v_extra then 100 else 0 end
                        + case when s.x ->> 'player_id' = v_abs then v_paise else 0 end
           end
    from (
      -- Whose turn it is for a leftover rupee: the absorber, then the other normal sharers in the order given.
      select u.x, u.ord,
             row_number() over (partition by u.x ->> 'mode' = 'normal'
                                order by (u.x ->> 'player_id' = v_abs) desc nulls last, u.ord) as turn
      from jsonb_array_elements(p_sharers) with ordinality as u(x, ord)
    ) s
    order by s.ord;
end;
$$;

create or replace function public.resplit_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e           record;
  v_sharers   jsonb;
begin
  select ex.id, ex.match_id, ex.amount_paise, ex.paid_by, ex.split_type, t.captain_id
    into e
  from public.expenses ex join public.teams t on t.id = ex.team_id
  where ex.id = p_expense;
  if e.id is null then raise exception 'Expense not found'; end if;

  if e.split_type = 'all' then
    -- "Everyone" means everyone currently marked as playing.
    delete from public.expense_shares s
     where s.expense_id = p_expense
       and not exists (select 1 from public.match_participants mp
                       where mp.match_id = e.match_id and mp.player_id = s.player_id);
    insert into public.expense_shares (expense_id, player_id)
    select p_expense, mp.player_id from public.match_participants mp where mp.match_id = e.match_id
    on conflict do nothing;
  end if;

  select jsonb_agg(jsonb_build_object(
           'player_id', s.player_id,
           'mode', case
             when s.adjustment = 'fixed'  then 'fixed'
             when s.adjustment = 'waived' then 'waived'
             -- A match waiver ("Waive match fee") covers only Everyone costs (owner, 10 Dec 2026).
             when s.adjustment = 'none' and mp.waived and e.split_type = 'all' then 'waived'
             else 'normal' end,
           'fixed_paise', s.fixed_paise)
           -- The match's player-list order: leftover rupees go out in it.
           order by public.name_key(pr.full_name) collate "C", s.player_id)
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  join public.profiles pr on pr.id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.captain_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

create or replace function public.add_adjustment(
  p_match uuid, p_kind text, p_amount_paise bigint, p_category public.expense_category, p_reason text,
  p_paid_by uuid, p_players uuid[] default null, p_confirm_big boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  t        public.teams;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_players uuid[];
  v_shares jsonb;
  v_big    boolean;
  v_id     uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  select * into t from public.teams where id = m.team_id;
  if not public.is_captain(m.team_id) then perform public.deny('Only the captain can add adjustments'); end if;
  if t.closed_at is not null then raise exception 'This team is closed. Reopen the team first'; end if;
  if not public.match_archived(p_match) then
    raise exception 'Adjustments are for archived matches. Reopen this match to fix it instead';
  end if;
  if m.archived_at is null then update public.matches set archived_at = now() where id = p_match; end if;
  if p_kind not in ('extra', 'refund') then raise exception 'Choose extra cost or refund'; end if;
  if coalesce(p_amount_paise, 0) <= 0 then raise exception 'Enter an amount'; end if;
  if p_amount_paise % 100 <> 0 then raise exception 'Use whole rupees'; end if;
  if length(v_reason) < 3 then raise exception 'Write a reason players will see'; end if;
  if length(v_reason) > 200 then raise exception 'Keep the reason under 200 characters'; end if;
  if not exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_paid_by) then
    raise exception 'Pick who paid or received the money from the team';
  end if;

  -- Who shares it: the players picked (from who played), or everyone who played and wasn't waived.
  if p_players is null or cardinality(p_players) = 0 then
    select array_agg(mp.player_id) into v_players from public.match_participants mp where mp.match_id = p_match and not mp.waived;
  else
    select array_agg(distinct mp.player_id) into v_players from public.match_participants mp
    where mp.match_id = p_match and mp.player_id = any (p_players);
    if coalesce(cardinality(v_players), 0) <> (select count(distinct x) from unnest(p_players) x) then
      raise exception 'Only players who played this match can share it';
    end if;
  end if;
  if coalesce(cardinality(v_players), 0) = 0 then raise exception 'Pick at least one player'; end if;

  select jsonb_agg(jsonb_build_object('player_id', c.player_id, 'amount_paise', c.amount_paise) order by c.player_id)
    into v_shares
  from public.compute_split(p_amount_paise,
         (select jsonb_agg(jsonb_build_object('player_id', pr.id, 'mode', 'normal')
                           order by public.name_key(pr.full_name) collate "C", pr.id)
            from public.profiles pr where pr.id = any (v_players)),
         array[t.captain_id, p_paid_by]) c;

  v_big := p_kind = 'extra' and p_amount_paise > public.match_original_total(p_match);
  if v_big and not coalesce(p_confirm_big, false) then
    raise exception 'Check the amount: it''s more than the whole match cost';
  end if;

  insert into public.match_adjustments (match_id, team_id, kind, amount_paise, category, reason, paid_by, shares,
                                        status, counts_from, created_by)
  values (p_match, m.team_id, p_kind, p_amount_paise, p_category, v_reason, p_paid_by, v_shares,
          'pending', case when v_big then now() + interval '48 hours' else now() end, public.me())
  returning id into v_id;
  if not v_big then perform public.count_adjustment(v_id); end if;
  return v_id;
end;
$$;
