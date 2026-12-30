-- App speed (30 Dec 2026): one answer per screen says exactly what the separate questions say, to exactly the same people.
-- Runs last, over everything the other tests left behind. Uses the test helpers.
\set QUIET on
set client_min_messages = warning;

-- Whose turn: every player with a login; for him, every team and match.
create or replace function test.piece(q text) returns jsonb language plpgsql security invoker as $$
declare r jsonb;
begin
  execute q into r; return r;
exception when insufficient_privilege or raise_exception then return null;   -- refused: null, as in the packet
end;
$$;
create or replace function test.sorted(j jsonb) returns jsonb language sql immutable as $$
  select case when jsonb_typeof(j) = 'array' then (select coalesce(jsonb_agg(v order by v::text), '[]') from jsonb_array_elements(j) v) else j end;
$$;
create or replace function test.check_screen(p_screen text, p_id uuid) returns int language plpgsql security invoker as $$
declare v jsonb; k text; fn text; id text; want jsonb; n int := 0; args text;
begin
  -- An account on hold is refused as a whole, as player_dues() refuses it; the app then asks one by one, as before.
  begin v := public.app_screen(p_screen, p_id);
  exception when others then if sqlerrm ~* 'hold' then return 0; else raise; end if; end;
  if v is null then return 0; end if;
  for k in select jsonb_object_keys(v) loop
    fn := split_part(k, ':', 1); id := nullif(split_part(k, ':', 2), '');
    if id is null and fn not in ('me', 'is_admin', 'is_admin_account', 'can_i_create_teams', 'one_team_stops_me', 'team_start_approved', 'player_dues', 'my_questioned_adjustments', 'my_join_requests') then continue; end if;
    args := coalesce(quote_literal(id) || '::uuid', '');
    if (select proretset from pg_proc where pronamespace = 'public'::regnamespace and proname = fn) then
      want := test.piece(format('select coalesce(jsonb_agg(to_jsonb(r)), ''[]'') from public.%I(%s) r', fn, args));
    else
      want := test.piece(format('select to_jsonb(public.%I(%s))', fn, args));
    end if;
    if test.sorted(want) is distinct from test.sorted(nullif(v -> k, 'null'::jsonb)) then
      raise exception 'app_screen(%, %) says something else for %: % / %', p_screen, p_id, k, left((v -> k)::text, 300), left(want::text, 300);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;
grant execute on all functions in schema test to authenticated;
create table test.who as select row_number() over () n, p.id, p.auth_user_id from public.profiles p where p.auth_user_id is not null and p.deleted_at is null;
create table test.what as select 'team' k, id from public.teams union all select 'match', id from public.matches;
grant select on test.who, test.what to authenticated;

do $$
declare w record; x record; s text; n int := 0;
begin
  for w in select * from test.who loop
    execute 'reset role'; perform test.login(w.auth_user_id); execute 'set local role authenticated';
    n := n + test.check_screen('home', null);
    for x in select * from test.what loop
      if x.k = 'match' then n := n + test.check_screen('match', x.id);
      else foreach s in array array['team', 'squad', 'payments'] loop n := n + test.check_screen(s, x.id); end loop; end if;
      -- Somebody else's team or match: nothing at all.
      if x.k = 'team' and not (public.is_member(x.id) or public.is_admin()) and public.app_screen('payments', x.id) is not null then raise exception 'a stranger got a team'; end if;
    end loop;
  end loop;
  execute 'reset role';
  if n < 1000 then raise exception 'too little compared: %', n; end if;
end;
$$;

-- The faster team-wide answers still follow the rule for one payment and one player.
do $$
declare t record; r record; n int := 0;
begin
  for t in select tm.id, p.auth_user_id from public.teams tm join public.profiles p on p.id = tm.captain_id where p.auth_user_id is not null loop
    perform test.login(t.auth_user_id);
    if not public.is_manager(t.id) then continue; end if;
    for r in select * from public.team_reverse_until(t.id) loop
      n := n + 1;
      if r.reverse_until is distinct from public.payment_reverse_until(r.payment_id) then raise exception 'reverse until differs for %', r.payment_id; end if;
    end loop;
    for r in select m.payment_id, m.matches, (select count(*) from public.payment_match_ids(m.payment_id)) as k from public.team_payment_matches(t.id) m loop
      if jsonb_array_length(r.matches) <> r.k then raise exception 'matches of a payment differ for %', r.payment_id; end if;
    end loop;
  end loop;
  if n < 10 then raise exception 'too few payments compared: %', n; end if;
end;
$$;

-- Logged out, or a screen that doesn't exist: nothing. Never a real UPI ID.
select test.eq((select has_function_privilege('anon', 'public.app_screen(text, uuid)', 'execute')), false, 'app_screen: not without a login');
select test.eq((select prosecdef from pg_proc where proname = 'app_screen'), false, 'app_screen: runs with the player''s own rights');
select test.eq((select prosrc ~ 'upi_for_payment|decrypt_upi|my_private_details' from pg_proc where proname = 'app_screen'), false, 'app_screen: no real UPI ID');
