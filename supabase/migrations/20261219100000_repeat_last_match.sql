-- =============================================================================
-- Repeat last match (owner, 19 Dec 2026; docs/NEXT-BUILDS.md W26).
--
-- Creates a draft match together with its usual costs, all or nothing: if one cost is refused, no match is left
-- behind. Every rule stays in create_match and save_expense (captain/treasurer only, team open, players and payer in
-- the team, amounts above zero, limits, double saves). Costs are always shared by Everyone, with no waivers or
-- reduced fees. Nobody owes anything until the match is finalized.
-- p_costs: [{"category": "ground", "description": null, "amount_paise": 120000}, ...]
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create function public.create_match_with_costs(
  p_team uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[], p_paid_by uuid, p_costs jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_match uuid;
  c       jsonb;
begin
  if jsonb_typeof(coalesce(p_costs, '[]'::jsonb)) <> 'array' then raise exception 'Those costs could not be read'; end if;
  if jsonb_array_length(coalesce(p_costs, '[]'::jsonb)) > 20 then raise exception 'Add up to 20 costs at a time'; end if;
  v_match := public.create_match(p_team, p_match_date, p_opponent, p_venue, p_players);
  for c in select x from jsonb_array_elements(coalesce(p_costs, '[]'::jsonb)) with ordinality t(x, i) order by i loop
    perform public.save_expense(null, v_match, (c ->> 'amount_paise')::bigint, (c ->> 'category')::public.expense_category,
                                c ->> 'description', p_paid_by, 'all', '[]'::jsonb);
  end loop;
  return v_match;
end;
$$;
revoke execute on function public.create_match_with_costs(uuid, date, text, text, uuid[], uuid, jsonb) from public, anon;
grant execute on function public.create_match_with_costs(uuid, date, text, text, uuid[], uuid, jsonb) to authenticated;
