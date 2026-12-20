-- CricSplit BETA: test data. Run in the Beta project's SQL Editor AFTER you have
-- logged in to beta.cricsplit.com once with your own number (and finished the welcome step).
-- Never run this on the live project.
--
-- Makes you admin of Beta and creates "Sky Hawks (Beta)" with 10 test players
-- (made-up numbers 90000 00011 to 90000 00020) and three matches:
--   Thunder XI       2 weeks ago, everyone paid (Settled)
--   Royal Strikers   last week, 4 of 10 paid (Collecting)
--   Next Opponent    in 3 days, no costs yet (Draft)

do $$
declare
  v_auth uuid;
  v_me uuid;
  v_team uuid;
  v_players uuid[] := '{}';
  v_match uuid;
  v_share bigint;
  i int;
  p uuid;
begin
  if exists (select 1 from public.teams where name = 'Sky Hawks (Beta)') then
    raise exception 'Test data is already there (Sky Hawks (Beta) exists). Nothing changed.';
  end if;
  -- Guard: this must be the Beta project. It has exactly one login: yours.
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Expected exactly one login (yours). Is this the Beta project, and have you logged in to beta.cricsplit.com once?';
  end if;
  select id into v_auth from auth.users;
  select id into v_me from public.profiles where auth_user_id = v_auth;
  if v_me is null then raise exception 'Your profile is missing. Log in to beta.cricsplit.com once, then run this again.'; end if;

  -- Act as you for the rest of this script.
  perform set_config('request.jwt.claim.sub', v_auth::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_auth, 'role', 'authenticated')::text, true);

  update public.profiles set is_admin = true, history_consent_at = coalesce(history_consent_at, now()) where id = v_me;
  update public.app_settings set on_value = true where key <> 'give_up_open';  -- Beta: anyone may create teams and matches

  v_team := public.create_team('Sky Hawks (Beta)');
  for i in 1..10 loop
    v_players := v_players || public.add_player(v_team, 'Test Player ' || chr(64 + i), '90000000' || (10 + i)::text);
  end loop;

  -- 1. Two weeks ago: everyone paid.
  v_match := public.create_match(v_team, current_date - 14, 'Thunder XI', 'Test Ground 1', v_me || v_players[1:8]);
  perform public.save_expense(null, v_match, 450000, 'ground', 'Ground fee', v_me, 'all', '[]');
  perform public.finalize_match(v_match);
  foreach p in array v_players[1:8] loop
    select sum(s.amount_paise) into v_share from public.expense_shares s join public.expenses e on e.id = s.expense_id
      where e.match_id = v_match and s.player_id = p;
    perform public.record_payment(v_team, p, v_share, 'in', 'cash', now() - interval '12 days', null);
  end loop;

  -- 2. Last week: 4 of 10 paid.
  v_match := public.create_match(v_team, current_date - 7, 'Royal Strikers', 'Test Ground 2', v_me || v_players);
  perform public.save_expense(null, v_match, 500000, 'ground', 'Ground fee', v_me, 'all', '[]');
  perform public.save_expense(null, v_match, 60000, 'balls', 'Two balls', v_me, 'all', '[]');
  perform public.finalize_match(v_match);
  foreach p in array v_players[1:4] loop
    select sum(s.amount_paise) into v_share from public.expense_shares s join public.expenses e on e.id = s.expense_id
      where e.match_id = v_match and s.player_id = p;
    perform public.record_payment(v_team, p, v_share, 'in', 'cash', now() - interval '5 days', null);
  end loop;

  -- 3. Coming up: a draft with no costs yet.
  perform public.create_match(v_team, current_date + 3, 'Next Opponent', 'Test Ground 1', v_me || v_players);

  raise notice 'Beta test data ready: Sky Hawks (Beta) with 10 test players and 3 matches.';
end $$;
