-- =============================================================================
-- Rounding goes to the captain (owner, 10 Dec 2026).
--
-- Each player on a normal share is now rounded DOWN to the rupee, and the rupee or two left over goes to the
-- captain (else the person who paid, else a fixed fallback). Before, shares were rounded to the NEAREST rupee,
-- so the captain could pay less than everyone else: ₹56 among 5 with one player reduced to ₹10 gave the
-- other three ₹12 each and the captain ₹10. Now: ₹11, ₹11, ₹11 and the captain ₹13.
--
-- compute_split must stay identical to allocate() in shared/money/split.ts (supabase/tests/split_parity.mjs).
-- Finalized matches keep their amounts; draft matches are re-split once, below.
-- =============================================================================

create or replace function public.compute_split(p_amount bigint, p_sharers jsonb, p_absorbers uuid[])
returns table (player_id uuid, amount_paise bigint)
language plpgsql immutable set search_path = public as $$
declare
  v_fixed bigint;
  v_n     bigint;
  v_rem   bigint;
  v_per   bigint := 0;
  v_diff  bigint := 0;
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
    -- Round down to the rupee per head (integer maths only); the absorber takes what's left (never negative).
    v_per := (v_rem / (v_n * 100)) * 100;
    v_diff := v_rem - v_per * v_n;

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
    select (x ->> 'player_id')::uuid,
           case x ->> 'mode'
             when 'fixed'  then (x ->> 'fixed_paise')::bigint
             when 'waived' then 0::bigint
             else v_per + case when x ->> 'player_id' = v_abs then v_diff else 0 end
           end
    from jsonb_array_elements(p_sharers) x;
end;
$$;

-- Draft matches (bills not sent yet) pick up the new rounding now. Finalized matches keep their amounts.
do $$
declare v uuid;
begin
  for v in select id from public.matches where status = 'draft' loop
    perform public.resplit_match(v);
  end loop;
end $$;
