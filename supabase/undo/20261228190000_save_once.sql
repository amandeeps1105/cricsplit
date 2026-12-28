-- Undo of 20261228190000_save_once.sql.
-- Puts back: saving a cost and recording a payment as before (only the 15-second check stops repeats).
-- Data lost: nothing players entered. The list of form numbers (kept 7 days) goes; costs and payments stay.
-- Website: works with either version, so nothing to roll back first.
begin;

CREATE OR REPLACE FUNCTION public.save_expense(p_expense uuid, p_match uuid, p_amount_paise bigint, p_category expense_category, p_description text, p_paid_by uuid, p_split_type split_type, p_sharers jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.record_payment(p_team uuid, p_player uuid, p_amount_paise bigint, p_direction payment_direction, p_method payment_method, p_paid_at timestamp with time zone, p_note text DEFAULT NULL::text, p_proof text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := public.require_me();
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  if p_method <> 'upi' then v_proof := null; end if;
  if p_direction = 'out' and p_method = 'upi' and v_proof is null then
    raise exception 'Add the screenshot of the UPI payment you sent';
  end if;
  if p_direction = 'in' then perform public.check_advance(p_team, p_player, p_amount_paise, false); end if;
  if v_proof is not null then v_hash := public.take_payment_proof_for(v_proof, p_team, p_player, v_me); end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by,
     proof_path, proof_hash, proof_added_at)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me,
     v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$function$;

drop function if exists public.tell_once(uuid);
drop function if exists public.remember_save(text, text, uuid);
drop function if exists public.saved_before(text, text);
drop function if exists public.save_key();
drop table if exists public.save_keys;

commit;
