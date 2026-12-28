-- =============================================================================
-- The fast read rules (20261228120000) show every person exactly the rows the plain rules did (owner's GO, 28 Dec 2026).
-- `test.plain_rows` holds the plain rules, word for word; it never changes unless the owner changes who may see what.
-- Runs after the other tests, over everyone and everything they made, plus one of each kind of person below.
-- =============================================================================
\echo '== the read rules: old against new, for everyone'
reset role;

-- What the plain rules allow the person who is logged in (read past the rules on purpose, by the tests' owner).
create function test.plain_rows() returns table (tab text, k text)
language sql stable security definer set search_path = public as $$
  select 'profiles', p.id::text from profiles p where can_view_player(p.id)
  union all select 'teams', t.id::text from teams t where is_member(t.id) or is_admin()
  union all select 'team_members', m.team_id::text || m.player_id from team_members m where is_member(m.team_id) or is_admin()
  union all select 'matches', m.id::text from matches m where is_member(m.team_id) or is_admin()
  union all select 'match_participants', x.match_id::text || x.player_id from match_participants x
    where exists (select 1 from matches m where m.id = x.match_id and (is_member(m.team_id) or is_admin()))
  union all select 'expenses', e.id::text from expenses e where is_member(e.team_id) or is_admin()
  -- The two "exists" read costs through their own rule: only his teams' (or the admin).
  union all select 'expense_shares', s.expense_id::text || s.player_id from expense_shares s
    where can_view_player(s.player_id)
       or exists (select 1 from expenses e where e.id = s.expense_id and is_manager(e.team_id) and (is_member(e.team_id) or is_admin()))
       or exists (select 1 from expenses e join match_participants mp on mp.match_id = e.match_id
                   where e.id = s.expense_id and mp.player_id = me() and (is_member(e.team_id) or is_admin()))
  union all select 'payments', p.id::text from payments p where can_view_player(p.player_id) or is_manager(p.team_id)
  union all select 'audit_log', a.id::text from audit_log a
    where is_admin() or is_manager(a.team_id) or (is_member(a.team_id) and a.entity in ('matches', 'expenses'))
  union all select 'money_transfers', h.id::text from money_transfers h
    where is_manager(h.team_id) or is_admin() or me() = h.from_player or me() = h.to_player
  union all select 'notifications', n.id::text from notifications n where n.player_id = me()
$$;
-- What he really gets: runs as him, through the rules.
create function test.seen_rows() returns table (tab text, k text)
language sql stable security invoker as $$
  select 'profiles', id::text from public.profiles
  union all select 'teams', id::text from public.teams
  union all select 'team_members', team_id::text || player_id from public.team_members
  union all select 'matches', id::text from public.matches
  union all select 'match_participants', match_id::text || player_id from public.match_participants
  union all select 'expenses', id::text from public.expenses
  union all select 'expense_shares', expense_id::text || player_id from public.expense_shares
  union all select 'payments', id::text from public.payments
  union all select 'audit_log', id::text from public.audit_log
  union all select 'money_transfers', id::text from public.money_transfers
  union all select 'notifications', id::text from public.notifications
$$;
grant execute on function test.plain_rows(), test.seen_rows() to authenticated;

-- One of each: a team with a captain, a treasurer, a player, a former player and someone on hold; an outsider; a banned player.
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data)
select ('d7000000-0000-0000-0000-00000000000' || n)::uuid, '91987654320' || n, now(), now(), jsonb_build_object('full_name', w)
  from (values (1, 'Rule Captain'), (2, 'Rule Treasurer'), (3, 'Rule Player'), (4, 'Rule Former'), (5, 'Rule Outsider'), (6, 'Rule Banned'), (7, 'Rule Holdcap')) v(n, w);
create temp table kinds as select substr(full_name, 6) as kind, id, auth_user_id from public.profiles where auth_user_id::text like 'd7000000%';
select test.eq((select count(*)::int from kinds), 7, 'seven kinds of people');
set session_replication_role = replica;
do $do$
declare c uuid := (select id from kinds where kind = 'Captain'); tr uuid := (select id from kinds where kind = 'Treasurer');
        pl uuid := (select id from kinds where kind = 'Player'); fo uuid := (select id from kinds where kind = 'Former');
        ba uuid := (select id from kinds where kind = 'Banned'); hc uuid := (select id from kinds where kind = 'Holdcap'); t uuid; m uuid; e uuid; cap uuid;
begin
  foreach cap in array array[c, hc] loop
    insert into public.teams (name, captain_id, treasurer_id) values ('Rules ' || left(cap::text, 4), cap, case when cap = c then tr end) returning id into t;
    insert into public.team_members (team_id, player_id, status, left_at) values (t, cap, 'active', null), (t, tr, 'active', null), (t, pl, 'active', null), (t, fo, 'removed', now()), (t, ba, 'active', null);
    insert into public.matches (team_id, match_date, opponent, status, finalized_at, first_finalized_at) values (t, current_date, 'X', 'finalized', now(), now()) returning id into m;
    insert into public.match_participants (match_id, player_id) values (m, pl), (m, fo);
    insert into public.expenses (match_id, team_id, amount_paise, category, paid_by, split_type) values (m, t, 20000, 'ground', cap, 'all') returning id into e;
    insert into public.expense_shares (expense_id, player_id, amount_paise) values (e, pl, 10000), (e, fo, 10000);
    insert into public.payments (team_id, player_id, amount_paise, direction, method, status, paid_at) values (t, pl, 10000, 'in', 'cash', 'claimed', now()), (t, fo, 500, 'in', 'cash', 'confirmed', now());
    insert into public.money_transfers (team_id, from_player, to_player, amount_paise, method) values (t, cap, tr, 100, 'cash'), (t, tr, fo, 100, 'cash');
    insert into public.audit_log (team_id, entity, action) values (t, 'matches', 'x'), (t, 'payments', 'x');
  end loop;
  update public.profiles set suspended_until = now() + interval '1 day' where id = hc;
  update public.profiles set banned_at = now() where id = ba;
end $do$;
set session_replication_role = origin;

create function test.compare(p_auth uuid) returns int language plpgsql as $$
declare v_bad text; v_n int;
begin
  perform test.login(p_auth);


  truncate rows_plain; truncate rows_seen;
  set local role authenticated;
  insert into rows_plain select * from test.plain_rows();
  insert into rows_seen select * from test.seen_rows();
  reset role;
  select string_agg(x.how || ' ' || x.tab || ' ' || x.n, ', ') into v_bad from (
    select 'too much:' as how, tab, count(*) as n from (select * from rows_seen except all select * from rows_plain) a group by tab
    union all select 'missing:', tab, count(*) from (select * from rows_plain except all select * from rows_seen) b group by tab) x;
  if v_bad is not null then raise exception 'CHECK FAILED read rules for %: %', p_auth, v_bad; end if;
  select count(*) into v_n from rows_seen;
  return v_n;
end;
$$;

create temp table rows_plain (tab text, k text);
create temp table rows_seen (tab text, k text);
grant all on rows_plain, rows_seen to authenticated;

-- Everyone who has a login, from every test file. The admin with a fresh code sees everything; others don't.
create temp table seen as select u.id, test.compare(u.id) as n from auth.users u;

select test.eq((select count(*) > 30 from seen), true, 'many people compared');
select test.eq((select n > 0 from seen join kinds on auth_user_id = seen.id where kind = 'Captain'), true, 'a captain sees rows');
select test.eq((select n > 0 from seen join kinds on auth_user_id = seen.id where kind = 'Former'), true, 'a former player still sees his history');
select test.eq((select n from seen join kinds on auth_user_id = seen.id where kind = 'Banned'), 0, 'a banned player sees nothing');
select test.eq((select n > 0 from seen join public.profiles p on p.auth_user_id = seen.id where p.is_admin order by n desc limit 1), true, 'the admin sees rows');

-- A captain on hold keeps his own team's list but not what only a manager sees; an ended login sees nothing.
select test.login((select auth_user_id from kinds where kind = 'Holdcap'));
select test.eq(public.my_managed_team_ids(), '{}'::uuid[], 'on hold: runs no team');
select test.eq(cardinality(public.my_team_ids()), 1, 'on hold: still in his team');
select set_config('request.jwt.claim.session_id', gen_random_uuid()::text, false);
select test.eq(public.my_team_ids() || public.my_managed_team_ids() || public.my_player_ids(), '{}'::uuid[], 'an ended login: nothing');
set role authenticated;
select test.eq((select count(*)::int from test.seen_rows()), 0, 'an ended login sees no rows');
reset role;
select set_config('request.jwt.claim.session_id', '', false), set_config('request.jwt.claim.sub', '', false);
set role anon;
do $do$ begin
  begin perform public.my_team_ids(); raise exception 'EXPECTED FAILURE'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.teams; raise exception 'EXPECTED FAILURE'; exception when insufficient_privilege then null; end;
end $do$;
reset role;
\echo 'read_rules_test.sql: all checks passed'
