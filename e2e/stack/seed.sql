-- Tests create teams and matches as ordinary players: switch creation on (the app starts with it off).
update public.app_settings set on_value = true;
-- Many tests give one person several teams: the one-team rule has its own test (launch_rules_test.sql, 37-launch-rules.spec.ts).
update public.app_settings set on_value = false where key = 'one_team_only';
-- Tests do many things quickly as the same people: lift the per-person limits (one test lowers one again).
update public.rate_limits set max_count = 100000;

-- Test data for the end-to-end tests. Made up people and numbers only.
--
-- Logins (auth user id -> person):
--   ...01 Amandeep Singh  captain of Office XI, player in Weekend Warriors
--   ...02 Vikram Rao      treasurer of Office XI
--   ...03 Rahul Sharma    player in Office XI (owes money)
--   ...05 Kabir Mehta     captain of Weekend Warriors
--   ...07 Neha Kapoor     player in Office XI (paid up)
--   ...08 Olivia Dsouza   registered, in no team
--   ...09 Admin Tester    app admin, in no team
\set ON_ERROR_STOP 1

insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001', '919000000001', now(), '{"full_name":"Amandeep Singh"}'),
 ('a0000000-0000-0000-0000-000000000002', '919000000002', now(), '{"full_name":"Vikram Rao"}'),
 ('a0000000-0000-0000-0000-000000000003', '919000000003', now(), '{"full_name":"Rahul Sharma"}'),
 ('a0000000-0000-0000-0000-000000000005', '919000000005', now(), '{"full_name":"Kabir Mehta"}'),
 ('a0000000-0000-0000-0000-000000000007', '919000000007', now(), '{"full_name":"Neha Kapoor"}'),
 ('a0000000-0000-0000-0000-000000000008', '919000000008', now(), '{"full_name":"Olivia Dsouza"}'),
 ('a0000000-0000-0000-0000-000000000009', '919000000009', now(), '{"full_name":"Admin Tester"}');

update public.profiles set is_admin = true where auth_user_id = 'a0000000-0000-0000-0000-000000000009';
-- The admin's email (each new admin login also needs a code sent there).
update auth.users set email = 'admin@cricsplit.test', email_confirmed_at = now() where id = 'a0000000-0000-0000-0000-000000000009';

create or replace function pg_temp.as_user(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false)
$$;
set role authenticated;

-- Everyone has accepted the privacy step and set a UPI ID.
do $$
declare r record;
begin
  for r in select * from (values
    ('01', 'Amandeep Singh', 'amandeep@okhdfc'), ('02', 'Vikram Rao', 'vikram@okaxis'),
    ('03', 'Rahul Sharma', 'rahul@ybl'), ('05', 'Kabir Mehta', 'kabir@oksbi'),
    ('07', 'Neha Kapoor', 'neha@okicici'), ('08', 'Olivia Dsouza', ''), ('09', 'Admin Tester', '')
  ) v(n, name, upi) loop
    perform pg_temp.as_user('a0000000-0000-0000-0000-0000000000' || r.n);
    perform public.accept_history_visibility();
    perform public.update_my_profile(r.name, r.upi);
  end loop;
end $$;

-- Office XI: captain Amandeep, treasurer Vikram, 11 players.
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
do $$
declare t uuid; m uuid; a uuid := public.me(); v uuid; r uuid; s uuid; d uuid; n uuid;
  others uuid[] := '{}'; nm text; i int := 0; all_p uuid[];
begin
  t := public.create_team('Office XI');
  v := public.add_player(t, 'Vikram Rao', '9000000002');
  r := public.add_player(t, 'Rahul Sharma', '9000000003');
  s := public.add_player(t, 'Sunil Verma', '9000000004');
  d := public.add_player(t, 'Deepak Nair', '9000000006');
  n := public.add_player(t, 'Neha Kapoor', '9000000007');
  foreach nm in array array['Arjun Das', 'Karan Gill', 'Manish Jain', 'Rohit Pillai', 'Imran Khan'] loop
    i := i + 1;
    others := others || public.add_player(t, nm, '90000001' || lpad(i::text, 2, '0'));
  end loop;
  perform public.set_treasurer(t, v);
  all_p := array[a, v, r, s, d, n] || others;

  -- A finalized match two days ago, with every kind of split.
  m := public.create_match(t, current_date - 2, 'Infosys', 'Sector 21 ground', all_p);
  perform public.save_expense(null, m, 660000, 'ground', 'Ground fee', a, 'all',
    jsonb_build_array(jsonb_build_object('player_id', d, 'adjustment', 'fixed', 'fixed_paise', 30000, 'reason', 'Short this week')));
  perform public.save_expense(null, m, 120000, 'balls', 'Two new balls', v, 'all', '[]');
  perform public.save_expense(null, m, 180000, 'food', 'Lunch', v, 'selected',
    (select jsonb_agg(jsonb_build_object('player_id', x)) from unnest(array[a, v, r, s, d, n] || others[1:3]) x));
  perform public.save_expense(null, m, 6000, 'drinks', 'Extra cold drink', v, 'single', jsonb_build_array(jsonb_build_object('player_id', r)));
  perform public.set_participant_waiver(m, s, true, 'Player of the match');
  perform public.finalize_match(m);
end $$;

-- Neha paid in cash; the treasurer recorded it.
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select public.record_payment(t.id, p.id,
  (select balance_paise from public.team_dues(t.id) where player_id = p.id), 'in', 'cash', now() - interval '1 day', 'Cash at ground')
from public.teams t, public.profiles p where t.name = 'Office XI' and p.full_name = 'Neha Kapoor';

-- A draft match for next week.
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
do $$
declare t uuid := (select id from public.teams where name = 'Office XI'); m uuid;
begin
  m := public.create_match(t, current_date + 5, 'TCS', 'Gymkhana',
    (select array_agg(player_id) from public.team_members where team_id = t and status = 'active'));
  perform public.save_expense(null, m, 550000, 'ground', null, public.me(), 'all', '[]');
end $$;

-- Weekend Warriors: captain Kabir; Amandeep plays here and owes for one match.
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
do $$
declare t uuid; m uuid; k uuid := public.me(); a uuid;
begin
  t := public.create_team('Weekend Warriors');
  a := public.add_player(t, 'Amandeep Singh', '9000000001');
  m := public.create_match(t, current_date - 6, 'Wipro', 'Test Ground', array[k, a]);
  perform public.save_expense(null, m, 140000, 'ground', null, k, 'all', '[]');
  perform public.finalize_match(m);
end $$;

reset role;
select public.refresh_all_pay_grades();
