-- =============================================================================
-- "Waive match fee" (owner, 10 Dec 2026).
--
-- A player waived for the whole match no longer has his Some players / One player costs (food, drinks, someone's
-- extra) waived: the match waiver covers only Everyone costs (ground, balls, umpire), including Everyone costs
-- added later. Inside a cost the captain can still reduce his fee or charge him anyway.
-- Finalized matches keep their amounts; draft matches are re-split once, below.
-- =============================================================================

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
           'fixed_paise', s.fixed_paise))
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.captain_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

do $$
declare v uuid;
begin
  for v in select id from public.matches where status = 'draft' loop
    perform public.resplit_match(v);
  end loop;
end $$;
