-- Repeat last match (19 Dec 2026): the match and its Everyone costs are saved together, or not at all.
-- Runs after leftover_rupees_test.sql.
\set QUIET on
set client_min_messages = warning;

reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('caba0000-0000-0000-0000-000000000001', '919300980001', now(), now(), '{"full_name":"Repeat Captain"}'),
  ('caba0000-0000-0000-0000-000000000002', '919300980002', now(), now(), '{"full_name":"Repeat Player"}');
insert into test.ids select 'rep_cap', id from public.profiles where auth_user_id = 'caba0000-0000-0000-0000-000000000001';
insert into test.ids select 'rep_pl', id from public.profiles where auth_user_id = 'caba0000-0000-0000-0000-000000000002';
set role authenticated;
select test.login('caba0000-0000-0000-0000-000000000001');
insert into test.ids select 'rep_team', public.create_team('Repeat XI');
select public.add_player(test.id('rep_team'), 'Repeat Player', '9300980002');

insert into test.ids select 'rep_m', public.create_match_with_costs(test.id('rep_team'), current_date, 'First CC', 'Ground 1',
  array[test.id('rep_cap'), test.id('rep_pl')], test.id('rep_cap'),
  '[{"category":"ground","description":null,"amount_paise":100000},{"category":"balls","description":"Two balls","amount_paise":50000}]');
reset role;
select test.eq((select status::text from public.matches where id = test.id('rep_m')), 'draft', 'a repeated match is a draft');
select test.eq((select string_agg(category || ' ' || amount_paise || ' ' || split_type || ' ' || coalesce(description, '-'), ', ' order by amount_paise)
                  from public.expenses where match_id = test.id('rep_m')), 'balls 50000 all Two balls, ground 100000 all -', 'both costs, shared by Everyone');
select test.eq((select string_agg(distinct s.amount_paise::text || ' ' || s.adjustment, ', ') from public.expense_shares s
                  join public.expenses e on e.id = s.expense_id where e.match_id = test.id('rep_m') and e.category = 'ground'),
               '50000 none', 'split equally, no waivers');

-- One bad cost: nothing is saved, not even the match.
create function test.repeat_fails(p_costs jsonb, p_payer uuid, p_opponent text) returns text language plpgsql as $$
begin
  perform public.create_match_with_costs(test.id('rep_team'), current_date, p_opponent, 'Ground 1',
    array[test.id('rep_cap'), test.id('rep_pl')], p_payer, p_costs);
  return 'saved';
exception when others then return 'refused';
end $$;
grant execute on function test.repeat_fails(jsonb, uuid, text) to authenticated;
set role authenticated;
select test.login('caba0000-0000-0000-0000-000000000001');
select test.eq(test.repeat_fails('[{"category":"ground","amount_paise":100000},{"category":"balls","amount_paise":0}]', test.id('rep_cap'), 'Zero CC'), 'refused', 'a zero cost is refused');
select test.eq(test.repeat_fails('[{"category":"ground","amount_paise":100000}]', test.id('left_cap'), 'Payer CC'), 'refused', 'the payer must be in the team');
select test.eq(test.repeat_fails('{"category":"ground"}', test.id('rep_cap'), 'Object CC'), 'refused', 'costs must be a list');
select test.eq(test.repeat_fails((select jsonb_agg(jsonb_build_object('category', 'ground', 'amount_paise', 100 * i)) from generate_series(1, 21) i), test.id('rep_cap'), 'Many CC'), 'refused', 'at most 20 costs');
-- A player who isn't captain or treasurer can't.
select test.login('caba0000-0000-0000-0000-000000000002');
select test.eq(test.repeat_fails('[{"category":"ground","amount_paise":100000}]', test.id('rep_pl'), 'Player CC'), 'refused', 'players cannot create matches');
reset role;
select test.eq((select count(*)::text from public.matches where team_id = test.id('rep_team')), '1', 'refused: no match left behind');
select test.eq(has_function_privilege('anon', 'public.create_match_with_costs(uuid,date,text,text,uuid[],uuid,jsonb)', 'execute')::text, 'false', 'logged-out people cannot call it');
