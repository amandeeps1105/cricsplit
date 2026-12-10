-- =============================================================================
-- One player costs: the payer can't be the player (owner, 10 Dec 2026).
--
-- A player who buys his own drink adds the same amount to his share and to his credit: it cancels out and only
-- confuses the match page. Such a cost isn't a match cost, so save_expense refuses it. Costs already saved stay.
-- =============================================================================

create or replace function public.save_expense(
  p_expense uuid, p_match uuid, p_amount_paise bigint, p_category public.expense_category,
  p_description text, p_paid_by uuid, p_split_type public.split_type, p_sharers jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_team  uuid := public.assert_manager_of_match(p_match);
  v_id    uuid := p_expense;
  v_count int;
  v_parts int;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be more than zero'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and player_id = p_paid_by) then
    raise exception 'The person who paid must be in the team';
  end if;

  create temp table if not exists _sharers (
    player_id uuid, adjustment public.share_adjustment, fixed_paise bigint, reason text
  ) on commit drop;
  delete from _sharers where true;
  insert into _sharers
    select (x ->> 'player_id')::uuid,
           coalesce(nullif(x ->> 'adjustment', ''), 'none')::public.share_adjustment,
           (x ->> 'fixed_paise')::bigint,
           nullif(btrim(x ->> 'reason'), '')
    from jsonb_array_elements(coalesce(p_sharers, '[]'::jsonb)) as x;

  select count(*), count(distinct player_id) into v_count, v_parts from _sharers;
  if v_count <> v_parts then raise exception 'A player appears twice in this expense'; end if;
  if exists (select 1 from _sharers s where not exists (
    select 1 from public.match_participants where match_id = p_match and player_id = s.player_id)) then
    raise exception 'Only players marked as playing can share an expense';
  end if;
  if p_split_type <> 'all' and v_count = 0 then raise exception 'Pick at least one player for this expense'; end if;
  if p_split_type = 'single' and v_count <> 1 then
    raise exception 'A single-player expense needs exactly one player';
  end if;
  -- A player paying for himself: nothing to split (owner, 10 Dec 2026).
  if p_split_type = 'single' and exists (select 1 from _sharers where player_id = p_paid_by) then
    raise exception 'They paid for their own cost, so there is nothing to split. No need to add it';
  end if;
  if exists (select 1 from _sharers where adjustment = 'fixed' and (fixed_paise is null or fixed_paise < 0)) then
    raise exception 'A reduced fee must be zero or more';
  end if;

  if v_id is null then
    insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by)
    values (p_match, v_team, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type, public.me())
    returning id into v_id;
  else
    update public.expenses
       set amount_paise = p_amount_paise, category = p_category, description = nullif(btrim(p_description), ''),
           paid_by = p_paid_by, split_type = p_split_type, updated_at = now()
     where id = v_id and match_id = p_match;
    if not found then raise exception 'Expense not found in this match'; end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, player_id, adjustment, fixed_paise, adjustment_reason)
  select v_id, player_id, adjustment,
         case when adjustment = 'fixed' then fixed_paise end,
         case when adjustment <> 'none' then reason end
  from _sharers;
  perform public.resplit_expense(v_id);
  update public.matches set updated_at = now() where id = p_match;

  -- Log reductions and waivers with the reason, so everyone can see who changed what.
  if exists (select 1 from _sharers where adjustment <> 'none') then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    select v_team, public.me(), 'adjust_shares', 'expenses', v_id,
           jsonb_agg(jsonb_build_object('player_id', player_id, 'adjustment', adjustment,
                                        'fixed_paise', fixed_paise, 'reason', reason))
    from _sharers where adjustment <> 'none';
  end if;
  return v_id;
end;
$$;
