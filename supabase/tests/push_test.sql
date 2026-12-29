-- Push notifications (29 Dec 2026, app 0.6.0). Runs after save_once_test.sql.
\set QUIET on
set client_min_messages = warning;

reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data)
select ('fadd0000-0000-0000-0000-00000000000' || i)::uuid, '91930099130' || i, now(), now(), jsonb_build_object('full_name', n)
  from unnest(array['Push One', 'Push Two']) with ordinality x(n, i);
insert into test.ids select 'pu_' || right(auth_user_id::text, 1), id from public.profiles where auth_user_id::text like 'fadd0000%';
create function test.pu(i int) returns void language sql as $$ select test.login(('fadd0000-0000-0000-0000-00000000000' || i)::uuid) $$;
grant execute on function test.pu(int) to authenticated;

-- Registering: only a real push address, only when logged in, and the table stays closed.
set role authenticated;
select test.pu(1);
select test.expect_error($q$select public.register_push_token('not a token', 'android')$q$, 'isn''t a push address');
select test.expect_error($q$select public.register_push_token('ExponentPushToken[abcdefghijkl]', 'windows')$q$, 'Unknown phone');
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaa1]', 'android');
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaa1]', 'android');
select test.expect_error($q$select * from public.push_tokens$q$, 'permission denied');
select test.expect_error($q$select public.push_targets(gen_random_uuid())$q$, 'permission denied');
reset role;
select test.eq((select count(*) from public.push_tokens where player_id = test.id('pu_1')), 1::bigint, 'one phone, registered twice');

-- At most 5 phones each.
set role authenticated;
select test.pu(1);
select public.register_push_token('ExponentPushToken[bbbbbbbbbbbb' || i || ']', 'android') from generate_series(1, 6) i;
reset role;
select test.eq((select count(*) from public.push_tokens where player_id = test.id('pu_1')), 5::bigint, 'five phones at most');

-- A phone that changes hands moves to the new player.
set role authenticated;
select test.pu(2);
select public.register_push_token('ExponentPushToken[bbbbbbbbbbbb6]', 'ios');
reset role;
select test.eq((select player_id from public.push_tokens where token = 'ExponentPushToken[bbbbbbbbbbbb6]'), test.id('pu_2'), 'phone moved');

-- Where a bell item goes: his phones; not a switched-off group; account safety always.
insert into public.notifications (id, player_id, kind, title, body, link)
values ('fadd0000-0000-0000-0000-0000000000a1', test.id('pu_2'), 'payment_approved', 'Payment approved', '₹300 to Office XI.', '/payments'),
       ('fadd0000-0000-0000-0000-0000000000a2', test.id('pu_2'), 'account_changed', 'Your number changed', 'Was this you?', '/profile');
select test.eq((select count(*) from public.push_targets('fadd0000-0000-0000-0000-0000000000a1')), 1::bigint, 'payments: to his phone');

set role authenticated;
select test.pu(2);
select test.expect_error($q$select public.set_push_group('account', false)$q$, 'can''t be switched off');
select public.set_push_group('payments', false);
select public.set_push_group('payments', false);
select test.eq(public.my_push_off(), array['payments']::text[], 'payments off');
reset role;
select test.eq((select count(*) from public.push_targets('fadd0000-0000-0000-0000-0000000000a1')), 0::bigint, 'payments off: no push');
select test.eq((select count(*) from public.push_targets('fadd0000-0000-0000-0000-0000000000a2')), 1::bigint, 'account safety still comes');
set role authenticated;
select test.pu(2);
select public.set_push_group('payments', true);
select test.eq(public.my_push_off(), '{}'::text[], 'payments back on');

-- Logging out: only his own phone can be dropped.
select test.pu(1);
select public.forget_push_token('ExponentPushToken[bbbbbbbbbbbb6]');
select test.pu(2);
select public.forget_push_token('ExponentPushToken[bbbbbbbbbbbb6]');
reset role;
select test.eq((select count(*) from public.push_tokens where player_id = test.id('pu_2')), 0::bigint, 'forgotten on logout');

-- Groups.
select test.eq(public.push_group('payment_to_approve'), 'payments', 'group: payments');
select test.eq(public.push_group('availability_asked'), 'matches', 'group: matches');
select test.eq(public.push_group('join_request'), 'team', 'group: team');
select test.eq(public.push_group('team_request_approved'), 'cricsplit', 'group: cricsplit');

\echo 'push tests passed'
