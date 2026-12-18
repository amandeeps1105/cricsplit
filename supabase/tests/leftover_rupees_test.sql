-- Leftover rupees are shared out ₹1 each (18 Dec 2026): captain first, then down the match's player list (A to Z,
-- capitals ignored). End to end, through save_expense and add_adjustment. Runs after take_back_test.sql.
\set QUIET on
set client_min_messages = warning;

reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9fa0000-0000-0000-0000-000000000001', '919300970001', now(), now(), '{"full_name":"Mohan Lal"}');
insert into test.ids select 'left_cap', id from public.profiles where auth_user_id = 'c9fa0000-0000-0000-0000-000000000001';
set role authenticated;
select test.login('c9fa0000-0000-0000-0000-000000000001');
insert into test.ids select 'left_team', public.create_team('Leftover XI');
-- Added out of order, with mixed capitals.
select public.add_player(test.id('left_team'), 'Zubin Rao', '9300970002');
select public.add_player(test.id('left_team'), 'dev Anand', '9300970003');
select public.add_player(test.id('left_team'), 'Bala Iyer', '9300970004');
select public.add_player(test.id('left_team'), 'Esha Roy', '9300970005');
reset role;
insert into test.ids select 'left_' || lower(split_part(p.full_name, ' ', 1)), p.id
  from public.team_members tm join public.profiles p on p.id = tm.player_id
  where tm.team_id = test.id('left_team') and p.id <> test.id('left_cap');

create function test.split_text(p_expense uuid) returns text language sql stable security definer set search_path = public as $$
  select string_agg(split_part(p.full_name, ' ', 1) || ' ' || s.amount_paise, ', ' order by lower(p.full_name))
  from public.expense_shares s join public.profiles p on p.id = s.player_id where s.expense_id = p_expense $$;
grant execute on function test.split_text(uuid) to authenticated;
set role authenticated;
select test.login('c9fa0000-0000-0000-0000-000000000001');

insert into test.ids select 'left_m', public.create_match(test.id('left_team'), current_date, 'Spare CC', 'Ground 1',
  array[test.id('left_cap'), test.id('left_zubin'), test.id('left_dev'), test.id('left_bala'), test.id('left_esha')]);

-- ₹53.75 among 5: ₹10 each, ₹3.75 left. Mohan (captain) ₹1 and the 75 paise, then Bala and Dev ("dev" sorts as D).
insert into test.ids select 'left_e1', public.save_expense(null, test.id('left_m'), 5375, 'ground', null, test.id('left_cap'), 'all', '[]'::jsonb);
select test.eq(test.split_text(test.id('left_e1')), 'Bala 1100, dev 1100, Esha 1000, Mohan 1175, Zubin 1000', 'captain first, then A to Z');

-- Food without the captain, paid by Zubin: the payer first, then A to Z.
insert into test.ids select 'left_e2', public.save_expense(null, test.id('left_m'), 3200, 'food', null, test.id('left_zubin'), 'selected',
  jsonb_build_array(jsonb_build_object('player_id', test.id('left_zubin')), jsonb_build_object('player_id', test.id('left_esha')),
                    jsonb_build_object('player_id', test.id('left_dev'))));
select test.eq(test.split_text(test.id('left_e2')), 'dev 1100, Esha 1000, Zubin 1100', 'no captain: the person who paid first');

-- Bala's match fee waived: he is skipped, the ₹1s move down the list (₹53.75 among 4: ₹13 each, ₹1.75 left).
select public.set_participant_waiver(test.id('left_m'), test.id('left_bala'), true, 'Player of the match');
select test.eq(test.split_text(test.id('left_e1')), 'Bala 0, dev 1300, Esha 1300, Mohan 1475, Zubin 1300', 'waived player gets no extra rupee');
select public.save_expense(test.id('left_e1'), test.id('left_m'), 5500, 'ground', null, test.id('left_cap'), 'all', '[]'::jsonb);
select test.eq(test.split_text(test.id('left_e1')), 'Bala 0, dev 1400, Esha 1400, Mohan 1400, Zubin 1300', '₹55 among 4: three ₹14, one ₹13');
select public.finalize_match(test.id('left_m'));

-- An extra cost on the archived match follows the same order: ₹23 among 4, ₹3 left.
reset role;
update public.matches set archived_at = now(), first_finalized_at = now() - interval '40 days' where id = test.id('left_m');
set role authenticated;
select test.login('c9fa0000-0000-0000-0000-000000000001');
insert into test.ids select 'left_adj', public.add_adjustment(test.id('left_m'), 'extra', 2300, 'balls', 'Forgot the balls', test.id('left_cap'));
reset role;
select test.eq((select string_agg(split_part(p.full_name, ' ', 1) || ' ' || (x ->> 'amount_paise'), ', ' order by lower(p.full_name))
                  from public.match_adjustments a, jsonb_array_elements(a.shares) x join public.profiles p on p.id = (x ->> 'player_id')::uuid
                 where a.id = test.id('left_adj')), 'dev 600, Esha 600, Mohan 600, Zubin 500', 'extra cost: same order');

select test.eq(has_function_privilege('authenticated', 'public.name_key(text)', 'execute'), false, 'name_key is internal');
select test.eq(has_function_privilege('authenticated', 'public.resplit_expense(uuid)', 'execute'), false, 'resplit_expense is still internal');
select test.eq(has_function_privilege('anon', 'public.add_adjustment(uuid,text,bigint,public.expense_category,text,uuid,uuid[],boolean)', 'execute'), false, 'add_adjustment still needs a login');
set role authenticated;
\echo 'leftover rupees tests passed'
