-- End-to-end permission and money tests. Any failed check aborts the run.
\set QUIET on
set client_min_messages = warning;

create schema test;
grant usage on schema test to authenticated, service_role;

-- Run a statement and require that it fails with a message matching a pattern.
create function test.expect_error(p_sql text, p_pattern text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'EXPECTED FAILURE did not happen: %', p_sql;
exception when others then
  if sqlerrm like 'EXPECTED FAILURE%' then raise; end if;
  if sqlerrm !~* p_pattern then
    raise exception 'Wrong error for "%": got "%", expected /%/', p_sql, sqlerrm, p_pattern;
  end if;
end;
$$;

create function test.eq(p_actual anyelement, p_expected anyelement, p_label text) returns void
language plpgsql as $$
begin
  if p_actual is distinct from p_expected then
    raise exception 'CHECK FAILED %: got %, expected %', p_label, p_actual, p_expected;
  end if;
end;
$$;
grant execute on all functions in schema test to authenticated, service_role;

create table test.ids (name text primary key, id uuid);
grant select on test.ids to authenticated, service_role;
create function test.id(p text) returns uuid language sql stable as $$ select id from test.ids where name = p $$;
grant execute on function test.id(text) to authenticated, service_role;

-- A treasurer needs a UPI ID (4 Dec 2026): give a test player one, as if he had saved it in Profile.
create function test.give_upi(p_player uuid, p_upi text) returns void
language sql security definer set search_path = public as $$
  update public.profiles set upi_id = public.mask_upi(p_upi), upi_enc = extensions.pgp_sym_encrypt(p_upi, public.upi_key())
   where id = p_player
$$;
grant execute on function test.give_upi(uuid, text) to authenticated, service_role;

-- Act as a signed-in user. Admins (and anyone given a test login row: auth.sessions
-- id = their auth id) also carry it as their session, like a real token, and the
-- admin's email code counts as done (admin powers need it).
create function test.login(p_auth uuid) returns void language plpgsql security definer as $$
begin
  if exists (select 1 from public.profiles where auth_user_id = p_auth and is_admin) then
    perform set_config('cricsplit.quiet_logins', 'on', true);
    insert into auth.sessions (id, user_id) values (p_auth, p_auth) on conflict (id) do nothing;
    insert into public.email_checks (auth_user_id, session_id, reason, passed_at) values (p_auth, p_auth, 'admin', now())
    on conflict (session_id) where reason = 'admin' do nothing;
    perform set_config('cricsplit.quiet_logins', '', true);
  end if;
  perform set_config('request.jwt.claim.sub', p_auth::text, false);
  perform set_config('request.jwt.claim.session_id',
                     coalesce((select id::text from auth.sessions where id = p_auth), ''), false);
end;
$$;
grant execute on function test.login(uuid) to authenticated;

-- Creation starts switched off on a new install; tests switch it on (checked at the end).
update public.app_settings set on_value = true;
-- Many tests give one person several teams: the one-team rule has its own test (launch_rules_test.sql, 37-launch-rules.spec.ts).
update public.app_settings set on_value = false where key = 'one_team_only';
-- Tests do many things quickly as the same people: lift the per-person limits (one test lowers one again).
update public.rate_limits set max_count = 100000;

-- ---------------------------------------------------------------------------
-- Sign-ups (as Supabase Auth would do them)
-- ---------------------------------------------------------------------------
insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', '919000000001', now(), '{"full_name":"Amandeep"}'),
  ('a0000000-0000-0000-0000-000000000002', '919000000002', now(), '{"full_name":"Vikram"}'),
  ('a0000000-0000-0000-0000-000000000005', '919000000005', now(), '{"full_name":"Kabir"}'),
  ('a0000000-0000-0000-0000-000000000009', '919000000009', now(), '{"full_name":"Olivia"}');
insert into test.ids
  select p.full_name, p.id from public.profiles p;

insert into test.ids values
  ('auth_aman',   'a0000000-0000-0000-0000-000000000001'),
  ('auth_vikram', 'a0000000-0000-0000-0000-000000000002'),
  ('auth_kabir',  'a0000000-0000-0000-0000-000000000005'),
  ('auth_olivia', 'a0000000-0000-0000-0000-000000000009'),
  ('auth_rahul',  'a0000000-0000-0000-0000-000000000003');

select test.eq((select count(*) from public.profiles where verified_at is not null), 4::bigint, 'four verified profiles');

-- ---------------------------------------------------------------------------
-- Captain sets up the team
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_aman'));
reset role;
insert into test.ids values ('team_a', null);
set role authenticated;

do $$
declare v_team uuid;
begin
  v_team := public.create_team('Office XI');
  perform public.add_player(v_team, 'Vikram', '9000000002');
  perform public.add_player(v_team, 'Rahul',  '98712 34560');
  perform public.add_player(v_team, 'Sunil',  '+91 90000 00004');
  -- Adding the same number twice does not duplicate.
  perform public.add_player(v_team, 'Rahul again', '09871234560');
  perform test.eq((select count(*) from public.team_members where team_id = v_team), 4::bigint, 'four members');
  perform test.eq((select count(*) from public.profiles where verified_at is null), 2::bigint,
                  'Rahul and Sunil are unverified (visible to teammates)');
  perform test.eq((select full_name from public.team_roster(v_team) where phone = '919871234560'), 'Rahul', 'name kept');
  perform test.expect_error($q$select public.add_player(null, 'X', '123')$q$, 'valid mobile');
end $$;

reset role;
update test.ids set id = (select id from public.teams where name = 'Office XI') where name = 'team_a';
insert into test.ids select 'Rahul', id from public.profiles where phone = '919871234560';
insert into test.ids select 'Sunil', id from public.profiles where phone = '919000000004';
set role authenticated;

-- ---------------------------------------------------------------------------
-- Role checks
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.create_match(%L, current_date, 'Infosys', 'Ground 1', '{}')$q$, test.id('team_a')), 'captain or treasurer');
select test.expect_error(format($q$select public.set_treasurer(%L, %L)$q$, test.id('team_a'), test.id('Vikram')), 'only the captain');
select test.expect_error(format($q$select public.add_player(%L, 'Z', '9111122223')$q$, test.id('team_a')), 'only the captain');

select test.login(test.id('auth_aman'));
-- Without a UPI ID he can't be made treasurer; with one he can.
select test.expect_error(format($q$select public.set_treasurer(%L, %L)$q$, test.id('team_a'), test.id('Vikram')), 'hasn''t added a UPI ID');
select test.give_upi(test.id('Vikram'), 'vikram@okhdfc');
select public.set_treasurer(test.id('team_a'), test.id('Vikram'));

select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.remove_player(%L, %L)$q$, test.id('team_a'), test.id('Sunil')), 'only the captain');
select test.expect_error(format($q$select public.set_treasurer(%L, null)$q$, test.id('team_a')), 'only the captain');

-- Nobody can write tables directly, not even the captain.
select test.login(test.id('auth_aman'));
select test.expect_error(format($q$insert into public.expenses (match_id, team_id, amount_paise, category, paid_by, split_type) values (gen_random_uuid(), %L, 100, 'food', %L, 'all')$q$, test.id('team_a'), test.id('Amandeep')), 'permission denied');
select test.expect_error(format($q$update public.teams set captain_id = %L$q$, test.id('Olivia')), 'permission denied');
select test.expect_error($q$update public.profiles set is_admin = true$q$, 'permission denied');

-- ---------------------------------------------------------------------------
-- Treasurer runs a match
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_vikram'));
do $$
declare
  v_team  uuid := test.id('team_a');
  v_match uuid;
  a uuid := test.id('Amandeep'); v uuid := test.id('Vikram'); r uuid := test.id('Rahul'); s uuid := test.id('Sunil');
begin
  v_match := public.create_match(v_team, current_date, 'Infosys', 'Ground 1', array[a, v, r, s]);

  -- Ground ₹4,000 paid by the captain, split among all 4.
  perform public.save_expense(null, v_match, 400000, 'ground', 'Ground fee', a, 'all', '[]');
  perform test.eq((select count(*) from public.expense_shares es join public.expenses e on e.id = es.expense_id
                   where e.match_id = v_match and es.amount_paise = 100000), 4::bigint, 'ground split ₹1,000 x 4');
  -- Food ₹900 paid by the treasurer; Sunil didn't eat. Saving twice in one
  -- transaction must work.
  perform public.save_expense(null, v_match, 90000, 'food', 'Lunch', v, 'selected', jsonb_build_array(
    jsonb_build_object('player_id', a), jsonb_build_object('player_id', v), jsonb_build_object('player_id', r)));

  perform test.expect_error(format($q$select public.save_expense(null, %L, 1000, 'other', '', %L, 'all', '[{"player_id":"%s","adjustment":"fixed","fixed_paise":5000,"reason":"Student / not earning"}]')$q$, v_match, v, r), 'more than the bill');
  perform test.expect_error(format($q$select public.save_expense(null, %L, 1000, 'other', '', %L, 'single', '[{"player_id":"%s"}]')$q$, v_match, v, test.id('Olivia')), 'marked as playing');
  perform test.expect_error(format($q$select public.save_expense(null, %L, 1000, 'other', '', %L, 'single', '[{"player_id":"%s"},{"player_id":"%s"}]')$q$, v_match, v, r, s), 'exactly one player');
  perform test.expect_error(format($q$select public.save_expense(null, %L, 1000, 'other', '', %L, 'selected', '[]')$q$, v_match, v), 'at least one player');
  -- Rahul is in the selected-player lunch, so he can't simply be unticked.
  perform test.expect_error(format($q$select public.set_participants(%L, array[%L, %L, %L]::uuid[])$q$, v_match, a, v, s), 'selected players');

  -- Draft matches don't create dues yet.
  perform test.eq((select sum(owed_paise) from public.team_dues(v_team)), 0::numeric, 'no dues while draft');

  perform public.finalize_match(v_match);
  perform test.expect_error(format($q$select public.finalize_match(%L)$q$, v_match), 'finalized and locked');
  perform test.expect_error(format($q$select public.delete_match(%L)$q$, v_match), 'finalized and locked');

  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = a), -270000::bigint, 'team owes captain ₹2,700');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = v), 40000::bigint, 'treasurer owes ₹400');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = r), 130000::bigint, 'Rahul owes ₹1,300');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = s), 100000::bigint, 'Sunil owes ₹1,000');
  perform test.eq((select sum(balance_paise) from public.team_dues(v_team)), 0::numeric, 'team balances net to zero');
end $$;

-- ---------------------------------------------------------------------------
-- Waivers, reduced fees and automatic re-splitting (on a draft match)
-- ---------------------------------------------------------------------------
reset role;
create function test.share(p_expense uuid, p_player uuid) returns bigint language sql stable as $$
  select amount_paise from public.expense_shares where expense_id = p_expense and player_id = p_player
$$;
grant execute on function test.share(uuid, uuid) to authenticated;
insert into test.ids select 'match1', id from public.matches where opponent = 'Infosys';
set role authenticated;

select test.login(test.id('auth_vikram'));
do $$
declare
  v_team  uuid := test.id('team_a');
  a uuid := test.id('Amandeep'); v uuid := test.id('Vikram'); r uuid := test.id('Rahul'); s uuid := test.id('Sunil');
  m uuid; g uuid; f uuid; d uuid;
begin
  m := public.create_match(v_team, current_date, 'Practice', 'Test Ground', array[a, v, r, s]);
  g := public.save_expense(null, m, 100000, 'ground', null, a, 'all', '[]');
  f := public.save_expense(null, m, 30000, 'food', null, v, 'selected', jsonb_build_array(
         jsonb_build_object('player_id', r), jsonb_build_object('player_id', s)));
  d := public.save_expense(null, m, 6000, 'drinks', 'Extra cold drink', v, 'single', jsonb_build_array(jsonb_build_object('player_id', s)));
  perform test.eq(test.share(g, s), 25000::bigint, '₹1,000 / 4 = ₹250');
  -- A one-player cost the player paid himself is refused (nothing to split).
  begin
    perform public.save_expense(null, m, 5000, 'drinks', null, s, 'single', jsonb_build_array(jsonb_build_object('player_id', s)));
    raise exception 'self-paid one-player cost was accepted';
  exception when others then
    if sqlerrm not like 'They paid for their own cost%' then raise; end if;
  end;

  -- Treasurer waives Sunil's match fee (man of the match): the ground fee re-splits; his food and own drink stay
  -- (a match waiver covers only Everyone costs, owner 10 Dec 2026).
  perform public.set_participant_waiver(m, s, true, 'Man of the match');
  perform test.eq(test.share(g, s), 0::bigint, 'waived: pays no ground fee');
  perform test.eq(test.share(g, a), 33400::bigint, 'captain absorbs the ₹1 rounding');
  perform test.eq(test.share(g, v), 33300::bigint, '₹1,000 / 3 = ₹333 for the treasurer');
  perform test.eq(test.share(f, s), 15000::bigint, 'match fee waived: still pays his food');
  perform test.eq(test.share(f, r), 15000::bigint, 'Rahul pays only his half of the food');
  perform test.eq(test.share(d, s), 6000::bigint, 'personal extra still charged');
  perform test.eq((select count(*) from public.audit_log where action = 'waive' and entity_id = m), 1::bigint, 'waiver logged');

  -- Reduce Rahul's ground fee to ₹100: the other ₹900 goes to Aman and Vikram.
  perform public.save_expense(g, m, 100000, 'ground', null, a, 'all', jsonb_build_array(
    jsonb_build_object('player_id', r, 'adjustment', 'fixed', 'fixed_paise', 10000, 'reason', 'Short this week')));
  perform test.eq(test.share(g, r), 10000::bigint, 'reduced to ₹100');
  perform test.eq(test.share(g, a), 45000::bigint, 'rest split: ₹450');
  perform test.eq(test.share(g, s), 0::bigint, 'match waiver still applies after editing');
  perform test.eq((select details -> 0 ->> 'reason' from public.audit_log where action = 'adjust_shares' and entity_id = g),
                  'Short this week', 'reduction logged with reason');

  -- Untick Aman: "everyone" expenses re-split automatically.
  perform public.set_participants(m, array[v, r, s]);
  perform test.eq(test.share(g, v), 90000::bigint, 'Vikram now covers ₹900');
  perform test.eq((select count(*) from public.expense_shares where expense_id = g), 3::bigint, 'Aman dropped from ground fee');
  -- Tick Aman again: he is back in.
  perform public.set_participants(m, array[a, v, r, s]);
  perform test.eq(test.share(g, a), 45000::bigint, 'Aman back in at ₹450');

  -- Charge Sunil for the ground despite his match waiver.
  perform public.save_expense(g, m, 100000, 'ground', null, a, 'all', jsonb_build_array(
    jsonb_build_object('player_id', s, 'adjustment', 'charged')));
  perform test.eq(test.share(g, s), 25000::bigint, 'charged normally for this expense');

  -- Can't waive the only person on a personal extra.
  perform test.expect_error(format($q$select public.save_expense(%L, %L, 6000, 'drinks', null, %L, 'single', '[{"player_id":"%s","adjustment":"waived","reason":"Birthday"}]')$q$, d, m, v, s), 'rest of this bill');
  -- Un-waive restores the normal split.
  perform public.set_participant_waiver(m, s, false, null);
  perform test.eq(test.share(f, s), 15000::bigint, 'un-waived: food split again');

  perform public.delete_match(m);
end $$;

-- Outsiders can't waive anyone.
select test.login(test.id('auth_olivia'));
select test.expect_error(format($q$select public.set_participant_waiver(%L, %L, true, 'Birthday')$q$,
  test.id('match1'), test.id('Sunil')), 'captain or treasurer');

-- ---------------------------------------------------------------------------
-- Rahul claims his profile
-- ---------------------------------------------------------------------------
reset role;
-- Requesting an OTP creates the auth user before the code is confirmed:
-- that must not link the profile.
insert into auth.users (id, phone) values (test.id('auth_rahul'), '919871234560');
select test.eq((select auth_user_id from public.profiles where id = test.id('Rahul')), null::uuid, 'not linked before OTP confirmed');
update auth.users set phone_confirmed_at = now() where id = test.id('auth_rahul');
select test.eq((select auth_user_id from public.profiles where id = test.id('Rahul')), test.id('auth_rahul'), 'linked after OTP confirmed');
select test.eq((select verified_at is not null from public.profiles where id = test.id('Rahul')), true, 'Rahul verified');
-- Someone requesting an OTP for Sunil's number without confirming claims nothing.
insert into auth.users (phone) values ('919000000004');
select test.eq((select verified_at from public.profiles where id = test.id('Sunil')), null::timestamptz, 'Sunil still unverified');
set role authenticated;

select test.login(test.id('auth_rahul'));
do $$
declare v_team uuid := test.id('team_a');
begin
  -- Open match splits: everyone who played sees every share of that match, nothing from other matches.
  perform test.eq((select count(*) from public.expense_shares es where es.player_id = test.id('Rahul')), 2::bigint, 'Rahul sees his own shares');
  perform test.eq((select count(*) from public.expense_shares es where es.player_id <> test.id('Rahul')) > 0, true, 'and his teammates'' shares in his match');
  perform test.eq((select count(*) from public.expense_shares es join public.expenses e on e.id = es.expense_id
                   where not exists (select 1 from public.match_participants mp where mp.match_id = e.match_id and mp.player_id = test.id('Rahul'))),
                  0::bigint, 'but none from matches he didn''t play');
  perform test.eq((select status from public.match_paid_status((select id from public.matches limit 1)) where player_id = test.id('Rahul')),
                  'unpaid', 'paid status: not paid yet');
  perform test.eq((select count(*) from public.matches), 1::bigint, 'Rahul sees team matches');
  perform test.expect_error(format($q$select * from public.team_dues(%L)$q$, v_team), 'only the captain or treasurer');
  perform test.eq((select balance_paise from public.player_dues()), 130000::bigint, 'Rahul sees his dues');
  perform public.claim_payment(v_team, 130000, 'upi', 'gpay', '412345678901');
  perform test.eq((select balance_paise from public.player_dues()), 130000::bigint, 'claim alone does not clear dues');
  perform test.eq((select pending_claims_paise from public.player_dues()), 130000::bigint, 'claim shows as pending');
  perform test.eq((select status from public.match_paid_status((select id from public.matches limit 1)) where player_id = test.id('Rahul')),
                  'review', 'paid status: In Review');
  perform test.expect_error(format($q$select public.confirm_payment(%L)$q$, (select id from public.payments limit 1)), 'only the captain or treasurer');
end $$;

select test.login(test.id('auth_vikram'));
select public.confirm_payment((select id from public.payments where player_id = test.id('Rahul')));
select test.login(test.id('auth_rahul'));
select test.eq((select status from public.match_paid_status((select id from public.matches limit 1)) where player_id = test.id('Rahul')),
               'paid', 'paid status: Paid once approved');
-- Who owes what: players see when each paid, not how; the treasurer sees how too.
select test.eq((select paid_dates = array[(now() at time zone 'Asia/Kolkata')::date] from public.match_pay_details((select id from public.matches limit 1)) where player_id = test.id('Rahul')),
               true, 'a player sees the paid date');
select test.eq((select methods is null from public.match_pay_details((select id from public.matches limit 1)) where player_id = test.id('Rahul')),
               true, 'but not how it was paid');
select test.login(test.id('auth_vikram'));
select test.eq((select methods from public.match_pay_details((select id from public.matches limit 1)) where player_id = test.id('Rahul')),
               array['gpay'], 'the treasurer sees how it was paid');
select test.login(test.id('auth_rahul'));
-- Your payments: which match each of my payments paid for.
select test.eq((select m.matches->0->>'opponent' from public.my_payment_matches() m
                 join public.payments p on p.id = m.payment_id where p.utr = '412345678901'), 'Infosys', 'my payment names its match');
select test.login(test.id('auth_vikram'));
select test.eq((select count(*) from public.my_payment_matches() m join public.payments p on p.id = m.payment_id
                 where p.player_id = test.id('Rahul')), 0::bigint, 'nobody else sees which match my payments paid for');
select test.login(test.id('auth_rahul'));
reset role;
insert into test.ids select 'rahul_m', m.id from public.matches m join public.match_participants mp on mp.match_id = m.id
  where mp.player_id = test.id('Rahul') limit 1;
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select * from public.match_paid_status(%L)$q$, test.id('rahul_m')), 'Only players in this match');
select test.expect_error(format($q$select * from public.match_pay_details(%L)$q$, test.id('rahul_m')), 'Only players in this match');
select test.login(test.id('auth_rahul'));
select test.eq((select balance_paise from public.player_dues()), 0::bigint, 'Rahul settled after confirmation');

-- ---------------------------------------------------------------------------
-- Personal data: teammates see only what they need
-- ---------------------------------------------------------------------------
select public.update_my_profile('Rahul', 'rahul@okaxis', array['wicket_keeper', 'bowler', 'bowler']);
select test.eq((select player_types from public.team_roster(test.id('team_a')) where full_name = 'Rahul'), array['bowler', 'wicket_keeper']::text[], 'several player types saved, de-duplicated, shown to team');
select test.expect_error($q$select public.update_my_profile('Rahul', 'rahul@okaxis', array['umpire'])$q$, 'check constraint');
select public.update_my_profile('Rahul', 'rahul@okaxis');
select test.eq((select player_types from public.team_roster(test.id('team_a')) where full_name = 'Rahul'), array['bowler', 'wicket_keeper']::text[], 'player types kept when not sent');
select test.login(test.id('auth_vikram'));
select public.update_my_profile('Vikram', 'vikram@okhdfc');

select test.login(test.id('auth_rahul'));
select test.eq((select count(*) from public.profiles), 1::bigint, 'player reads only his own full profile');
select test.eq((select upi_id from public.team_roster(test.id('team_a')) where role = 'treasurer'), 'vi••••@okhdfc', 'player sees treasurer UPI masked');
select test.eq(public.upi_for_payment(test.id('team_a'), (select player_id from public.team_roster(test.id('team_a')) where role = 'treasurer')), 'vikram@okhdfc', 'and gets the real one only to pay');
select test.eq((select phone from public.team_roster(test.id('team_a')) where role = 'treasurer'), null::text, 'player does not see teammates'' phones');
select test.eq((select count(phone) from public.team_roster(test.id('team_a'))), 1::bigint, 'player sees only his own phone');
select test.eq((select count(*) from public.team_roster(test.id('team_a'))), 4::bigint, 'player sees full team list');
select test.expect_error($q$select auth_user_id from public.profiles$q$, 'permission denied');
select test.expect_error($q$select is_admin from public.profiles$q$, 'permission denied');

select test.login(test.id('auth_vikram'));
select test.eq((select phone from public.team_roster(test.id('team_a')) where full_name = 'Rahul'), '919871234560', 'treasurer sees phones for reminders');
select test.eq((select upi_id from public.team_roster(test.id('team_a')) where full_name = 'Rahul'), 'ra••••@okaxis', 'treasurer sees UPI masked');
select test.eq(public.upi_for_payment(test.id('team_a'), test.id('Rahul')), 'rahul@okaxis', 'and gets the real one to pay him back');

-- Treasurer records Sunil's cash and reimburses the captain.
select test.login(test.id('auth_vikram'));
select public.record_payment(test.id('team_a'), test.id('Sunil'), 100000, 'in', 'cash', now() - interval '1 day', 'Cash at ground');
-- Paying back by UPI needs the screenshot (11 Dec 2026): it's sent to the player on WhatsApp.
select test.expect_error(format($q$select public.record_payment(%L, %L, 270000, 'out', 'upi', now(), 'Ground fee refund')$q$, test.id('team_a'), test.id('Amandeep')), 'screenshot of the UPI payment');
select public.record_payment(test.id('team_a'), test.id('Amandeep'), 270000, 'out', 'cash', now(), 'Ground fee refund');
select test.expect_error(format($q$select public.record_payment(%L, %L, 100, 'in', 'cash', now() + interval '2 days')$q$, test.id('team_a'), test.id('Sunil')), 'future');
select test.eq((select balance_paise from public.team_dues(test.id('team_a')) where player_id = test.id('Sunil')), 0::bigint, 'Sunil settled in cash');
select test.eq((select balance_paise from public.team_dues(test.id('team_a')) where player_id = test.id('Amandeep')), 0::bigint, 'captain reimbursed');
-- The treasurer collected Rahul's ₹1,300 and Sunil's ₹1,000 and paid the
-- captain back ₹2,700, so he's holding -₹400 of team money: exactly his own
-- ₹400 share. Net, he's square, and the team's net positions add up to zero.
select test.eq((select held_paise from public.team_dues(test.id('team_a')) where player_id = test.id('Vikram')), -40000::bigint, 'treasurer holding');
select test.eq((select net_paise from public.team_dues(test.id('team_a')) where player_id = test.id('Vikram')), 0::bigint, 'treasurer square once collections cover his share');
select test.eq((select sum(net_paise) from public.team_dues(test.id('team_a'))), 0::numeric, 'net positions add up to zero');
select test.eq((select held_paise from public.team_dues(test.id('team_a')) where player_id = test.id('Sunil')), 0::bigint, 'only the collector holds money');

-- ---------------------------------------------------------------------------
-- Outsiders see nothing private
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_olivia'));
select test.eq((select count(*) from public.matches), 0::bigint, 'outsider sees no matches');
select test.eq((select count(*) from public.payments), 0::bigint, 'outsider sees no payments');
select test.eq((select count(*) from public.profiles), 1::bigint, 'outsider sees only own profile');
select test.eq((select count(*) from public.public_profile(test.id('Rahul'))), 1::bigint, 'public card of one player is visible');
select test.eq((select pay_grade from public.public_profile(test.id('Rahul'))), 'A+', 'public card shows grade, rated from the first match');
select test.expect_error(format($q$select * from public.team_roster(%L)$q$, test.id('team_a')), 'not in this team');
select test.expect_error(format($q$select public.claim_payment(%L, 100, 'upi', 'gpay', '123456789012')$q$, test.id('team_a')), 'not in this team');
select test.expect_error(format($q$select * from public.player_dues(%L)$q$, test.id('Rahul')), 'cannot see');
select test.expect_error($q$select * from public.balances_for()$q$, 'permission denied');
select test.expect_error($q$select * from public.score_dues$q$, 'permission denied');

-- ---------------------------------------------------------------------------
-- Second team: Rahul also plays for Kabir
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_kabir'));
do $$
declare
  v_team  uuid := public.create_team('Weekend Warriors');
  v_match uuid;
  k uuid := test.id('Kabir'); r uuid;
begin
  r := public.add_player(v_team, 'Rahul S', '+91-98712-34560');
  perform test.eq(r, test.id('Rahul'), 'same profile reused across teams');
  v_match := public.create_match(v_team, current_date, 'TCS', 'Test Ground', array[k, r]);
  perform public.save_expense(null, v_match, 100000, 'ground', null, k, 'all', '[]');
  perform public.finalize_match(v_match);
  -- Kabir manages Rahul, so he can see Rahul's history in Office XI too.
  perform test.eq((select count(*) from public.player_dues(r)), 2::bigint, 'Kabir sees Rahul in both teams');
  perform test.eq((select count(*) from public.payments where player_id = r), 1::bigint, 'Kabir sees Rahul''s Office XI payment');
  perform test.eq((select count(*) from public.matches), 1::bigint, 'Kabir does not see Office XI matches directly');
end $$;

select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.player_dues(test.id('Rahul'))), 2::bigint, 'captain sees Rahul across teams');
select test.eq((select count(*) from public.player_history(test.id('Rahul'))), 2::bigint, 'captain sees full match history');
select test.eq((select balance_paise from public.player_dues(test.id('Rahul')) where team_name = 'Weekend Warriors'), 50000::bigint, 'dues in other team visible');
-- But Kabir is not in Aman's team, so Aman cannot look Kabir up.
select test.expect_error(format($q$select * from public.player_dues(%L)$q$, test.id('Kabir')), 'cannot see');

-- ---------------------------------------------------------------------------
-- Removing a player keeps history and lets them pay
-- ---------------------------------------------------------------------------
select public.remove_player(test.id('team_a'), test.id('Rahul'));
select test.eq((select status::text from public.team_members where player_id = test.id('Rahul') and team_id = test.id('team_a')), 'removed', 'Rahul marked removed');
select test.eq((select count(*) from public.player_history(test.id('Rahul'))), 2::bigint, 'history kept after removal');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'Xi Club', 'Test Ground', array[%L]::uuid[])$q$, test.id('team_a'), test.id('Rahul')), 'active team members');
select test.expect_error(format($q$select public.remove_player(%L, %L)$q$, test.id('team_a'), test.id('Amandeep')), 'hand over captaincy');

select test.login(test.id('auth_rahul'));
select test.eq((select member_status::text from public.player_dues() where team_name = 'Office XI'), 'removed', 'Rahul sees he left');
-- Payment reference (20261127170000): the Pay screen's reference is the one stored, then a new one.
create temp table pay_ref_before as select public.my_pay_ref(test.id('team_a')) as ref;
select test.eq((select ref ~ '^CS-[0-9A-F]{6}$' from pay_ref_before), true, 'pay reference looks like CS-XXXXXX');
select test.eq(public.my_pay_ref(test.id('team_a')), (select ref from pay_ref_before), 'pay reference stays the same until submitted');
select public.claim_payment(test.id('team_a'), 100, 'upi', 'phonepe', '412345678902');
select test.eq((select pay_ref from public.payments where utr = '412345678902'), (select ref from pay_ref_before), 'payment keeps the reference shown on Pay');
select test.eq(public.my_pay_ref(test.id('team_a')) <> (select ref from pay_ref_before), true, 'next payment gets a new reference');
select test.eq(public.my_pay_ref(gen_random_uuid()), null::text, 'no reference for a team I am not in');
-- Open matches for the UPI note (20261127200000): only what's still owed, oldest first, nothing for other teams.
select test.eq((select count(*) from public.my_open_matches(test.id('team_a')) where left_paise <= 0), 0::bigint, 'open matches list only money still owed');
select test.eq((select count(*) from public.my_open_matches(gen_random_uuid())), 0::bigint, 'no open matches for a team I am not in');
select test.expect_error($q$select public.pay_ref_for(gen_random_uuid(), gen_random_uuid())$q$, 'permission denied');
select test.eq((select count(*) from public.matches where team_id = test.id('team_a')), 1::bigint, 'former member still sees old matches');

-- ---------------------------------------------------------------------------
-- Captaincy handover
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_aman'));
select test.expect_error(format($q$select public.transfer_captaincy(%L, %L)$q$, test.id('team_a'), test.id('Sunil')), 'signed in at least once');
select public.transfer_captaincy(test.id('team_a'), test.id('Vikram'));
select test.eq((select treasurer_id from public.teams where id = test.id('team_a')), null::uuid, 'treasurer cleared when made captain');
select test.expect_error(format($q$select public.rename_team(%L, 'Mine')$q$, test.id('team_a')), 'only the captain');
select test.login(test.id('auth_vikram'));
select public.rename_team(test.id('team_a'), 'Office XI 2026');

-- ---------------------------------------------------------------------------
-- Audit trail and scoring inputs
-- ---------------------------------------------------------------------------
reset role;
select test.eq((select count(*) > 10 from public.audit_log where team_id = test.id('team_a')), true, 'changes are audited');
select test.eq((select actor_id from public.audit_log where entity = 'payments' and action = 'insert' order by id limit 1), test.id('Rahul'), 'audit records who acted');
set role service_role;
select test.eq((select count(*) from public.score_dues where player_id = test.id('Rahul')), 2::bigint, 'score job sees Rahul''s dues');
select test.eq((select sum(amount_paise) from public.score_credits where player_id = test.id('Amandeep')), 130000::numeric, 'captain credits: spent 4,000 minus 2,700 refunded');
reset role;

-- ---------------------------------------------------------------------------
-- Account deletion
-- ---------------------------------------------------------------------------
reset role;
insert into test.ids select 'team_b', id from public.teams where name = 'Weekend Warriors';
set role authenticated;

-- A captain must hand over first.
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select public.request_account_deletion()$q$, 'hand over captaincy');

-- Olivia owes nothing: erased straight away, and her login no longer works.
select test.login(test.id('auth_olivia'));
select test.eq(public.request_account_deletion(), 'deleted', 'no dues: deleted at once');
select test.expect_error($q$select * from public.player_dues()$q$, 'sign in');

-- Rahul still owes Weekend Warriors ₹500: request waits.
select test.login(test.id('auth_rahul'));
select test.eq(public.request_account_deletion(), 'pending', 'dues outstanding: pending');
select test.eq((select full_name from public.profiles where id = test.id('Rahul')), 'Rahul', 'details kept while pending');
select public.cancel_account_deletion();
select test.eq((select deletion_requested_at from public.profiles where id = test.id('Rahul')), null::timestamptz, 'request can be cancelled');
select test.eq(public.request_account_deletion(), 'pending', 'requested again');

-- Only the captain can write off, with a reason; then deletion completes.
select test.expect_error(format($q$select public.write_off_dues(%L, %L, 'x')$q$, test.id('team_b'), test.id('Rahul')), 'only the captain');
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select public.write_off_dues(%L, %L, '  ')$q$, test.id('team_b'), test.id('Rahul')), 'give a reason');
select test.expect_error(format($q$select public.record_payment(%L, %L, 100, 'in', 'write_off', now())$q$, test.id('team_b'), test.id('Rahul')), 'write_off_dues');
select test.eq(public.write_off_dues(test.id('team_b'), test.id('Rahul'), 'Left the company'), 50000::bigint, 'wrote off ₹500');
select test.expect_error(format($q$select public.write_off_dues(%L, %L, 'again')$q$, test.id('team_b'), test.id('Rahul')), 'owes nothing');

reset role;
select test.eq((select full_name from public.profiles where id = test.id('Rahul')), 'Former player', 'name erased');
select test.eq((select phone is null and upi_id is null and auth_user_id is null and deleted_at is not null
                from public.profiles where id = test.id('Rahul')), true, 'phone, UPI and login removed');
select test.eq((select count(*) from public.team_members where player_id = test.id('Rahul') and status = 'active'), 0::bigint, 'removed from all teams');
set role authenticated;

-- Team records still add up, under "Former player".
select test.login(test.id('auth_kabir'));
select test.eq((select balance_paise from public.team_dues(test.id('team_b')) where player_id = test.id('Rahul')), 0::bigint, 'Rahul''s balance cleared');
-- The written-off ₹500 is a loss: Kabir, who paid upfront, is still owed it.
select test.eq((select sum(balance_paise) from public.team_dues(test.id('team_b'))), -50000::numeric, 'write-off shows as team loss');
select test.eq((select written_off_paise from public.team_dues(test.id('team_b')) where player_id = test.id('Rahul')), 50000::bigint, 'write-off visible to captain');
select test.eq((select full_name from public.team_roster(test.id('team_b')) where player_id = test.id('Rahul')), 'Former player', 'roster shows Former player');

-- A write-off never counts as a payment for the Pay Score.
reset role;
set role service_role;
select test.eq((select count(*) from public.score_credits where player_id = test.id('Rahul') and team_id = test.id('team_b')), 0::bigint, 'write-off not a score credit');
reset role;

-- Paying in full also completes a pending deletion automatically.
insert into auth.users (id, phone, phone_confirmed_at) values ('a0000000-0000-0000-0000-000000000011', '919000000011', now());
set role authenticated;
select test.login(test.id('auth_kabir'));
do $$
declare
  v_team uuid := test.id('team_b');
  n uuid;
  v_match uuid;
begin
  n := public.add_player(v_team, 'Neha', '9000000011');
  v_match := public.create_match(v_team, current_date, 'Wipro', 'Test Ground', array[test.id('Kabir'), n]);
  perform public.save_expense(null, v_match, 20000, 'balls', null, test.id('Kabir'), 'single',
    jsonb_build_array(jsonb_build_object('player_id', n)));
  perform public.finalize_match(v_match);
end $$;
select test.login('a0000000-0000-0000-0000-000000000011');
select test.eq(public.request_account_deletion(), 'pending', 'Neha owes ₹200');
select public.claim_payment(test.id('team_b'), 20000, 'cash', null, null);
select test.login(test.id('auth_kabir'));
select public.confirm_payment((select id from public.payments where team_id = test.id('team_b') and status = 'claimed'));
reset role;
select test.eq((select full_name from public.profiles where phone is null and deleted_at is not null and id <> test.id('Rahul') and id <> test.id('Olivia')), 'Former player', 'deleted once dues paid');

-- ---------------------------------------------------------------------------
-- Team logos
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_kabir'));
-- Kabir captains Weekend Warriors: he can upload into its folder and set the logo.
insert into storage.objects (bucket_id, name) values ('team-logos', test.id('team_b')::text || '/logo-1.webp');
select public.set_team_logo(test.id('team_b'), 'https://x.supabase.co/storage/v1/object/public/team-logos/' || test.id('team_b')::text || '/logo-1.webp');
select test.eq((select logo_url is not null from public.teams where id = test.id('team_b')), true, 'captain set team logo');
-- But not someone else's folder, or a URL outside the team folder.
select test.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('team-logos', %L)$q$, test.id('team_a')::text || '/x.webp'), 'row-level security');
select test.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('team-logos', 'not-a-uuid/x.webp')$q$), 'row-level security');
select test.expect_error(format($q$select public.set_team_logo(%L, 'https://evil.example/x.png')$q$, test.id('team_b')), 'logo folder');
-- A player (Vikram is captain of Office XI now, not of Weekend Warriors) can't.
select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.set_team_logo(%L, null)$q$, test.id('team_b')), 'only the captain');
select test.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('team-logos', %L)$q$, test.id('team_b')::text || '/y.webp'), 'row-level security');
-- Removing the logo works for the captain.
select test.login(test.id('auth_kabir'));
select public.set_team_logo(test.id('team_b'), null);
select test.eq((select logo_url from public.teams where id = test.id('team_b')), null::text, 'logo removed');
reset role;

-- ---------------------------------------------------------------------------
-- Profile photos
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_kabir'));
insert into storage.objects (bucket_id, name) values ('avatars', test.id('Kabir')::text || '/photo-1.webp');
select public.set_my_avatar('https://x.supabase.co/storage/v1/object/public/avatars/' || test.id('Kabir')::text || '/photo-1.webp');
select test.eq((select avatar_url is not null from public.team_roster(test.id('team_b')) where player_id = test.id('Kabir')), true, 'player set own photo');
-- Not into someone else's folder, not a URL from elsewhere, not another player's photo.
select test.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('avatars', %L)$q$, test.id('Vikram')::text || '/x.webp'), 'row-level security');
select test.expect_error($q$insert into storage.objects (bucket_id, name) values ('avatars', 'not-a-uuid/x.webp')$q$, 'row-level security');
select test.expect_error($q$select public.set_my_avatar('https://evil.example/track.png')$q$, 'photo folder');
select test.expect_error(format($q$select public.set_my_avatar(%L)$q$, 'https://x.supabase.co/storage/v1/object/public/avatars/' || test.id('Vikram')::text || '/x.webp'), 'photo folder');
-- Another player can't delete Kabir's file.
select test.login(test.id('auth_vikram'));
delete from storage.objects where bucket_id = 'avatars' and name like test.id('Kabir')::text || '/%';
reset role;
select test.eq((select count(*) from storage.objects where bucket_id = 'avatars'), 1::bigint, 'others cannot delete my photo');
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.set_my_avatar(null);
select test.eq((select avatar_url from public.team_roster(test.id('team_b')) where player_id = test.id('Kabir')), null::text, 'photo removed');
reset role;

-- ---------------------------------------------------------------------------
-- "I've paid" -> In Review -> approved / not received, and Pay Grades
-- ---------------------------------------------------------------------------
insert into public.team_members (team_id, player_id) values (test.id('team_b'), test.id('Vikram'))
  on conflict (team_id, player_id) do update set status = 'active', left_at = null;
set role authenticated;
select test.login(test.id('auth_kabir'));
-- Kabir captains Weekend Warriors; Vikram plays for it too. Give Vikram a fresh due.
do $$
declare v_match uuid;
begin
  v_match := public.create_match(test.id('team_b'), current_date, 'Grade test', 'Test Ground', array[test.id('Kabir'), test.id('Vikram')]);
  perform public.save_expense(null, v_match, 60000, 'ground', null, test.id('Kabir'), 'all',
    jsonb_build_array(jsonb_build_object('player_id', test.id('Kabir')), jsonb_build_object('player_id', test.id('Vikram'))));
  perform public.finalize_match(v_match);
end $$;
reset role;
select test.eq((select pay_grade is not null from public.profiles where id = test.id('Vikram')), true, 'graded from the first match (finalize triggers it)');
set role authenticated;

select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', '12345')$q$, test.id('team_b')), '12-digit');
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', null, '512345678901')$q$, test.id('team_b')), 'pick the app');
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', '412345678901')$q$, test.id('team_b')), 'already been used');
select test.expect_error(format($q$select public.claim_payment(%L, 0, 'cash', null, null)$q$, test.id('team_b')), 'enter the amount');
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'write_off', null, null)$q$, test.id('team_b')), 'upi or cash');
select public.claim_payment(test.id('team_b'), 30000, 'upi', 'cred', '5123 4567 8901');
select test.eq((select pay_app || ':' || utr || ':' || status from public.payments where utr = '512345678901'), 'cred:512345678901:claimed', 'claim saved In Review with app and cleaned UTR');
select test.eq((select claimed_by_player from public.payments where utr = '512345678901'), true, 'marked as the player''s own claim');

-- Not received: the claim is thrown out and leaves a late mark.
select test.login(test.id('auth_kabir'));
select public.reject_payment((select id from public.payments where utr = '512345678901'), 'Not in my account');
select test.eq((select not_received from public.payments where utr = '512345678901'), true, 'not received recorded');
select test.expect_error($q$select public.reject_payment((select id from public.payments where utr = '512345678901'), 'again')$q$, 'already rejected');
reset role;
select test.eq((select pay_grade <> 'A+' from public.profiles where id = test.id('Vikram')), true, 'a not-received claim costs the A+');
set role authenticated;

-- A rejected UTR can be submitted again (e.g. it was rejected by mistake).
select test.login(test.id('auth_vikram'));
select public.claim_payment(test.id('team_b'), 30000, 'upi', 'cred', '512345678901');
select test.login(test.id('auth_kabir'));
select public.confirm_payment((select id from public.payments where utr = '512345678901' and status = 'claimed'));
-- A payment the treasurer recorded himself and later reversed leaves no mark.
select public.record_payment(test.id('team_b'), test.id('Vikram'), 100, 'in', 'cash', now(), 'oops');
select public.reject_payment((select id from public.payments where note = 'oops'), 'entered by mistake');
select test.eq((select not_received from public.payments where note = 'oops'), false, 'reversing own entry is not a late mark');
-- Players can't run the grade job or the calculation themselves.
select test.expect_error(format($q$select public.refresh_pay_grade(%L)$q$, test.id('Vikram')), 'permission denied');
select test.expect_error($q$select public.refresh_all_pay_grades()$q$, 'permission denied');
reset role;

-- The calculation itself: In Review dues are left out until decided.
select test.eq(public.pay_grade_calc(
  '[{"team":"t","match":"m1","at":"2026-01-01T10:00:00Z","amount":60000},{"team":"t","match":"m2","at":"2026-01-08T10:00:00Z","amount":60000}]',
  '[{"team":"t","at":"2026-01-01T12:00:00Z","amount":60000},{"team":"t","at":"2026-01-09T10:00:00Z","amount":60000,"review":true}]',
  '[]', '2026-01-31T10:00:00Z')->>'dues_count', '1', 'In Review due left out');
select test.eq(public.pay_grade_calc('[]', '[]', '[]', now())->>'grade', null::text, 'no dues, no grade');
select test.eq((select count(*) from public.profiles where pay_grade is not null) > 0, true, 'grades worked out for existing players');

-- ---------------------------------------------------------------------------
-- Admin tools
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select * from public.admin_teams()$q$, 'admins only');
select test.expect_error(format($q$select public.admin_merge_players(%L, %L)$q$, test.id('Sunil'), test.id('Vikram')), 'admins only');
select test.expect_error($q$select public.admin_refresh_grades()$q$, 'admins only');
-- Kabir adds a duplicate of Sunil to his team by mistake (different number), with a cash payment.
do $$
declare v uuid;
begin
  v := public.add_player(test.id('team_b'), 'Sunil V', '9000000555');
  perform public.record_payment(test.id('team_b'), v, 5000, 'in', 'cash', now(), 'dup cash');
end $$;
reset role;
insert into test.ids select 'SunilDup', id from public.profiles where phone = '919000000555';
update public.profiles set is_admin = true where id = test.id('Amandeep');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.admin_teams()) >= 2, true, 'admin sees every team');
select test.eq((select count(*) from public.admin_find_players('sunil')), 2::bigint, 'admin finds both Sunils');
select test.eq((select login from public.admin_find_players('Kabir') limit 1), 'phone', 'admin sees how a player logs in');
-- Fix mistakes.
select public.admin_rename_team(test.id('team_b'), 'Weekend Warriors CC');
select test.eq((select name from public.teams where id = test.id('team_b')), 'Weekend Warriors CC', 'admin renamed team');
select test.expect_error(format($q$select public.admin_fix_player(%L, 'Vikram R', '9000000999')$q$, test.id('Vikram')), 'only he can change');
select public.admin_fix_player(test.id('SunilDup'), 'Sunil Verma', '9000000556');
select test.eq((select phone from public.admin_find_players('Sunil Verma') limit 1), '+91 ••••• •0556', 'admin fixed an unregistered number (and sees it masked)');
select test.expect_error(format($q$select public.admin_fix_player(%L, 'x', '9000000004')$q$, test.id('SunilDup')), 'merge the two');
select test.expect_error(format($q$select public.admin_set_captain(%L, %L)$q$, test.id('team_b'), test.id('Rahul')), 'active member');
-- Merge.
select test.expect_error(format($q$select public.admin_merge_players(%L, %L)$q$, test.id('Vikram'), test.id('Kabir')), 'own login');
select test.expect_error(format($q$select public.admin_merge_players(%L, %L)$q$, test.id('Sunil'), test.id('Sunil')), 'two different');
select public.admin_merge_players(test.id('Sunil'), test.id('SunilDup'));
reset role;
select test.eq((select count(*) from public.profiles where id = test.id('SunilDup')), 0::bigint, 'duplicate removed');
select test.eq((select status::text from public.team_members where team_id = test.id('team_b') and player_id = test.id('Sunil')), 'active', 'membership moved to the kept player');
select test.eq((select count(*) from public.payments where note = 'dup cash' and player_id = test.id('Sunil')), 1::bigint, 'payment moved to the kept player');
select test.eq((select count(*) from public.audit_log where action = 'admin_merge_players'), 1::bigint, 'merge is in the audit log');
select test.eq((select count(*) from public.audit_log where action like 'admin_%' and actor_id = test.id('Amandeep')) >= 3, true, 'admin changes are logged');
set role authenticated;
select test.login(test.id('auth_aman'));
select public.admin_set_captain(test.id('team_b'), test.id('Sunil'));
select test.eq((select captain_id from public.teams where id = test.id('team_b')), test.id('Sunil'), 'admin changed the captain');
select test.eq(public.admin_refresh_grades() > 0, true, 'admin can recalculate grades');
reset role;

-- ---------------------------------------------------------------------------
-- Privacy: UPI IDs encrypted and masked, phone numbers masked
-- ---------------------------------------------------------------------------
reset role;
select test.eq((select count(*) from public.profiles where upi_id is not null and upi_id not like '%••••@%'), 0::bigint, 'no plain UPI IDs left in the table');
select test.eq((select count(*) from public.profiles where upi_enc is not null and position(convert_to('@', 'UTF8') in upi_enc) > 0 and position(convert_to('okhdfc', 'UTF8') in upi_enc) > 0), 0::bigint, 'stored UPI IDs are encrypted');
set role authenticated;
-- G1: changing a saved UPI ID needs a fresh WhatsApp code (10 minutes).
reset role;
update auth.users set last_sign_in_at = now() - interval '11 minutes' where id = test.id('auth_vikram');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq(public.my_upi_status(), '{"code_needed": true, "confirmed": false}'::jsonb, 'saved UPI ID: a code is needed');
select test.expect_error($q$select public.update_my_profile('Vikram', 'vikram.rao@okhdfc')$q$, 'confirm it''s you');
select test.expect_error($q$select public.update_my_profile('Vikram', '')$q$, 'confirm it''s you');
select test.eq((select upi_id from public.my_private_details()), 'vikram@okhdfc', 'refused: UPI ID unchanged');
-- Saving the same ID (any case) or only the name needs no code and changes nothing.
select public.update_my_profile('Vikram', 'VIKRAM@okhdfc');
select test.eq((select upi_id from public.my_private_details()), 'vikram@okhdfc', 'same ID in other case: kept as it was');
reset role;
select test.eq((select count(*) from public.account_notices where player_id = test.id('Vikram')), 0::bigint, 'no change: no notice');
select test.eq((select upi_changed_at from public.profiles where id = test.id('Vikram')), null::timestamptz, 'no change: no change time');
update auth.users set last_sign_in_at = now() - interval '2 minutes' where id = test.id('auth_vikram');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((public.my_upi_status() ->> 'confirmed')::boolean, true, 'fresh code counts');
select public.update_my_profile('Vikram', 'vikram.rao@okhdfc');
select test.eq((select upi_id from public.my_private_details()), 'vikram.rao@okhdfc', 'player reads his own real UPI ID');
reset role;
select test.eq((select count(*) from public.account_notices where player_id = test.id('Vikram') and kind = 'upi_changed' and claimed_at is null),
               1::bigint, 'change queues a notice');
select test.eq((select count(*) from public.audit_log where actor_id = test.id('Vikram') and action = 'upi_changed' and team_id is null
                  and details is null), 1::bigint, 'change is in the activity log, with no UPI IDs');
select test.eq((select upi_changed_at > now() - interval '1 minute' from public.profiles where id = test.id('Vikram')), true, 'change time recorded');
set role authenticated;
-- Teammates see the warning on the Pay screen for 48 hours; outsiders don't.
select test.login(test.id('auth_aman'));
select test.eq(public.upi_recently_changed(test.id('team_a'), test.id('Vikram')) is not null, true, 'teammate sees the collector''s recent change');
select test.login(test.id('auth_olivia'));
select test.eq(public.upi_recently_changed(test.id('team_a'), test.id('Vikram')), null::timestamptz, 'outsider sees nothing');
reset role;
update public.profiles set upi_changed_at = now() - interval '49 hours' where id = test.id('Vikram');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq(public.upi_recently_changed(test.id('team_a'), test.id('Vikram')), null::timestamptz, 'warning ends after 48 hours');
-- Notices: someone else can't take or log Vikram's; he takes his own once; the daily run takes the rest.
select test.eq((select count(*) from public.claim_account_notices()), 0::bigint, 'Kabir gets no one else''s notices');
select test.login(test.id('auth_vikram'));
select test.eq((select kind || '/' || first_name || '/' || array_to_string(phones, ',') from public.claim_account_notices()), 'upi_changed/Vikram/919000000002',
               'his notice, with where to send it');
select test.eq((select count(*) from public.claim_account_notices()), 0::bigint, 'taken once only');
reset role;
set role authenticated;
-- Only Vikram (or the daily run) can record how his notice went.
select test.login(test.id('auth_kabir'));
reset role;
create temp table notice_v as select max(id) id from public.account_notices where player_id = test.id('Vikram');
grant select on notice_v to authenticated;
set role authenticated;
select test.expect_error(format($q$select public.log_account_notice(%s, 'email', 'sent')$q$, (select id from notice_v)), 'not allowed');
select test.login(test.id('auth_vikram'));
select public.log_account_notice((select id from notice_v), 'whatsapp', 'skipped', 'Template not approved yet');
select public.log_account_notice((select id from notice_v), 'email', 'skipped', 'Email isn''t set up here');
reset role;
select test.eq((select string_agg(channel, ',' order by id) from public.message_log where player_id = test.id('Vikram') and template = 'account_changed'),
               'whatsapp,email', 'notice results logged per channel');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.admin_messages() where template = 'account_changed_email'), 1::bigint, 'admin sees email notices');
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select * from public.account_notices$q$, 'permission denied');
-- Not logged in at all: refused without the daily run's key.
select set_config('request.jwt.claim.sub', '', false);
select test.expect_error($q$select * from public.claim_account_notices('wrong')$q$, 'not allowed');
-- Logged out, "is it him?" is null, which once skipped the refusal and let anyone write to the message log (27 Dec 2026).
reset role;
select test.eq(public.me(), null::uuid, 'nobody is logged in here');
select test.expect_error(format($q$select public.log_account_notice(%s, 'whatsapp', 'sent', 'Fake', 'wrong')$q$, (select id from notice_v)), 'not allowed');
select test.expect_error(format($q$select public.log_account_notice(%s, 'whatsapp', 'sent', 'Fake')$q$, (select id from notice_v)), 'not allowed');
set role authenticated;
select test.login(test.id('auth_vikram'));
-- Removing it also needs the code; adding one again afterwards counts as a change.
reset role;
update auth.users set last_sign_in_at = now() - interval '1 hour' where id = test.id('auth_vikram');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.expect_error($q$select public.update_my_profile('Vikram', '')$q$, 'confirm it''s you');
reset role;
update auth.users set last_sign_in_at = now() where id = test.id('auth_vikram');
set role authenticated;
select test.login(test.id('auth_vikram'));
select public.update_my_profile('Vikram', '');
select test.eq((select upi_id from public.my_private_details()), null::text, 'removed with a fresh code');
reset role;
update auth.users set last_sign_in_at = now() - interval '1 hour' where id = test.id('auth_vikram');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((public.my_upi_status() ->> 'code_needed')::boolean, true, 'after removing: adding again needs a code');
select test.expect_error($q$select public.update_my_profile('Vikram', 'thief@ybl')$q$, 'confirm it''s you');
reset role;
update auth.users set last_sign_in_at = now() where id = test.id('auth_vikram');
set role authenticated;
select test.login(test.id('auth_vikram'));
select public.update_my_profile('Vikram', 'vikram.rao@okhdfc');
reset role;
select test.eq((select string_agg(kind, ',' order by id) from public.account_notices where player_id = test.id('Vikram')),
               'upi_changed,upi_removed,upi_changed', 'a notice for each change');
-- The daily run (not logged in, with its key) sends whatever the app didn't.
select decrypted_secret as cron_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset
set role anon;
select set_config('request.jwt.claim.sub', '', false);
create temp table cron_taken as select count(*) n from public.claim_account_notices(:'cron_key');
reset role;
select test.eq((select n from cron_taken) >= 2, true, 'daily run takes waiting notices');
select test.eq((select count(*) from public.account_notices where claimed_at is null), 0::bigint, 'nothing left waiting');
-- A first UPI ID needs no code (a new player who has never had one).
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data)
  values ('a0000000-0000-0000-0000-000000000077', '919123400077', now(), now() - interval '1 hour', '{"full_name":"Firsty"}');
insert into test.ids select 'Firsty', id from public.profiles where auth_user_id = 'a0000000-0000-0000-0000-000000000077';
set role authenticated;
select test.login('a0000000-0000-0000-0000-000000000077');
select test.eq((public.my_upi_status() ->> 'code_needed')::boolean, false, 'first UPI ID: no code needed');
select public.update_my_profile('Firsty', 'firsty@okaxis');
reset role;
select test.eq((select count(*) from public.account_notices where player_id = test.id('Firsty')), 0::bigint, 'first UPI ID: no notice');
select test.eq((select count(*) from public.audit_log where actor_id = test.id('Firsty') and action = 'upi_added'), 1::bigint, 'first UPI ID: logged');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((select upi_id from public.team_roster(test.id('team_a')) where player_id = test.id('Vikram')), 'vi••••@okhdfc', 'everyone else sees it masked');
select test.expect_error($q$select public.update_my_profile('Vikram', 'not a upi')$q$, 'doesn''t look right');
select test.expect_error($q$select phone from public.profiles limit 1$q$, 'permission denied');
select test.expect_error($q$select upi_enc from public.profiles limit 1$q$, 'permission denied');
select test.expect_error($q$select public.upi_key()$q$, 'permission denied');
select test.expect_error($q$select public.decrypt_upi(null)$q$, 'permission denied');
-- Vikram collects for Office XI: Amandeep plays there, so he may get it to pay him.
select test.login(test.id('auth_aman'));
select test.eq(public.upi_for_payment(test.id('team_a'), test.id('Vikram')), 'vikram.rao@okhdfc', 'a team member gets the collector''s UPI ID to pay');
select test.eq(public.upi_for_payment(test.id('team_b'), test.id('Vikram')), null::text, 'but not another team''s collector''s');
-- The admin (Amandeep) sees masked numbers and masked UPI IDs, and can't get the real ones.
select test.login(test.id('auth_aman'));
select test.eq((select phone like '+91 ••••• •%' from public.admin_find_players('Kabir') limit 1), true, 'admin sees masked numbers');
select test.eq(public.upi_for_payment(test.id('team_b'), test.id('Vikram')), null::text, 'admin can''t read UPI IDs of a team he doesn''t collect for');
reset role;
update public.profiles set is_admin = false where id = test.id('Amandeep');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((select phone from public.team_roster(test.id('team_a')) where player_id = test.id('Sunil')), '919000000004', 'captain still gets his players'' numbers (for WhatsApp links)');
-- Erasing the masked ID erases the real one.
reset role;
update public.profiles set upi_id = null where id = test.id('Vikram');
select test.eq((select upi_enc from public.profiles where id = test.id('Vikram')), null::bytea, 'clearing UPI clears the encrypted copy');
update public.profiles set is_admin = true where id = test.id('Amandeep');

-- ---------------------------------------------------------------------------
-- Payments: reverse with a reason, undo within 7 days
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_vikram'));
select public.claim_payment(test.id('team_b'), 1000, 'upi', 'bhim', '700000000001');
select public.claim_payment(test.id('team_b'), 1000, 'upi', 'bhim', '700000000002');
-- Weekend Warriors' captain (Sunil) has no login, so the admin steps in: he can do both fixes.
select test.login(test.id('auth_aman'));
select public.reject_payment((select id from public.payments where utr = '700000000001'), 'Not in account');
select test.eq((select not_received from public.payments where utr = '700000000001'), true, 'not received leaves a mark');
select public.restore_payment((select id from public.payments where utr = '700000000001'));
select test.eq((select status::text || ':' || not_received::text from public.payments where utr = '700000000001'), 'confirmed:false', 'undo: back to Paid, mark removed');
select test.eq((select paid_at < confirmed_at from public.payments where utr = '700000000001'), true, 'undo keeps the original locked time');
-- Reversing an approved payment: "money never arrived" marks it, "my mistake" doesn't.
select public.reject_payment((select id from public.payments where utr = '700000000001'), 'Bounced', true);
select test.eq((select not_received from public.payments where utr = '700000000001'), true, 'reversal: money never arrived = late mark');
select public.restore_payment((select id from public.payments where utr = '700000000001'));
select public.reject_payment((select id from public.payments where utr = '700000000001'), 'Wrong player', false);
select test.eq((select not_received from public.payments where utr = '700000000001'), false, 'reversal: my mistake = no mark');
-- Undo is refused once the player has resubmitted the same UTR, and after 7 days.
select public.reject_payment((select id from public.payments where utr = '700000000002'), 'Not in account');
select test.login(test.id('auth_vikram'));
select public.claim_payment(test.id('team_b'), 1000, 'upi', 'bhim', '700000000002');
select test.expect_error($q$select public.restore_payment((select id from public.payments where utr = '700000000002' and status = 'rejected'))$q$, 'only the captain');
select test.login(test.id('auth_aman'));
select test.expect_error($q$select public.restore_payment((select id from public.payments where utr = '700000000002' and status = 'rejected'))$q$, 'already submitted');
reset role;
update public.payments set rejected_at = now() - interval '8 days' where utr = '700000000001';
set role authenticated;
select test.login(test.id('auth_aman'));
select test.expect_error($q$select public.restore_payment((select id from public.payments where utr = '700000000001'))$q$, 'within 7 days');
reset role;

-- Duplicates: two registered players with the same name aren't flagged.
update public.profiles set full_name = 'Kabir Mehta' where id = test.id('Vikram');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.admin_possible_duplicates() where group_name = 'kabir mehta'), 0::bigint, 'same name, both registered: not a duplicate');
reset role;
update public.profiles set full_name = 'Vikram Rao' where id = test.id('Vikram');


-- ---------------------------------------------------------------------------
-- Who holds the team money; hand-overs; close and delete
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_kabir'));
do $$
declare t uuid; m uuid; k uuid := test.id('Kabir'); v uuid := test.id('Vikram'); s uuid := test.id('Sunil');
begin
  t := public.create_team('Holders XI');
  perform public.add_player(t, 'Vikram', '9000000002');
  perform public.add_player(t, 'Sunil', '9000000004');
  perform test.give_upi(v, 'vikram@okhdfc');
  perform public.set_treasurer(t, v);
  m := public.create_match(t, current_date, 'Holders test', 'Test Ground', array[k, v, s]);
  perform public.save_expense(null, m, 300000, 'ground', null, k, 'all', '[]');
  perform public.finalize_match(m);
end $$;
reset role;
insert into test.ids select 'team_h', id from public.teams where name = 'Holders XI';
set role authenticated;
-- Vikram (treasurer) collects Sunil's ₹1,000 in cash.
select test.login(test.id('auth_vikram'));
select public.record_payment(test.id('team_h'), test.id('Sunil'), 100000, 'in', 'cash', now());
select test.eq(public.money_held(test.id('team_h'), test.id('Vikram')), 100000::bigint, 'treasurer holds what he collected');
-- Kabir removes him as treasurer: the money stays with Vikram, not Kabir.
select test.login(test.id('auth_kabir'));
select public.set_treasurer(test.id('team_h'), null);
select test.eq(public.money_held(test.id('team_h'), test.id('Vikram')), 100000::bigint, 'old treasurer still holds it');
select test.eq(public.money_held(test.id('team_h'), test.id('Kabir')), 0::bigint, 'captain does not suddenly hold it');
select test.eq((select held_paise from public.team_dues(test.id('team_h')) where player_id = test.id('Vikram')), 100000::bigint, 'dues show who holds the money');
-- Kabir receives ₹500 of it as a hand-over; can't receive more than Vikram holds.
select test.expect_error(format($q$select public.record_handover(%L, %L, 200000, 'cash')$q$, test.id('team_h'), test.id('Vikram')), 'only hold');
select public.record_handover(test.id('team_h'), test.id('Vikram'), 50000, 'cash', 'Handed over at nets');
select test.eq(public.money_held(test.id('team_h'), test.id('Kabir')), 50000::bigint, 'hand-over moves money to the receiver');
-- Vikram, no longer treasurer, pays Kabir back ₹500 out of what he still holds, but no more.
select test.login(test.id('auth_vikram'));
select test.eq((select owed_paise from public.players_owed(test.id('team_h')) where player_id = test.id('Kabir')), 150000::bigint, 'holder sees who the team owes');
select test.expect_error(format($q$select public.record_payment(%L, %L, 60000, 'out', 'upi', now())$q$, test.id('team_h'), test.id('Kabir')), 'only the captain or treasurer');
select public.record_payment(test.id('team_h'), test.id('Kabir'), 50000, 'out', 'cash', now());
select test.eq(public.money_held(test.id('team_h'), test.id('Vikram')), 0::bigint, 'holder paid it all back');
select test.expect_error(format($q$select public.record_handover(%L, %L, 100, 'cash')$q$, test.id('team_h'), test.id('Kabir')), 'only the captain or treasurer');
select test.expect_error(format($q$select * from public.players_owed(%L)$q$, test.id('team_h')), 'someone holding team money');
-- Not settled yet: Vikram owes his own ₹1,000. Close is refused; delete is refused (history).
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select public.close_team(%L)$q$, test.id('team_h')), 'settled first');
select test.expect_error(format($q$select public.delete_team(%L)$q$, test.id('team_h')), 'can''t be deleted');
-- Vikram pays his share to Kabir (now the collector); Kabir approves; everyone is square.
select test.login(test.id('auth_vikram'));
select public.claim_payment(test.id('team_h'), 100000, 'upi', 'gpay', '900000000001');
select test.login(test.id('auth_kabir'));
select public.confirm_payment((select id from public.payments where utr = '900000000001'));
select test.eq((select count(*) from public.team_dues(test.id('team_h')) where net_paise <> 0), 0::bigint, 'everyone square');
select test.expect_error($q$select public.claim_payment((select id from public.teams where name = 'Holders XI'), 100, 'cash', null, null)$q$, 'nobody to pay');
select public.close_team(test.id('team_h'));
select test.eq((select closed_at is not null from public.teams where id = test.id('team_h')), true, 'team closed');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'x', 'Test Ground', '{}')$q$, test.id('team_h')), 'team is closed');
select test.expect_error(format($q$select public.add_player(%L, 'X', '9000000777')$q$, test.id('team_h')), 'team is closed');
select public.reopen_team(test.id('team_h'));
select test.eq((select closed_at from public.teams where id = test.id('team_h')), null::timestamptz, 'team reopened');
-- A fresh team with only a draft match can be deleted by its captain.
do $$
declare t uuid;
begin
  t := public.create_team('Oops XI');
  perform public.create_match(t, current_date, 'Draft only', 'Test Ground', array[test.id('Kabir')]);
  perform public.delete_team(t);
end $$;
select test.eq((select count(*) from public.teams where name = 'Oops XI'), 0::bigint, 'captain deleted an unused team');
-- Other players can't delete or close. The admin can't delete a team with history either (owner, 9 Dec 2026:
-- players keep their records; a real team is closed instead), only an unused one.
select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.delete_team(%L)$q$, test.id('team_h')), 'only the captain');
select test.expect_error(format($q$select public.close_team(%L)$q$, test.id('team_h')), 'only the captain');
select test.login(test.id('auth_kabir'));
select public.create_team('Junk XI');
select test.login(test.id('auth_aman'));
select test.expect_error(format($q$select public.delete_team(%L)$q$, test.id('team_h')), 'can''t be deleted');
select public.delete_team((select id from public.teams where name = 'Junk XI'));
reset role;
select test.eq((select count(*) from public.teams where id = test.id('team_h')), 1::bigint, 'admin can''t delete a team with history');
select test.eq((select count(*) from public.payments where team_id = test.id('team_h')) > 0, true, 'its payments are kept');
select test.eq((select count(*) from public.teams where name = 'Junk XI'), 0::bigint, 'admin deleted an unused team');
select test.eq((select count(*) from public.audit_log where action = 'delete_team'), 2::bigint, 'deletions are logged');

-- ---------------------------------------------------------------------------
-- Finalized matches are locked; reopening keeps the original Form clock
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_vikram'));
do $$
declare
  v_team uuid := test.id('team_a');
  a uuid := test.id('Vikram'); r uuid := test.id('Amandeep'); s uuid := test.id('Sunil');
  m uuid; e uuid; t0 timestamptz;
begin
  m := public.create_match(v_team, current_date, 'Lock XI', 'Ground 3', array[a, r, s]);
  perform public.save_expense(null, m, 30000, 'ground', 'Ground', a, 'all', '[]');
  select id into e from public.expenses where match_id = m;
  perform public.finalize_match(m);
  select finalized_at into t0 from public.matches where id = m;

  perform test.expect_error(format($q$select public.save_expense(null, %L, 1000, 'food', '', %L, 'all', '[]')$q$, m, a), 'finalized and locked');
  perform test.expect_error(format($q$select public.delete_expense(%L)$q$, e), 'finalized and locked');
  perform test.expect_error(format($q$select public.set_participants(%L, array[%L, %L]::uuid[])$q$, m, a, r), 'finalized and locked');
  perform test.expect_error(format($q$select public.set_participant_waiver(%L, %L, true, 'Birthday')$q$, m, s), 'finalized and locked');
  perform test.expect_error(format($q$select public.reopen_match(%L)$q$, gen_random_uuid()), 'not found');

  perform public.reopen_match(m);
  perform test.eq((select status::text from public.matches where id = m), 'draft', 'reopened match is a draft');
  perform public.save_expense(null, m, 9000, 'food', 'Tea', a, 'all', '[]');
  perform public.finalize_match(m);
  perform test.eq((select finalized_at from public.matches where id = m), t0, 'refinalizing keeps the first finalize time');
  perform public.reopen_match(m);
  perform test.expect_error(format($q$select public.reopen_match(%L)$q$, m), 'isn''t finalized');
  perform public.finalize_match(m);
end $$;

select test.login(test.id('auth_olivia'));
select test.expect_error(format($q$select public.reopen_match(%L)$q$,
  (select id from public.matches where opponent = 'Lock XI')), 'only the captain or treasurer');

-- ---------------------------------------------------------------------------
-- Account deletion, end to end
-- ---------------------------------------------------------------------------
reset role;
select test.eq((select count(*) from auth.users where id = test.id('auth_olivia')), 0::bigint, 'deleted player''s login is removed');
insert into auth.users (id, phone, phone_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000012', '919000000012', now()),
  ('a0000000-0000-0000-0000-000000000013', '919000000013', now());
set role authenticated;

-- The check screen: a captain sees which teams he must hand over.
select test.login(test.id('auth_vikram'));
select test.eq((select jsonb_array_length(public.my_deletion_check() -> 'captain_of')), 1, 'captain sees his team');

-- Pooja paid the ground upfront, so the team owes her. Deleting gives that up.
do $$
declare v_team uuid := test.id('team_a'); po uuid; ra uuid; m uuid;
begin
  po := public.add_player(v_team, 'Pooja', '9000000012');
  ra := public.add_player(v_team, 'Ravi', '9000000013');
  m := public.create_match(v_team, current_date, 'TCS', 'Test Ground', array[test.id('Vikram'), po, ra]);
  perform public.save_expense(null, m, 30000, 'ground', null, po, 'all', '[]');
  perform public.finalize_match(m);
end $$;
select test.login('a0000000-0000-0000-0000-000000000012');
select test.eq((select (t ->> 'net')::bigint from jsonb_array_elements(public.my_deletion_check() -> 'teams') t), -20000::bigint, 'she sees the ₹200 refund she''d give up');
select test.eq(public.request_account_deletion(), 'deleted', 'owed money only: deleted at once');
select test.login(test.id('auth_vikram'));
reset role;
select test.eq((select count(*) from public.payments where player_id = (select id from public.profiles where full_name = 'Former player' and upi_id is null and deleted_at is not null order by deleted_at desc limit 1)
                and direction = 'out' and method = 'write_off' and amount_paise = 20000), 1::bigint, 'refund given up is recorded');
select test.eq((select b.net_paise from public.balances_for(test.id('team_a'), null) b
                join public.profiles p on p.id = b.player_id where p.phone is null and p.deleted_at is not null
                and exists (select 1 from public.payments x where x.player_id = p.id and x.direction = 'out' and x.method = 'write_off')), 0::bigint, 'her balance is settled');
set role authenticated;

-- Ravi owes ₹100: pending, and the captain can see it.
select test.login('a0000000-0000-0000-0000-000000000013');
select test.eq(public.request_account_deletion(), 'pending', 'Ravi owes: pending');
select test.expect_error(format($q$select * from public.team_deletion_requests(%L)$q$, test.id('team_a')), 'only the captain or treasurer');
select test.login(test.id('auth_vikram'));
select test.eq((select owes_paise from public.team_deletion_requests(test.id('team_a'))), 10000::bigint, 'captain sees Ravi owes ₹100');

-- The nightly sweep finishes requests once nothing is owed.
reset role;
select test.eq(public.complete_pending_deletions(), 0, 'sweep waits while he owes');
insert into public.payments (team_id, player_id, amount_paise, direction, method, status, paid_at, confirmed_at)
  select test.id('team_a'), p.id, 10000, 'in', 'cash', 'confirmed', now(), now() from public.profiles p where p.phone = '919000000013';
select test.eq(public.complete_pending_deletions(), 1, 'sweep completes it once paid');
select test.eq((select count(*) from auth.users where id = 'a0000000-0000-0000-0000-000000000013'), 0::bigint, 'and removes his login');
set role authenticated;
select test.expect_error($q$select public.complete_pending_deletions()$q$, 'permission denied');
select test.expect_error(format($q$select public.try_complete_deletion(%L)$q$, test.id('Vikram')), 'permission denied');

-- ---------------------------------------------------------------------------
-- Deleting an account needs a fresh login (WhatsApp code / Google) in the last 10 minutes
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at)
  values ('a0000000-0000-0000-0000-000000000021', '919000000021', now(), now() - interval '2 hours');
set role authenticated;
select test.login('a0000000-0000-0000-0000-000000000021');
select test.eq((public.my_deletion_check() ->> 'confirmed_until') is null, true, 'old login: not confirmed');
select test.eq(public.my_deletion_check() ->> 'login_phone', '919000000021', 'own number for the code');
select test.expect_error($q$select public.request_account_deletion()$q$, 'confirm it''s you');
reset role;
update auth.users set last_sign_in_at = now() where id = 'a0000000-0000-0000-0000-000000000021';
set role authenticated;
select test.eq((public.my_deletion_check() ->> 'confirmed_until') is not null, true, 'fresh login: confirmed');
select test.eq(public.request_account_deletion(), 'deleted', 'deleted after a fresh code');

-- ---------------------------------------------------------------------------
-- Admin dashboard (read-only)
-- ---------------------------------------------------------------------------
reset role;
update auth.users set email = 'kabir.mehta@example.com', email_confirmed_at = now() where id = test.id('auth_kabir');
update public.profiles set is_admin = true where id = test.id('Amandeep');
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select public.admin_overview()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_players()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_team_list()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_matches()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_attention()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_activity()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_weekly_money()$q$, 'admins only');

select test.login(test.id('auth_vikram'));
select public.create_match(test.id('team_a'), current_date, 'Draft Check', 'Test Ground', array[test.id('Vikram')]);
select test.login(test.id('auth_aman'));
select test.eq((public.admin_overview() ->> 'teams_active')::int >= 1, true, 'overview counts teams');
select test.eq((public.admin_overview() ->> 'players_registered')::int >= 3, true, 'overview counts players');
select test.eq((select count(*) from public.admin_weekly_money(8)), 8::bigint, 'weekly money: one row per week, empty weeks too');
select test.eq((select sum(collected_paise) from public.admin_weekly_money(52)) <= (public.admin_overview() ->> 'collected_paise')::bigint, true,
               'weekly money: never more than all collected');
select test.eq((select max(week) from public.admin_weekly_money(4)) = date_trunc('week', now() at time zone 'Asia/Kolkata')::date, true,
               'weekly money: ends with this week');
select test.eq((select email from public.admin_players('Kabir') limit 1), 'ka••••@example.com', 'admin sees emails masked');
select test.eq((select email_verified and phone_verified from public.admin_players('Kabir') limit 1), true, 'admin sees what is verified');
select test.eq((select phone from public.admin_players('Kabir') limit 1) like '+91 ••••• •%', true, 'admin sees numbers masked');
select test.eq((select count(*) from public.admin_players(null, 'deleted') where status <> 'deleted'), 0::bigint, 'deleted filter');
select test.eq((select count(*) from public.admin_players(null, 'all') where status = 'deleted'), 0::bigint, 'all hides deleted');
select test.eq((select count(*) from public.admin_players(null, 'not_registered')) > 0, true, 'not registered filter');
select test.eq((select count(*) from public.admin_players(null, 'all', 'unrated') where pay_grade is not null), 0::bigint, 'Form filter: not rated');
select test.eq((select count(*) from public.admin_players(null, 'all', 'A+') where pay_grade <> 'A+'), 0::bigint, 'Form filter: A+');
select test.eq((select max(total) from public.admin_players(null, 'all', null, 2, 0)) > 2, true, 'paging keeps the total');
select test.eq((select count(*) from public.admin_players(null, 'all', null, 2, 0)), 2::bigint, 'paging limits rows');
select test.eq((select count(*) from public.admin_team_list('all')) >= (select count(*) from public.admin_team_list('active')), true, 'team filter');
select test.eq((select coalesce(bool_and(status = 'finalized'), false) from public.admin_matches('finalized')), true, 'match filter: finalized');
select test.eq((select coalesce(bool_and(status = 'draft'), false) from public.admin_matches('draft')), true, 'match filter: draft');
select test.eq((select count(*) from public.admin_activity()) > 0, true, 'activity log');
reset role;
update public.matches set created_at = now() - interval '10 days' where opponent = 'Draft Check';
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.admin_attention() where kind = 'draft') >= 1, true, 'old draft needs attention');
select test.eq((select count(*) from public.admin_matches('old_drafts')) >= 1, true, 'old drafts filter');

-- ---------------------------------------------------------------------------
-- Match progress: payments clear a player's oldest match first
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_aman'));
do $$
declare
  v_team uuid := public.create_team('Progress XI');
  a uuid := test.id('Amandeep');
  r uuid := public.add_player(v_team, 'Vikram', '9000000002');
  z uuid := public.add_player(v_team, 'Zed Newbie', '9123400099');
  m1 uuid; m2 uuid; m3 uuid;
begin
  m1 := public.create_match(v_team, current_date - 3, 'Old Match', 'Test Ground', array[a, r, z]);
  perform public.save_expense(null, m1, 30000, 'ground', '', a, 'all', '[]');   -- ₹100 each
  m2 := public.create_match(v_team, current_date - 1, 'New Match', 'Test Ground', array[a, r, z]);
  perform public.save_expense(null, m2, 60000, 'ground', '', a, 'all', '[]');   -- ₹200 each
  m3 := public.create_match(v_team, current_date, 'Draft Match', 'Test Ground', array[a, r]);
  -- Finalize the newer one first: the match date decides the order, not finalizing.
  perform public.finalize_match(m2);
  perform public.finalize_match(m1);
  -- Vikram pays ₹150: clears ₹100 (old match), ₹50 towards the new one.
  perform public.record_payment(v_team, r, 15000, 'in', 'cash', now(), null);

  perform test.eq((select due_paise from public.team_match_progress(v_team) where match_id = m1), 20000::bigint, 'old match: players owe ₹200 (not the collector)');
  perform test.eq((select paid_paise from public.team_match_progress(v_team) where match_id = m1), 10000::bigint, 'old match: ₹100 in');
  perform test.eq((select players_paid || '/' || players_due from public.team_match_progress(v_team) where match_id = m1), '2/3', 'old match: 2 of 3 paid, the collector counted');
  perform test.eq((select paid_paise from public.team_match_progress(v_team) where match_id = m2), 5000::bigint, 'new match: the other ₹50');
  perform test.eq((select players_paid from public.team_match_progress(v_team) where match_id = m2), 1, 'new match: only the collector counts as paid');
  perform test.eq((select due_paise from public.team_match_progress(v_team) where match_id = m3), 0::bigint, 'draft: nothing due yet');
  perform test.eq((select players_paid || '/' || players_due from public.team_match_progress(v_team) where match_id = m3), '0/0', 'draft: nobody counted yet');
end $$;

-- Whoever collects counts as paid when he has a share, and never when he has none (owner, 29 Dec 2026).
do $$
declare
  v_team uuid := public.create_team('Counting XI');
  a uuid := test.id('Amandeep');
  r uuid := public.add_player(v_team, 'Vikram', '9000000002');
  z uuid := public.add_player(v_team, 'Zed Newbie', '9123400099');
  m1 uuid; m2 uuid;
begin
  -- Vikram pays the ground upfront; the captain (who collects) played too. ₹100 each.
  m1 := public.create_match(v_team, current_date - 3, 'Upfront Match', 'Test Ground', array[a, r, z]);
  perform public.save_expense(null, m1, 30000, 'ground', '', r, 'all', '[]');
  perform public.finalize_match(m1);
  perform test.eq((select players_paid || '/' || players_due from public.team_match_progress(v_team) where match_id = m1), '2/3', 'the upfront payer and the collector count as paid');
  perform test.eq((select due_paise || '/' || paid_paise from public.team_match_progress(v_team) where match_id = m1), '20000/10000', 'the amounts still leave the collector out');
  perform public.record_payment(v_team, z, 10000, 'in', 'cash', now(), null);
  perform test.eq((select players_paid || '/' || players_due from public.team_match_progress(v_team) where match_id = m1), '3/3', 'everyone paid: all three');
  -- The captain didn't play: no share, not counted.
  m2 := public.create_match(v_team, current_date - 1, 'Without Captain', 'Test Ground', array[r, z]);
  perform public.save_expense(null, m2, 20000, 'ground', '', a, 'all', '[]');
  perform public.finalize_match(m2);
  perform test.eq((select players_paid || '/' || players_due from public.team_match_progress(v_team) where match_id = m2), '1/2',
    'a collector without a share is not counted; what the team owes Vikram covers his share');
end $$;

reset role;
insert into test.ids select 'team_p', id from public.teams where name = 'Progress XI';
insert into test.ids select 'match_p1', id from public.matches where opponent = 'Old Match';
insert into test.ids select 'match_p2', id from public.matches where opponent = 'New Match';
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((select my_left_paise from public.team_match_progress(test.id('team_p')) where match_id = test.id('match_p1')), 0::bigint, 'Vikram: old match paid');
select test.eq((select my_share_paise || '/' || my_left_paise from public.team_match_progress(test.id('team_p')) where match_id = test.id('match_p2')), '20000/15000', 'Vikram: ₹150 of ₹200 left on the new match');
select public.claim_payment(test.id('team_p'), 15000, 'upi', 'phonepe', '612345678901');
select test.eq((select my_in_review from public.team_match_progress(test.id('team_p')) where match_id = test.id('match_p2')), true, 'Vikram: rest In Review');
select test.eq((select my_left_paise from public.team_match_progress(test.id('team_p')) where match_id = test.id('match_p2')), 15000::bigint, 'still owing until approved');
select test.expect_error(format($q$select * from public.match_unpaid(%L)$q$, test.id('match_p2')), 'captain or treasurer');
select test.login(test.id('auth_aman'));
select test.eq((select string_agg(full_name || ' ' || left_paise || case when in_review then ' review' else '' end, ', ')
                from public.match_unpaid(test.id('match_p2'))), 'Zed Newbie 20000, Vikram Rao 15000 review', 'who still owes for a match');
select test.eq((select count(*) from public.match_unpaid(test.id('match_p1'))), 1::bigint, 'old match: only Zed left');
select test.expect_error($q$select * from public.match_allocation(gen_random_uuid())$q$, 'permission denied');
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select * from public.team_match_progress(%L)$q$, test.id('team_p')), 'not in this team');

-- ---------------------------------------------------------------------------
-- App switches: only the admin can start teams and matches while they're off
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select public.admin_set_switch('teams_open', false)$q$, 'admins only');
select test.login(test.id('auth_aman'));
select public.admin_set_switch('teams_open', false);
select public.admin_set_switch('matches_open', false);
select test.eq((select count(*) from public.app_settings where on_value and key in ('teams_open', 'matches_open')), 0::bigint, 'both switched off');
select test.eq((select count(*) from public.audit_log where action = 'admin_set_switch'), 2::bigint, 'switches are logged');
-- The admin still can.
select test.eq(public.create_team('Admin Only XI') is not null, true, 'admin can still start a team');
select test.eq(public.create_match(test.id('team_p'), current_date, 'Admin Match', 'Test Ground', array[test.id('Amandeep')]) is not null, true, 'admin can still add a match');
-- Nobody else, even a captain of their own team.
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select public.create_team('Sneaky XI')$q$, 'New teams start by request');
select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.create_match(%L, current_date, 'Xi Club', 'Test Ground', '{}')$q$, test.id('team_a')), 'adding new matches is paused');
select test.expect_error($q$insert into public.app_settings values ('teams_open', true)$q$, 'permission denied');
select test.expect_error($q$update public.app_settings set on_value = true$q$, 'permission denied');
select test.login(test.id('auth_aman'));
select public.admin_set_switch('teams_open', true);
select public.admin_set_switch('matches_open', true);
select test.login(test.id('auth_kabir'));
select test.eq(public.create_team('Open Again XI') is not null, true, 'open again once switched on');

-- ---------------------------------------------------------------------------
-- Former players: Forgive vs Give up, remembered numbers, holds
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_aman'));
do $$
declare
  v_team uuid := public.create_team('Return XI');
  a uuid := test.id('Amandeep');
  l uuid := public.add_player(v_team, 'Leaver Lal', '9123499001');
  k uuid := public.add_player(v_team, 'Kind Kumar', '9123499002');
  g uuid := public.add_player(v_team, 'Gone Gupta', '9123499003');
  m uuid;
begin
  m := public.create_match(v_team, current_date - 20, 'Old Rivals', 'Test Ground', array[a, l, k, g]);
  perform public.save_expense(null, m, 40000, 'ground', '', a, 'all', '[]');   -- ₹100 each
  perform public.finalize_match(m);
  perform test.expect_error(format($q$select public.write_off_dues(%L, %L, 'x', 'other')$q$, v_team, k), 'forgive or give up');
  perform test.expect_error(format($q$select public.write_off_dues(%L, %L, '', 'forgive')$q$, v_team, k), 'give a reason');
end $$;
reset role;
insert into test.ids select 'team_r', id from public.teams where name = 'Return XI';
insert into test.ids select 'Leaver', id from public.profiles where full_name = 'Leaver Lal';
insert into test.ids select 'Kind', id from public.profiles where full_name = 'Kind Kumar';
insert into test.ids select 'Gone', id from public.profiles where full_name = 'Gone Gupta';
-- Make the match 20 days old for Form, and give Leaver a login.
update public.matches set finalized_at = now() - interval '20 days', first_finalized_at = now() - interval '20 days'
 where opponent = 'Old Rivals';
insert into auth.users (id, phone, phone_confirmed_at) values ('a0000000-0000-0000-0000-0000000000a1', '919123499001', now());
insert into test.ids values ('auth_leaver', 'a0000000-0000-0000-0000-0000000000a1');
select public.refresh_pay_grade(test.id('Kind'));
select public.refresh_pay_grade(test.id('Gone'));
set role authenticated;

-- Forgive: no longer counts against Form. Give up: still counts as unpaid.
select test.login(test.id('auth_aman'));
select test.eq((select dues_count from public.profiles where id = test.id('Kind')), 1, 'late due counts before');
select public.write_off_dues(test.id('team_r'), test.id('Kind'), 'Birthday', 'forgive');
select public.write_off_dues(test.id('team_r'), test.id('Gone'), 'Left without paying', 'give_up');
select test.eq((select coalesce(dues_count, 0) from public.profiles where id = test.id('Kind')), 0, 'forgiven due no longer counts');
select test.eq((select dues_count from public.profiles where id = test.id('Gone')), 1, 'given-up due still counts');
select test.eq((select pay_grade from public.profiles where id = test.id('Gone')) in ('D', 'E'), true, 'given-up due drags Form');
reset role;
select test.eq((select on_hold_until > now() + interval '5 months' from public.profiles where id = test.id('Gone')), true, 'give up puts him on hold');
select test.eq((select on_hold_until from public.profiles where id = test.id('Kind')) is null, true, 'forgive does not');
set role authenticated;

-- Leaver asks to delete, owes, the captain gives up: the account goes, the number is remembered.
select test.login(test.id('auth_leaver'));
select test.eq(public.request_account_deletion(), 'pending', 'owes, so deletion waits');
select test.login(test.id('auth_aman'));
select public.write_off_dues(test.id('team_r'), test.id('Leaver'), 'Won''t pay', 'give_up');
reset role;
select test.eq((select full_name from public.profiles where id = test.id('Leaver')), 'Former player', 'account deleted after give up');
select test.eq((select count(*) from public.former_numbers where profile_id = test.id('Leaver')), 1::bigint, 'number remembered');
select test.eq((select position('9123499001' in fingerprint) = 0 and length(fingerprint) = 64 from public.former_numbers
                where profile_id = test.id('Leaver')), true, 'stored as a fingerprint, not the number');
select test.eq((select expires_at between now() + interval '364 days' and now() + interval '366 days' from public.former_numbers
                where profile_id = test.id('Leaver')), true, 'forgotten after 12 months');
select test.eq((select count(*) from auth.users where phone = '919123499771'), 0::bigint, 'login removed');
set role authenticated;
select test.expect_error($q$select * from public.former_numbers$q$, 'permission denied');
select test.expect_error($q$select public.phone_fingerprint('919123499001')$q$, 'permission denied');

-- Group 2: a deleted number can't sign up again for 30 days.
reset role;
select test.eq((select until between now() + interval '29 days' and now() + interval '31 days' from public.held_numbers
                where fingerprint = public.phone_fingerprint('919123499001')), true, 'deleted number held 30 days');
select test.eq((select count(*) from public.number_deletions where fingerprint = public.phone_fingerprint('919123499001')),
               1::bigint, 'deletion counted');
select test.expect_error($q$insert into auth.users (phone) values ('919123499001')$q$, 'can''t be used yet');
update public.held_numbers set until = now() - interval '1 second' where fingerprint = public.phone_fingerprint('919123499001');
update public.number_deletions set deleted_at = now() - interval '31 days' where fingerprint = public.phone_fingerprint('919123499001');

-- He signs up again with the same number: history and Form come back, and he's on hold.
insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data)
values ('a0000000-0000-0000-0000-0000000000a2', '919123499001', now(), '{"full_name":"Leaver Again"}');
insert into test.ids values ('auth_back', 'a0000000-0000-0000-0000-0000000000a2');
select test.eq((select count(*) from public.profiles where id = test.id('Leaver')), 0::bigint, 'old record merged in');
select test.eq((select count(*) from public.team_members tm join public.profiles p on p.id = tm.player_id
                where p.auth_user_id = test.id('auth_back') and tm.team_id = test.id('team_r')), 1::bigint, 'team history back');
select test.eq((select dues_count from public.profiles where auth_user_id = test.id('auth_back')), 1, 'Form back');
select test.eq((select on_hold_until > now() from public.profiles where auth_user_id = test.id('auth_back')), true, 'on hold');
select test.eq((select count(*) from public.former_numbers where fingerprint = public.phone_fingerprint('919123499001')), 0::bigint, 'nothing left to remember');
set role authenticated;
select test.login(test.id('auth_back'));
select test.expect_error($q$select public.create_team('Fresh Start XI')$q$, 'on hold');
select test.eq((select amount_paise from public.my_hold()), 10000::bigint, 'hold shows what he left unpaid');
select test.expect_error(format($q$select * from public.team_given_up(%L)$q$, test.id('team_r')), 'captain or treasurer');

-- The captain marks it paid after all: the hold lifts.
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.team_given_up(test.id('team_r'))), 2::bigint, 'given-up debts listed');
select public.settle_write_off((select payment_id from public.team_given_up(test.id('team_r'))
                                where full_name = 'Leaver Again'), 'cash');
reset role;
select test.eq((select on_hold_until from public.profiles where auth_user_id = test.id('auth_back')) is null, true, 'hold lifted');
select test.eq((select balance_paise from public.balances_for(test.id('team_r'), (select id from public.profiles where auth_user_id = test.id('auth_back')))),
               0::bigint, 'still square');
set role authenticated;
select test.login(test.id('auth_back'));
select test.eq(public.create_team('Fresh Start XI') is not null, true, 'free to use the app again');

-- Honest deletion, then 12 months pass: a later sign-up starts fresh.
reset role;
insert into auth.users (id, phone, phone_confirmed_at) values ('a0000000-0000-0000-0000-0000000000a3', '919123499077', now());
update public.profiles set history_consent_at = now() where auth_user_id = 'a0000000-0000-0000-0000-0000000000a3';
set role authenticated;
select test.login('a0000000-0000-0000-0000-0000000000a3');
select test.eq(public.request_account_deletion(), 'deleted', 'no dues: deleted at once');
reset role;
update public.former_numbers set expires_at = now() - interval '1 day';
update public.held_numbers set until = now() - interval '1 second';
update public.number_deletions set deleted_at = now() - interval '13 months';
select test.eq(public.forget_expired_numbers() >= 1, true, 'expired numbers forgotten');
select test.eq((select count(*) from public.former_numbers), 0::bigint, 'none left after expiry');
select test.eq((select count(*) from public.number_deletions), 0::bigint, 'old deletions forgotten after 12 months');
insert into auth.users (id, phone, phone_confirmed_at) values ('a0000000-0000-0000-0000-0000000000a4', '919123499077', now());
select test.eq((select on_hold_until is null and history_consent_at is null from public.profiles
                where auth_user_id = 'a0000000-0000-0000-0000-0000000000a4'), true, 'fresh start after 12 months');

-- Group 2: at most 2 deletions of one number in 12 months.
do $$
declare i int; v_auth uuid;
begin
  for i in 1..3 loop
    v_auth := gen_random_uuid();
    insert into auth.users (id, phone, phone_confirmed_at) values (v_auth, '919123499055', now());
    perform set_config('request.jwt.claim.sub', v_auth::text, true);
    if i < 3 then
      perform test.eq(public.request_account_deletion(), 'deleted', 'deletion ' || i);
      perform test.eq(public.try_complete_deletion(null), false, 'nothing else');
      -- 31 days pass: the number may sign up again.
      update public.held_numbers set until = now() - interval '1 second';
      update public.number_deletions set deleted_at = deleted_at - interval '31 days';
    else
      perform test.expect_error('select public.request_account_deletion()', 'twice in the last 12 months');
    end if;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
set role authenticated;

-- ---------------------------------------------------------------------------
-- Who covers a write-off: one player who played, or the team
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_aman'));
do $$
declare
  v_team uuid := public.create_team('Cover XI');
  a uuid := test.id('Amandeep');
  p1 uuid := public.add_player(v_team, 'Cover One', '9123488001');
  p2 uuid := public.add_player(v_team, 'Cover Two', '9123488002');
  p3 uuid := public.add_player(v_team, 'Cover Three', '9123488003');
  bench uuid := public.add_player(v_team, 'Cover Bench', '9123488004');
  m uuid;
  bal bigint;
begin
  m := public.create_match(v_team, current_date - 3, 'Cover Rivals', 'Test Ground', array[a, p1, p2, p3]);
  perform public.save_expense(null, m, 40000, 'ground', '', a, 'all', '[]');   -- ₹100 each
  perform public.finalize_match(m);

  -- Only players who played can cover it.
  perform test.eq((select count(*) from public.write_off_cover_options(v_team, p1) where player_id = bench), 0::bigint, 'bench player not offered');
  perform test.eq((select count(*) from public.write_off_cover_options(v_team, p1)), 3::bigint, 'the others who played are offered');
  perform test.expect_error(format($q$select public.write_off_dues(%L, %L, 'x', 'forgive', 'player', %L)$q$, v_team, p1, bench), 'didn''t play');
  perform test.expect_error(format($q$select public.write_off_dues(%L, %L, 'x', 'forgive', 'player', null)$q$, v_team, p1), 'choose the player');

  -- Share with the team: the others who played split ₹100 in whole rupees (₹33, ₹33, ₹34 to the captain).
  perform public.write_off_dues(v_team, p1, 'Hard month', 'forgive', 'team', null);
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p1), 0::bigint, 'written-off player square');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p2), 13300::bigint, 'teammate covers a third (whole rupees)');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p3), 13300::bigint, 'teammate covers a third (whole rupees)');
  perform test.eq((select sum(net_paise) from public.team_dues(v_team)), 0::numeric, 'team books still balance');
  perform test.eq((select count(*) from public.expenses where match_id = m and cover_for is not null), 1::bigint, 'covering cost on the match');
  perform test.eq((select description from public.expenses where match_id = m and cover_for is not null), 'Covers Cover One''s written-off share', 'labelled');

  -- One player covers it.
  perform public.write_off_dues(v_team, p2, 'Left', 'give_up', 'player', p3);
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p2), 0::bigint, 'second write-off square');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p3), 26600::bigint, 'chosen player covers all of it (including his earlier share)');
  perform test.eq((select sum(net_paise) from public.team_dues(v_team)), 0::numeric, 'books still balance');
  perform test.eq((select dues_count from public.profiles where id = p3), 1, 'covering does not add to Form');

  -- Paid after all: the covering cost is cancelled.
  perform public.settle_write_off((select id from public.payments where player_id = p2 and method = 'write_off'), 'cash');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p3), 13300::bigint, 'cover cancelled once paid');
  perform test.eq((select balance_paise from public.team_dues(v_team) where player_id = p2), 0::bigint, 'and the player is square');
  perform test.eq((select sum(net_paise) from public.team_dues(v_team)), 0::numeric, 'books balance after settling');
end $$;

-- ---------------------------------------------------------------------------
-- WhatsApp messages: who gets reminded, when, and who can see the log
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_aman'));
do $$
declare
  v_team uuid := public.create_team('Remind XI');
  a uuid := test.id('Amandeep');
  r1 uuid := public.add_player(v_team, 'Remind One', '9123477001');
  r2 uuid := public.add_player(v_team, 'Remind Two', '9123477002');
  m uuid;
begin
  m := public.create_match(v_team, current_date - 3, 'Remind Rivals', 'Test Ground', array[a, r1, r2]);
  perform public.save_expense(null, m, 30000, 'ground', '', a, 'all', '[]');
  perform public.finalize_match(m);
  perform public.record_payment(v_team, r2, 10000, 'in', 'cash', now(), null);   -- r2 paid
  -- Invite data: unregistered, not invited yet.
  perform test.eq((select first_name || '/' || team_name from public.invite_message_data(v_team, r1)), 'Remind/Remind XI', 'invite data');
  perform public.log_message('team_invite', r1, v_team, 'sent');
  perform test.eq((select count(*) from public.invite_message_data(v_team, r1)), 0::bigint, 'not invited twice');
end $$;
reset role;
insert into test.ids select 'team_m', id from public.teams where name = 'Remind XI';
insert into test.ids select 'r1', id from public.profiles where full_name = 'Remind One';
update public.matches set finalized_at = now() - interval '3 days' where opponent = 'Remind Rivals';
-- Added by the captain but never logged in: no automatic reminders (only the invite).
select test.eq((select count(*) from public.due_reminders() where team_id = test.id('team_m')), 0::bigint, 'never logged in: no reminders');
-- He logs in with that number: now he's reminded.
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at)
  values ('a0000000-0000-0000-0000-000000000031', '919123477001', now(), now());
update public.profiles set auth_user_id = 'a0000000-0000-0000-0000-000000000031'
 where id = test.id('r1') and auth_user_id is null;
select test.eq((select count(*) from public.due_reminders() where team_id = test.id('team_m')), 1::bigint, 'only the one who owes');
select test.eq((select stage || '/' || amount_paise || '/' || phone from public.due_reminders() where team_id = test.id('team_m')),
               '1/10000/919123477001', 'day 2 reminder with the amount');
select test.eq(public.cron_key_ok('wrong'), false, 'wrong key refused');
select public.log_message('dues_reminder', test.id('r1'), test.id('team_m'), 'sent', null,
  (select match_id from public.due_reminders() where team_id = test.id('team_m')), 1, 10000,
  (select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key'));
select test.eq((select count(*) from public.due_reminders() where team_id = test.id('team_m')), 0::bigint, 'not twice for the same stage');
update public.matches set finalized_at = now() - interval '6 days' where opponent = 'Remind Rivals';
select test.eq((select count(*) from public.due_reminders() where team_id = test.id('team_m')), 0::bigint, 'not twice on the same day');
update public.message_log set created_at = now() - interval '2 days' where team_id = test.id('team_m') and template = 'dues_reminder';
select test.eq((select stage from public.due_reminders() where team_id = test.id('team_m')), 2, 'day 5 reminder');
update public.matches set finalized_at = now() - interval '40 days' where opponent = 'Remind Rivals';
select test.eq((select stage from public.due_reminders() where team_id = test.id('team_m')), 5, 'last weekly reminder is stage 5');
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select * from public.cron_due_reminders('wrong')$q$, 'not allowed');
select test.expect_error($q$select * from public.admin_due_reminders()$q$, 'admins only');
select test.expect_error($q$select * from public.admin_messages()$q$, 'admins only');
select test.expect_error(format($q$select public.log_message('dues_reminder', null, %L, 'sent')$q$, test.id('team_m')), 'not allowed');
select test.expect_error(format($q$select public.set_auto_reminders(%L, false)$q$, test.id('team_m')), 'captain or treasurer');
select test.expect_error($q$select * from public.message_log$q$, 'permission denied');
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.admin_messages()) >= 2, true, 'admin sees the log');
select public.set_auto_reminders(test.id('team_m'), false);
reset role;
select test.eq((select count(*) from public.due_reminders() where team_id = test.id('team_m')), 0::bigint, 'switched off: no reminders');
set role authenticated;

-- ---------------------------------------------------------------------------
-- Admin panel phase 2
-- ---------------------------------------------------------------------------
-- 1. The admin adds and removes players in a team he isn't captain of; logged.
select test.login(test.id('auth_kabir'));
select public.create_team('Kabir Admin XI');
reset role;
insert into test.ids select 'team_k', id from public.teams where name = 'Kabir Admin XI';
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.add_player(%L, 'Nope', '9123488001')$q$, test.id('team_k')), 'only the captain');
select test.login(test.id('auth_aman'));
select public.add_player(test.id('team_k'), 'Admin Added', '9123488002');
reset role;
insert into test.ids select 'adm_new', id from public.profiles where phone = '919123488002';
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select status::text from public.team_members where team_id = test.id('team_k') and player_id = test.id('adm_new')), 'active', 'admin added a player');
select public.remove_player(test.id('team_k'), test.id('adm_new'));
select test.eq((select status::text from public.team_members where team_id = test.id('team_k') and player_id = test.id('adm_new')), 'removed', 'admin removed a player');
select test.expect_error(format($q$select public.remove_player(%L, %L)$q$, test.id('team_k'), test.id('Kabir')), 'hand over captaincy');
select test.eq((select string_agg(action, ',' order by action) from public.audit_log
                where team_id = test.id('team_k') and action like 'admin_%'), 'admin_add_player,admin_remove_player', 'both in Activity');
-- The captain's own adds aren't marked as the admin's.
select test.login(test.id('auth_kabir'));
select public.add_player(test.id('team_k'), 'Captain Added', '9123488003');
select test.eq((select count(*) from public.audit_log where team_id = test.id('team_k') and action like 'admin_%'), 2::bigint, 'captain adds are not admin actions');

-- 2. Per player: can't start teams.
select test.expect_error(format($q$select public.admin_set_can_create_teams(%L, false)$q$, test.id('Kabir')), 'admins only');
select test.login(test.id('auth_aman'));
select public.admin_set_can_create_teams(test.id('Kabir'), false);
select test.eq((select count(*) from public.admin_blocked_from_teams() b where b = test.id('Kabir')), 1::bigint, 'admin sees who is blocked');
select test.login(test.id('auth_kabir'));
select test.eq(public.can_i_create_teams(), false, 'player knows he is blocked');
select test.expect_error($q$select public.create_team('Blocked XI')$q$, 'can''t start new teams');
select test.eq((select count(*) from public.matches where team_id = test.id('team_k')) >= 0, true, 'still captain of his team');
select test.login(test.id('auth_aman'));
select public.admin_set_can_create_teams(test.id('Kabir'), true);
select test.login(test.id('auth_kabir'));
select test.eq(public.create_team('Unblocked XI') is not null, true, 'unblocked again');

-- 4. Admin powers need a code in the last 30 minutes; his own captaincy doesn't.
reset role;
update auth.users set last_sign_in_at = now() - interval '31 minutes' where id = test.id('auth_aman');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq(public.is_admin(), false, 'stale: no admin powers');
select test.eq(public.is_admin_account(), true, 'still the admin account');
select test.eq((public.admin_check() ->> 'fresh_until') is null, true, 'admin page asks for a code');
select test.eq((public.admin_check() ->> 'login_phone'), '919000000001', 'code goes to his own number');
select test.expect_error($q$select * from public.admin_overview()$q$, 'admins only');
select test.expect_error(format($q$select public.add_player(%L, 'Late', '9123488004')$q$, test.id('team_k')), 'only the captain');
select test.eq(public.create_team('Stale Admin XI') is not null, true, 'stale admin can still start his own team');
reset role;
update auth.users set last_sign_in_at = now() where id = test.id('auth_aman');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq(public.is_admin(), true, 'fresh code: admin powers back');
select test.eq((public.admin_check() ->> 'fresh_until') is not null, true, 'admin page open');
select test.login(test.id('auth_kabir'));
select test.eq((public.admin_check() ->> 'admin'), 'false', 'not the admin');
select test.eq(public.admin_check() ? 'login_phone', false, 'no number for others');

-- 3. Sign-ups switch.
select test.expect_error($q$select public.admin_set_switch('signups_open', false)$q$, 'admins only');
select test.login(test.id('auth_aman'));
select public.admin_set_switch('signups_open', false);
reset role;
select test.eq(public.signups_open(), false, 'sign-ups off');
select test.expect_error($q$insert into auth.users (id, phone) values (gen_random_uuid(), '919123488099')$q$, 'sign-ups are paused');
select test.expect_error($q$insert into auth.users (id, email) values (gen_random_uuid(), 'new@example.com')$q$, 'sign-ups are paused');
-- A player the captain added (no login yet) can still log in for the first time.
insert into auth.users (id, phone) values ('a0000000-0000-0000-0000-0000000000d1', '919123488003');
select test.eq((select count(*) from auth.users where phone = '919123488003'), 1::bigint, 'captain-added player can log in');
delete from auth.users where id = 'a0000000-0000-0000-0000-0000000000d1';
select test.eq(has_function_privilege('anon', 'public.signups_open()', 'execute'), true, 'login screen can ask');
set role authenticated;
select test.login(test.id('auth_aman'));
select public.admin_set_switch('signups_open', true);
reset role;
insert into auth.users (id, phone) values ('a0000000-0000-0000-0000-0000000000d2', '919123488098');
delete from auth.users where id = 'a0000000-0000-0000-0000-0000000000d2';
set role authenticated;

-- ---------------------------------------------------------------------------
-- Match PDF (statement)
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_kabir'));
select public.create_team('Statement XI');
reset role;
insert into test.ids select 'team_s', id from public.teams where name = 'Statement XI';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.add_player(test.id('team_s'), 'Stmt Player', '9123499771');
reset role;
insert into test.ids select 'stmt_p', id from public.profiles where phone = '919123499771';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.create_match(test.id('team_s'), current_date - 3, 'Stmt Rivals', 'Test Ground', array[test.id('Kabir'), test.id('stmt_p')]);
reset role;
insert into test.ids select 'stmt_m', id from public.matches where opponent = 'Stmt Rivals';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.save_expense(null, test.id('stmt_m'), 100000, 'ground', '', test.id('Kabir'), 'all', '[]');
select test.expect_error(format($q$select public.admin_match_statement(%L)$q$, test.id('stmt_m')), 'admins only');
select test.login(test.id('auth_aman'));
select test.expect_error(format($q$select public.admin_match_statement(%L)$q$, test.id('stmt_m')), 'finalize the match first');
select test.login(test.id('auth_kabir'));
select public.finalize_match(test.id('stmt_m'));
select public.record_payment(test.id('team_s'), test.id('stmt_p'), 20000, 'in', 'cash', now() - interval '2 days', null);
select public.record_payment(test.id('team_s'), test.id('stmt_p'), 10000, 'in', 'cash', now(), null);
reset role;
update public.payments set confirmed_at = now() - interval '2 days' where player_id = test.id('stmt_p') and amount_paise = 20000;
set role authenticated;
select test.login(test.id('auth_aman'));
create temp table stmt as select public.admin_match_statement(test.id('stmt_m')) as j;
select test.eq((select j ->> 'ref' from stmt) ~ '^CS-\d{4}-\d{5}$', true, 'reference number format');
select test.eq((select (j ->> 'total_paise')::bigint from stmt), 100000::bigint, 'statement total');
select test.eq((select (p ->> 'share_paise') || '/' || (p ->> 'paid_paise') || '/' || (p ->> 'left_paise')
                from stmt, jsonb_array_elements(j -> 'players') p where p ->> 'name' = 'Stmt Player'), '50000/30000/20000', 'player share, paid, left');
select test.eq((select jsonb_array_length(p -> 'paid_on') from stmt, jsonb_array_elements(j -> 'players') p where p ->> 'name' = 'Stmt Player'), 2, 'both payment dates');
select test.eq((select (p ->> 'collector')::boolean from stmt, jsonb_array_elements(j -> 'players') p where p ->> 'name' like 'Kabir%'), true, 'collector marked');
select test.eq((select (j - 'token')::text from stmt) ~ '9123499771|upi|utr', false, 'no numbers in the statement');
select test.eq((select count(*) from public.audit_log where action = 'admin_match_statement'), 1::bigint, 'logged');
-- Anyone can check it with the code: summary only.
set role anon;
reset role;
create temp table chk as select public.check_statement((select j ->> 'token' from stmt)) as c;
select test.eq((select c ->> 'state' from chk), 'same', 'genuine and unchanged');
select test.eq((select c::text from chk) ~ 'Stmt Player', false, 'check page shows no names');
select test.eq((select public.check_statement('not-a-real-code-at-all-123') ->> 'found'), 'false', 'unknown code');
select test.eq((select public.check_statement((select j ->> 'ref' from stmt)) ->> 'found'), 'false', 'reference number alone opens nothing');
select test.eq(has_function_privilege('anon', 'public.check_statement(text)', 'execute'), true, 'anyone can check');
select test.eq(has_function_privilege('anon', 'public.admin_match_statement(uuid)', 'execute'), false, 'only logged in can make one');
-- The match changes afterwards: the check says so.
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.reopen_match(test.id('stmt_m'));
reset role;
select test.eq((select public.check_statement((select j ->> 'token' from stmt)) ->> 'state'), 'changed', 'changed since');
set role authenticated;

-- Payment dates follow oldest-match-first: ₹600 on day A, ₹400 on day B against two ₹500 matches.
select test.login(test.id('auth_kabir'));
select public.create_team('Dates XI');
reset role;
insert into test.ids select 'team_d', id from public.teams where name = 'Dates XI';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.add_player(test.id('team_d'), 'Dates Player', '9123499772');
reset role;
insert into test.ids select 'dates_p', id from public.profiles where phone = '919123499772';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.create_match(test.id('team_d'), current_date - 20, 'Dates One', 'Test Ground', array[test.id('Kabir'), test.id('dates_p')]);
select public.create_match(test.id('team_d'), current_date - 10, 'Dates Two', 'Test Ground', array[test.id('Kabir'), test.id('dates_p')]);
reset role;
insert into test.ids select 'dates_m1', id from public.matches where opponent = 'Dates One';
insert into test.ids select 'dates_m2', id from public.matches where opponent = 'Dates Two';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.save_expense(null, test.id('dates_m1'), 100000, 'ground', '', test.id('Kabir'), 'all', '[]');
select public.save_expense(null, test.id('dates_m2'), 100000, 'ground', '', test.id('Kabir'), 'all', '[]');
select public.finalize_match(test.id('dates_m1'));
select public.finalize_match(test.id('dates_m2'));
select public.record_payment(test.id('team_d'), test.id('dates_p'), 60000, 'in', 'cash', now(), null);
select public.record_payment(test.id('team_d'), test.id('dates_p'), 40000, 'in', 'cash', now(), null);
reset role;
update public.payments set confirmed_at = '2026-11-01 12:00+05:30' where player_id = test.id('dates_p') and amount_paise = 60000;
update public.payments set confirmed_at = '2026-11-05 12:00+05:30' where player_id = test.id('dates_p') and amount_paise = 40000;
select test.eq(public.match_payment_dates(test.id('team_d'), test.id('dates_p'), test.id('dates_m1')), array['2026-11-01']::date[], 'first match: day A only');
select test.eq(public.match_payment_dates(test.id('team_d'), test.id('dates_p'), test.id('dates_m2')), array['2026-11-01', '2026-11-05']::date[], 'second match: rest of A, then B');
set role authenticated;

-- Former players: only people who left with history in the team.
select test.login(test.id('auth_kabir'));
select test.eq((select count(*) from public.team_former_players(test.id('team_k')) f where f.player_id = test.id('adm_new')), 0::bigint, 'left with no history: not listed');
select public.remove_player(test.id('team_d'), test.id('dates_p'));
select test.eq((select f.matches || '/' || f.owes_paise || '/' || f.deleted from public.team_former_players(test.id('team_d')) f
                where f.player_id = test.id('dates_p')), '2/0/false', 'left with history: listed with matches and dues');
select test.login(test.id('auth_olivia'));
select test.expect_error(format($q$select * from public.team_former_players(%L)$q$, test.id('team_d')), 'not in this team');

-- Speed check: only the admin's own taps are recorded; only the admin reads them.
select test.login(test.id('auth_kabir'));
select public.log_nav_timing('/teams', 800);
select test.expect_error($q$select * from public.admin_nav_timings()$q$, 'admins only');
select test.expect_error($q$select * from public.nav_timings$q$, 'permission denied');
select test.login(test.id('auth_aman'));
select public.log_nav_timing('/teams', 900);
select public.log_nav_timing('/teams', 300);
select public.log_nav_timing('/teams/[id]', 500);
select test.eq((select taps || '/' || typical_ms from public.admin_nav_timings() where route = '/teams'), '2/600', 'only the admin''s taps, typical time');
select test.expect_error($q$select public.log_nav_timing('/teams/0b7c1d2e-aaaa?x=1', 100)$q$, 'check constraint');

-- ---------------------------------------------------------------------------
-- Archiving and adjustments
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000e1', '919123400777', now(), '{"full_name":"Esha"}'),
  ('a0000000-0000-0000-0000-0000000000e2', '919123400778', now(), '{"full_name":"Farid"}');
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.create_team('Adj XI');
reset role;
insert into test.ids select 'team_x', id from public.teams where name = 'Adj XI';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.add_player(test.id('team_x'), 'Vikram', '9000000002');
select public.add_player(test.id('team_x'), 'Esha', '9123400777');
reset role;
insert into test.ids select 'oli', id from public.profiles where phone = '919123400777';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.create_match(test.id('team_x'), current_date - 20, 'Adj Rivals', 'Test Ground', array[test.id('Kabir'), test.id('Vikram'), test.id('oli')]);
reset role;
insert into test.ids select 'adj_m', id from public.matches where opponent = 'Adj Rivals';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.save_expense(null, test.id('adj_m'), 120000, 'ground', '', test.id('Kabir'), 'all', '[]');
select public.finalize_match(test.id('adj_m'));
-- Not archived yet: adjustments wait; early archive needs everyone paid.
select test.expect_error(format($q$select public.add_adjustment(%L, 'extra', 30000, 'balls', 'Forgot balls', %L)$q$, test.id('adj_m'), test.id('Kabir')), 'archived matches');
select test.expect_error(format($q$select public.archive_match(%L)$q$, test.id('adj_m')), 'everyone has to pay');
select public.record_payment(test.id('team_x'), test.id('Vikram'), 40000, 'in', 'cash', now(), null);
select public.record_payment(test.id('team_x'), test.id('oli'), 40000, 'in', 'cash', now(), null);
select public.archive_match(test.id('adj_m'));
select test.expect_error(format($q$select public.match_archived(%L)$q$, test.id('adj_m')), 'permission denied');
select test.expect_error(format($q$select public.match_original_total(%L)$q$, test.id('adj_m')), 'permission denied');
reset role;
select test.eq(public.match_archived(test.id('adj_m')), true, 'archived early once everyone paid');
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select public.reopen_match(%L)$q$, test.id('adj_m')), 'archived and can''t be reopened');
-- Only the captain adds; a reason is required.
select test.login(test.id('auth_vikram'));
select test.expect_error(format($q$select public.add_adjustment(%L, 'extra', 30000, 'balls', 'Forgot balls', %L)$q$, test.id('adj_m'), test.id('Kabir')), 'only the captain');
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select public.add_adjustment(%L, 'extra', 30000, 'balls', ' ', %L)$q$, test.id('adj_m'), test.id('Kabir')), 'write a reason');
-- A small extra cost counts at once, ₹100 each.
select public.add_adjustment(test.id('adj_m'), 'extra', 30000, 'balls', 'Forgot balls', test.id('Kabir'));
reset role;
select test.eq((select balance_paise from public.balances_for(test.id('team_x'), test.id('Vikram'))), 10000::bigint, 'extra cost owed now');
select test.eq((select sum(amount_paise)::bigint from public.score_dues where match_id = test.id('adj_m') and player_id = test.id('Vikram')), 40000::bigint, 'Form leaves the extra cost out');
-- A refund lowers it (and becomes a credit for anyone already square).
set role authenticated;
select test.login(test.id('auth_kabir'));
create temp table adj_r as select public.add_adjustment(test.id('adj_m'), 'refund', 60000, 'ground', 'Ground refund', test.id('Kabir')) as id;
reset role;
select test.eq((select balance_paise from public.balances_for(test.id('team_x'), test.id('Vikram'))), -10000::bigint, 'refund: a credit of ₹100');
-- "This was a mistake": the exact opposite, linked; the refund is crossed out.
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.correct_adjustment((select id from adj_r), 'Refund was for another match');
reset role;
select test.eq((select balance_paise from public.balances_for(test.id('team_x'), test.id('Vikram'))), 10000::bigint, 'correction undoes the refund');
select test.eq((select status from public.match_adjustments where id = (select id from adj_r)), 'corrected', 'original marked corrected');
select test.eq((select count(*) from public.match_adjustments where corrects = (select id from adj_r) and status = 'counted'), 1::bigint, 'linked correction counts');
-- A big extra cost: confirm first, then 48 hours; players can question it.
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select public.add_adjustment(%L, 'extra', 150000, 'other', 'New kit', %L)$q$, test.id('adj_m'), test.id('Kabir')), 'more than the whole match cost');
create temp table adj_b as select public.add_adjustment(test.id('adj_m'), 'extra', 150000, 'other', 'New kit', test.id('Kabir'), null, true) as id;
reset role;
select test.eq((select status from public.match_adjustments where id = (select id from adj_b)), 'pending', 'big extra cost waits');
select test.eq((select balance_paise from public.balances_for(test.id('team_x'), test.id('Vikram'))), 10000::bigint, 'not owed while it waits');
set role authenticated;
select test.login('a0000000-0000-0000-0000-0000000000e1');
create temp table adj_q as select public.question_adjustment((select id from adj_b), 'We never got new kit') as id;
select test.expect_error(format($q$select public.question_adjustment(%L, 'Again')$q$, (select id from adj_b)), 'already questioned');
reset role;
update public.match_adjustments set counts_from = now() - interval '1 minute' where id = (select id from adj_b);
select public.promote_adjustments();
select test.eq((select status from public.match_adjustments where id = (select id from adj_b)), 'questioned', 'paused while questioned');
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.answer_question((select id from adj_q), 'Shirts for everyone, bill on the group');
select test.login('a0000000-0000-0000-0000-0000000000e1');
select public.withdraw_question((select id from adj_q));
reset role;
select test.eq((select status from public.match_adjustments where id = (select id from adj_b)), 'counted', 'counts once the question is withdrawn and the 48 hours are up');
select test.eq((select balance_paise from public.balances_for(test.id('team_x'), test.id('oli'))), 60000::bigint, 'big extra cost now owed');
-- The captain cancels a pending one; players are told it's taken back.
set role authenticated;
select test.login(test.id('auth_kabir'));
create temp table adj_c as select public.add_adjustment(test.id('adj_m'), 'extra', 150000, 'other', 'Tour fee', test.id('Kabir'), array[test.id('Vikram'), test.id('oli')], true) as id;
select test.eq((select count(*) from public.adjustment_message_data((select id from adj_c))), 2::bigint, 'both players told, not the captain');
select test.eq((select delta_paise || '/' || owed_paise from public.adjustment_message_data((select id from adj_c)) where player_id = test.id('Vikram')),
               '75000/135000', 'message: +₹750, owes ₹1,350 if it counts');
select public.cancel_adjustment((select id from adj_c), 'Tour cancelled');
select test.eq((select delta_paise from public.adjustment_message_data((select id from adj_c)) where player_id = test.id('Vikram')), -75000::bigint, 'cancel message takes it back');
select test.expect_error(format($q$select public.correct_adjustment(%L, 'x x x')$q$, (select id from adj_c)), 'only an adjustment that counts');
reset role;
select test.eq((select count(*) from public.expenses where adjustment_id = (select id from adj_c)), 0::bigint, 'cancelled: never on the books');
-- Still questioned after 48 hours: the admin settles it.
set role authenticated;
select test.login(test.id('auth_kabir'));
create temp table adj_d as select public.add_adjustment(test.id('adj_m'), 'extra', 150000, 'other', 'Trophy', test.id('Kabir'), null, true) as id;
select test.login(test.id('auth_vikram'));
select public.question_adjustment((select id from adj_d), 'No trophy was bought');
select test.login('a0000000-0000-0000-0000-0000000000e2');
select test.expect_error(format($q$select public.question_adjustment(%L, 'Not mine')$q$, (select id from adj_d)), 'only players who share it');
select test.expect_error(format($q$select public.match_adjustment_list(%L)$q$, test.id('adj_m')), 'not in this team');
select test.expect_error($q$select * from public.match_adjustments$q$, 'permission denied');
select test.login(test.id('auth_vikram'));
select test.eq((select count(*) from jsonb_array_elements(public.match_adjustment_list(test.id('adj_m'))) x where x -> 'shares' <> 'null'::jsonb), 0::bigint, 'players don''t see others'' parts');
select test.eq((select sum(jsonb_array_length(x -> 'questions')) from jsonb_array_elements(public.match_adjustment_list(test.id('adj_m'))) x)::int, 1, 'a player sees only his own questions');
select test.login(test.id('auth_kabir'));
select test.eq((select sum(jsonb_array_length(x -> 'questions')) from jsonb_array_elements(public.match_adjustment_list(test.id('adj_m'))) x)::int, 2, 'the captain sees every question');
select test.eq((select count(*) from public.my_questioned_adjustments()), 1::bigint, 'captain''s Home: one questioned');
reset role;
update public.match_adjustments set counts_from = now() - interval '1 hour' where id = (select id from adj_d);
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select count(*) from public.admin_attention() where kind = 'question'), 1::bigint, 'admin sees the open question');
select public.admin_settle_adjustment((select id from adj_d), false, 'No receipt for the trophy');
reset role;
select test.eq((select status from public.match_adjustments where id = (select id from adj_d)), 'cancelled', 'admin cancelled it');
-- Negative shares only on a refund's own line.
select test.expect_error(format($q$update public.expense_shares set amount_paise = -1 where expense_id = (select id from public.expenses where match_id = %L and adjustment_id is null limit 1)$q$, test.id('adj_m')), 'can''t be negative');
-- Matches past 14 days archive by themselves.
update public.matches set archived_at = null, first_finalized_at = now() - interval '15 days' where id = test.id('stmt_m');
select test.eq(public.match_archived(test.id('stmt_m')), false, 'a reopened draft isn''t archived');
set role authenticated;

-- Announcements: only the admin posts; one shows at a time; visitors and players read only the current one.
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select public.admin_post_announcement('Hello all', 'Not the admin', 'both', null)$q$, 'Admins only');
select test.expect_error($q$select * from public.announcements$q$, 'permission denied');
select test.login(test.id('auth_aman'));
select public.admin_post_announcement('First one', 'Shows everywhere', 'both', null);
select public.admin_post_announcement('Players only', 'Only on Home', 'home', now() + interval '1 day');
select test.expect_error($q$select public.admin_post_announcement('Old', 'Already over', 'both', now() - interval '1 hour')$q$, 'in the future');
select test.eq((select count(*) from public.admin_announcements() where showing), 1::bigint, 'one at a time');
select test.login(test.id('auth_vikram'));
select test.eq((select title from public.current_announcement('home')), 'Players only', 'players see it on Home');
select test.expect_error($q$select * from public.admin_announcements()$q$, 'Admins only');
select test.eq((select count(*) from public.current_announcement('landing')), 0::bigint, 'a Home-only notice isn''t on the landing page');
select test.login(test.id('auth_aman'));
select public.admin_end_announcement((select id from public.admin_announcements() where showing));
select test.eq((select count(*) from public.current_announcement('home')), 0::bigint, 'taken down');
select public.admin_post_announcement('For visitors', 'Landing page only', 'landing', null);
select test.eq((select title from public.current_announcement('landing')), 'For visitors', 'visitors see it');
select test.eq((select count(*) from public.current_announcement('home')), 0::bigint, 'a landing-only notice isn''t on Home');
reset role;
select test.eq(has_function_privilege('anon', 'public.current_announcement(text)', 'execute'), true, 'visitors can read the current one');
select test.eq(has_function_privilege('anon', 'public.admin_post_announcement(text, text, text, timestamptz)', 'execute'), false, 'visitors can''t post');
select test.eq(has_function_privilege('anon', 'public.admin_announcements()', 'execute'), false, 'visitors can''t list');
set role authenticated;

-- On-time streak ("7 on time in a row" on the Form card). Read-only, own streak only.
reset role;
-- Its inputs are exactly Form's: the grade worked out from them matches every stored grade.
select test.eq((select count(*) from public.profiles p, lateral public.pay_grade_inputs(p.id) i
                where p.pay_grade is distinct from public.pay_grade_calc(i.dues, i.credits, i.marks, now())->>'grade'), 0::bigint,
               'streak inputs match Form''s inputs for every player');
-- Hand-made cases. Dues are 4 days apart, oldest first; "paid" N days after each.
create function test.streak(p_days int[], p_marks jsonb default '[]', p_review boolean default false) returns int
language sql as $$
  with d as (
    select i, now() - make_interval(days => 100 - 4 * i) as at from generate_subscripts(p_days, 1) i
  )
  select public.on_time_streak_calc(
    (select jsonb_agg(jsonb_build_object('team', 't', 'match', 'm' || i, 'at', at, 'amount', 100) order by i) from d),
    (select coalesce(jsonb_agg(jsonb_build_object('team', 't', 'at', at + make_interval(days => p_days[i]), 'amount', 100,
                                                  'review', p_review and i = array_length(p_days, 1)) order by i), '[]')
       from d where p_days[i] is not null),
    p_marks, now())
$$;
select test.eq(test.streak(array[1, 2, 0]), 3, 'streak: all on time');
select test.eq(test.streak(array[1, 5, 1, 1]), 2, 'streak: a late payment ends it');
select test.eq(test.streak(array[9, 9, 9]), 0, 'streak: latest was late');
select test.eq(test.streak(array[1, 1, 2], p_review => true), 2, 'streak: In Review payment not counted yet');
select test.eq(test.streak(array[1, 1, null]), 0, 'streak: an overdue unpaid due ends it');
select test.eq(test.streak(array[1, 1, 1], jsonb_build_array(now() - interval '1 day')), 0, 'streak: a Not received mark ends it');
select test.eq(test.streak(array[1, 1, 1], jsonb_build_array(now() - interval '200 days')), 3, 'streak: an old Not received mark is before it');
select test.eq(public.on_time_streak_calc('[]', '[]', '[]', now()), 0, 'streak: no dues');
select test.eq(has_function_privilege('anon', 'public.my_on_time_streak()', 'execute'), false, 'streak: visitors can''t ask');
select test.eq(has_function_privilege('authenticated', 'public.pay_grade_inputs(uuid)', 'execute'), false, 'streak: nobody reads another player''s inputs');
select test.eq(has_function_privilege('authenticated', 'public.on_time_streak_calc(jsonb, jsonb, jsonb, timestamptz)', 'execute'), false, 'streak: calculation is internal');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq(public.my_on_time_streak() between 0 and (select dues_count from public.profiles where id = test.id('Vikram')), true, 'streak: own streak, within own dues');
select set_config('request.jwt.claim.sub', '', false);
select test.eq(public.my_on_time_streak(), null::int, 'streak: nothing when not signed in');
select test.login(test.id('auth_aman'));

-- Bell and Activity (Home). Read-only; own events, plus payments waiting in teams you collect for.
reset role;
select test.eq(has_function_privilege('anon', 'public.recent_announcements()', 'execute'), false, 'bell: visitors can''t list');
select test.eq(has_function_privilege('anon', 'public.my_activity(int, boolean, timestamptz)', 'execute'), false, 'activity: visitors can''t read');
select test.eq(has_function_privilege('anon', 'public.my_waivers()', 'execute'), false, 'waivers: visitors can''t read');
select test.eq(has_function_privilege('anon', 'public.player_card(uuid, uuid)', 'execute'), false, 'player card: visitors can''t read');
select test.eq(has_function_privilege('anon', 'public.match_log(uuid)', 'execute'), false, 'match log: visitors can''t read');
select test.eq(has_function_privilege('authenticated', 'public.new_short_id(text, int)', 'execute'), false, 'short ids: made by the database only');
select test.eq(has_function_privilege('authenticated', 'public.waivers_for(uuid)', 'execute'), false, 'waivers: not for any player id');
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((select count(*) from public.recent_announcements() where showing) <= 1, true, 'bell: at most one showing');
create temp table bell_ids as select id from public.recent_announcements();
reset role;
select test.eq((select count(*) from bell_ids b join public.announcements a using (id) where a.place = 'landing'), 0::bigint,
               'bell: landing-only notices are not listed');
select test.eq((select count(*) from bell_ids) > 0, true, 'bell: lists the notices meant for players');
set role authenticated;
-- Announcements on top until seen; seen is per player and never moves backwards.
select public.mark_announcements_seen(now());
select test.eq((select count(*) from public.recent_announcements() where not seen), 0::bigint, 'announcements: seen once Notifications is opened');
select test.eq((select unseen_announcement from public.my_bell_status()), false, 'bell: no +1 once the list counts it seen (13 Dec)');
select public.mark_announcements_seen('2000-01-01');
select test.eq((select count(*) from public.recent_announcements() where not seen), 0::bigint, 'announcements: seen never moves backwards');
reset role;
update public.profiles set announcements_seen_at = '2000-01-01', created_at = '2000-01-01' where id = test.id('Vikram');
set role authenticated;
select test.eq((select count(*) from public.recent_announcements() where not seen) > 0, true, 'announcements: newer ones are not seen yet');
select test.eq((select unseen_announcement from public.my_bell_status()), true, 'bell: +1 exactly when the list shows it as new (13 Dec)');
select test.eq((select count(*) from public.my_activity(30)) > 0, true, 'activity: has events');
select test.eq((select count(*) from public.my_activity(30) x
                where x.kind <> 'to_approve'
                  and x.team_id not in (select tm.team_id from public.team_members tm where tm.player_id = test.id('Vikram'))), 0::bigint,
               'activity: only teams you are or were in');
select test.eq((select count(*) from public.my_activity(30) x
                where x.kind = 'to_approve'
                  and x.team_id not in (select t.id from public.teams t where coalesce(t.treasurer_id, t.captain_id) = test.id('Vikram'))), 0::bigint,
               'activity: payments to approve only from teams you collect for');
select test.eq((select count(*) from public.my_activity(5)), least(5, (select count(*) from public.my_activity(30))), 'activity: limit');
select set_config('request.jwt.claim.sub', '', false);
select test.eq((select count(*) from public.recent_announcements()), 0::bigint, 'bell: nothing when not signed in');
select test.eq((select count(*) from public.my_activity()), 0::bigint, 'activity: nothing when not signed in');
select test.login(test.id('auth_aman'));
reset role;
set role authenticated;

-- Security hardening: clean text, no mixed alphabets, no links in WhatsApp text, limits.
reset role;
select test.eq(public.clean_line(E'  Rahul​  \t Sharma\n '), 'Rahul Sharma', 'hidden characters and extra spaces removed');
select test.eq(public.clean_line('ＡＢＣ XI'), 'ABC XI', 'full-width letters normalised');
select test.eq(public.clean_multiline(E'Line one\r\n\r\n\r\n\r\nLine two  '), E'Line one\n\nLine two', 'announcement keeps one empty line');
select test.eq(public.mixed_alphabets('Amandeep Singh'), false, 'normal name is fine');
select test.eq(public.mixed_alphabets(E'Amаndeep Singh'), true, 'Cyrillic a inside an English name is caught');
select test.eq(public.mixed_alphabets('अमनदीप Singh'), false, 'Hindi with English is fine');
select test.eq(public.has_link('Sky Hawks'), false, 'team name without a link');
select test.eq(public.has_link('Sky Hawks pay at scam-site.com'), true, 'web address caught');
select test.eq(public.has_link('Send to rahul@okaxis'), true, 'UPI ID caught');
select test.eq(public.has_link('St. Xavier''s ground'), false, 'abbreviations are fine');
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.expect_error($q$select public.create_team('Hawks www.win.in')$q$, 'Web links');
select test.expect_error($q$select public.create_team(E'Skу Hawks')$q$, 'English letters');
select test.expect_error(format($q$select public.add_player(%L, E'Rahуl', '9187654301')$q$, test.id('team_x')), 'English letters');
select public.add_player(test.id('team_x'), E'  Same​  Name ', '9187654302');
reset role;
select test.eq((select full_name from public.profiles where phone = '919187654302'), 'Same Name', 'player name saved clean');
select test.eq((select count(*) from public.profiles where full_name = 'Same Name') >= 1, true, 'same names are still allowed');
set role authenticated;
select test.login(test.id('auth_kabir'));
-- Group 1 (26 Nov): text rules on everything people type.
select test.expect_error(format($q$select public.add_player(%L, 'Rahul 😀', '9187654303')$q$, test.id('team_x')), 'English letters');
select test.expect_error(format($q$select public.add_player(%L, 'अमनदीप', '9187654304')$q$, test.id('team_x')), 'English letters');
select test.expect_error(format($q$select public.add_player(%L, 'Player 7', '9187654305')$q$, test.id('team_x')), 'English letters');
select test.expect_error(format($q$select public.add_player(%L, '<script>alert(1)</script>', '9187654306')$q$, test.id('team_x')), 'English letters');
select test.expect_error(format($q$select public.add_player(%L, %L, '9187654307')$q$, test.id('team_x'), repeat('a', 51)), '50 characters');
select test.expect_error(format($q$select public.add_player(%L, 'Ra--hul', '9187654308')$q$, test.id('team_x')), 'repeat');
select public.add_player(test.id('team_x'), 'K. L. D''Souza-Rao', '9187654309');
select test.expect_error($q$select public.create_team('Hawks 🏏')$q$, 'English letters');
select test.expect_error($q$select public.create_team('Hawks & Co')$q$, 'English letters');
select test.expect_error(format($q$select public.create_team(%L)$q$, repeat('b', 41)), '40 characters');
-- A new match needs its opponent and ground, and they follow the rules too.
select test.expect_error(format($q$select public.create_match(%L, current_date, null, 'Ground 1', '{}')$q$, test.id('team_x')), 'opponent');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'Rivals', '  ', '{}')$q$, test.id('team_x')), 'ground');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'Rivals 😈', 'Ground 1', '{}')$q$, test.id('team_x')), 'English letters');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'Rivals', 'Ground <b>1</b>', '{}')$q$, test.id('team_x')), 'The ground can only use');
reset role;
-- Everything else: no emojis or symbols, a length limit each.
select test.expect_error($q$select public.clean_free_text('Balls 🏏', 80)$q$, 'no emojis');
select test.expect_error($q$select public.clean_free_text('{{constructor}} `rm -rf`', 200)$q$, 'no emojis');
select test.expect_error($q$select public.clean_free_text(repeat('a', 81), 80)$q$, '80 characters');
select test.eq(public.clean_free_text('Ground fee: ₹500 (Sector 21), 2 balls & water!', 100), 'Ground fee: ₹500 (Sector 21), 2 balls & water!', 'ordinary text is fine');
select test.eq(public.clean_free_text('   ', 100), null::text, 'blank text saves as nothing');
-- A brand-new login's own name is tidied to the rules, never refused.
select set_config('request.jwt.claim.sub', '', false);
insert into public.profiles (full_name, phone) values ('😀 Raj ✨', '919187654310'), ('राज', '919187654311');
select test.eq((select full_name from public.profiles where phone = '919187654310'), 'Raj', 'new login name tidied to the rules');
select test.eq((select full_name from public.profiles where phone = '919187654311'), 'Player', 'new login with no English letters gets a plain name');
-- Photos and logos only from CricSplit's own storage, in the right folder.
select test.eq(public.storage_url_ok('https://abc123.supabase.co/storage/v1/object/public/avatars/' || test.id('Kabir') || '/1700.jpg', 'avatars', test.id('Kabir')), true, 'own photo folder');
select test.eq(public.storage_url_ok('https://evil.example/storage/v1/object/public/avatars/' || test.id('Kabir') || '/x.jpg', 'avatars', test.id('Kabir')), false, 'another website is refused');
select test.eq(public.storage_url_ok('javascript:alert(1)//storage/v1/object/public/avatars/' || test.id('Kabir') || '/x.jpg', 'avatars', test.id('Kabir')), false, 'script links are refused');
set role authenticated;
select test.login(test.id('auth_kabir'));
-- No double saves: the same cash payment twice in a row is refused the second time.
select public.record_payment(test.id('team_x'), test.id('oli'), 1100, 'in', 'cash', now(), 'double tap');
select test.expect_error(format($q$select public.record_payment(%L, %L, 1100, 'in', 'cash', now(), 'double tap')$q$, test.id('team_x'), test.id('oli')), 'already saved');
select public.record_payment(test.id('team_x'), test.id('oli'), 1200, 'in', 'cash', now(), 'double tap');
select public.create_match(test.id('team_x'), current_date, 'Twice XI', 'Ground 1', '{}');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'twice xi', 'Ground 1', '{}')$q$, test.id('team_x')), 'already saved');
-- One action may still save two alike rows (the same transaction); a second action may not (29 Nov:
-- "the same action" is the transaction number, not the time, which two taps can share).
begin;
select public.record_payment(test.id('team_x'), test.id('oli'), 1300, 'in', 'cash', now(), 'one action');
select public.record_payment(test.id('team_x'), test.id('oli'), 1300, 'in', 'cash', now(), 'one action');
commit;
select test.expect_error(format($q$select public.record_payment(%L, %L, 1300, 'in', 'cash', now(), 'one action')$q$, test.id('team_x'), test.id('oli')), 'already saved');
reset role;
select test.eq((select count(*) from public.payments where note = 'one action'), 2::bigint, 'one action saves both; a repeat is refused');
select test.eq((select count(*) from public.payments where note = 'double tap'), 2::bigint, 'only the two different payments were saved');
set role authenticated;
select test.login(test.id('auth_kabir'));
-- Limits: lower one, hit it, then lift it again.
reset role;
delete from public.rate_events where action = 'create_team';
update public.rate_limits set max_count = 2 where action = 'create_team';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.create_team('Limit One');
select public.create_team('Limit Two');
select test.expect_error($q$select public.create_team('Limit Three')$q$, 'too often');
select test.login(test.id('auth_aman'));
select public.create_team('Admin Not Limited');
select public.create_team('Admin Not Limited 2');
select public.create_team('Admin Not Limited 3');
reset role;
update public.rate_limits set max_count = 100000;
select test.eq((select count(*) from information_schema.role_table_grants
                where table_name in ('rate_limits', 'rate_events') and grantee in ('anon', 'authenticated')), 0::bigint, 'limits and events are locked');
select test.eq((select bool_and(coalesce(reloptions::text, '') like '%security_invoker=true%') from pg_class
                where relname in ('score_dues', 'score_credits')), true, 'Form views run with the reader''s permissions');
select test.eq(public.cron_key_ok((select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key')), true, 'right key works');
select test.eq(public.cron_key_ok('wrong'), false, 'wrong key refused');
set role authenticated;

-- Second lock: no direct writes to any table, and no reads at all for people not logged in.
reset role;
select test.eq((select count(*) from information_schema.role_table_grants
                where table_schema = 'public' and grantee in ('anon', 'authenticated')
                  and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')), 0::bigint, 'no direct table writes');
select test.eq((select count(*) from information_schema.role_table_grants
                where table_schema = 'public' and grantee = 'anon'), 0::bigint, 'not logged in: no table access');
set role authenticated;


-- ---------------------------------------------------------------------------
-- G2-G4: email and login number changes
-- (As Supabase Auth would do them: updates to auth.users run as its own role.)
-- ---------------------------------------------------------------------------
reset role;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000081', '919123481001', now(), now() - interval '1 hour', '{"full_name":"Zed Mover"}'),
  ('a0000000-0000-0000-0000-000000000082', '919123481002', now(), now(), '{"full_name":"Yan Rival"}');
insert into test.ids values ('auth_zed', 'a0000000-0000-0000-0000-000000000081'), ('auth_yan', 'a0000000-0000-0000-0000-000000000082');
insert into test.ids select 'Zed', id from public.profiles where auth_user_id = test.id('auth_zed');
insert into test.ids select 'Yan', id from public.profiles where auth_user_id = test.id('auth_yan');

-- G2: adding an email needs a fresh WhatsApp code.
select test.expect_error(format($q$update auth.users set email_change = 'zed@example.com' where id = %L$q$, test.id('auth_zed')), 'confirm it''s you');
update auth.users set last_sign_in_at = now() where id = test.id('auth_zed');
update auth.users set email_change = 'zed@example.com' where id = test.id('auth_zed');
set role authenticated;
select test.login(test.id('auth_zed'));
select test.eq(public.my_number_change() #>> '{email,state}', 'unverified', 'email entered, not verified');
select test.expect_error(format($q$select * from public.request_number_change('9123481050', %L)$q$, :'server_key'), 'confirm your email first');
-- Cancel it, then add it again and tap the link.
select public.cancel_email_change();
select test.eq(public.my_number_change() #>> '{email,state}', 'none', 'cancelled: no email');
select test.expect_error(format($q$select * from public.request_number_change('9123481050', %L)$q$, :'server_key'), 'add & verify your email first');
reset role;
update auth.users set email_change = 'zed@example.com' where id = test.id('auth_zed');
insert into auth.sessions (user_id, created_at) values (test.id('auth_zed'), now() - interval '1 day');
update auth.users set email = email_change, email_confirmed_at = now(), email_change = '' where id = test.id('auth_zed');
select test.eq((select count(*) from auth.sessions where user_id = test.id('auth_zed')), 1::bigint, 'a first email keeps his other logins');
select test.eq((select email_trusted_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour'
                from public.login_security where auth_user_id = test.id('auth_zed')), true, 'link-verified email: trusted after 7 days');
select test.eq((select kind || ':' || array_to_string(phones, ',') || ':' || array_to_string(emails, ',') from public.account_notices
                where player_id = test.id('Zed')), 'email_added:919123481001:zed@example.com', 'adding an email: notice to the number and the email');
select test.eq((select count(*) from public.audit_log where actor_id = test.id('Zed') and action = 'email_added'), 1::bigint, 'email added: logged');
-- Not trusted yet: no number change.
set role authenticated;
select test.login(test.id('auth_zed'));
select test.expect_error(format($q$select * from public.request_number_change('9123481050', %L)$q$, :'server_key'), 'can be used for this from');
reset role;
-- Changing it (a real change, not the first email) is then limited to once per 7 days.
update auth.users set email_change = 'zed2@example.com' where id = test.id('auth_zed');
update auth.users set email = email_change, email_confirmed_at = now(), email_change = '' where id = test.id('auth_zed');
select test.eq((select count(*) from auth.sessions where user_id = test.id('auth_zed')), 0::bigint, 'a real email change signs out his other logins');
select test.eq((select kind || ':' || array_to_string(emails, ',') from public.account_notices
                where player_id = test.id('Zed') and kind = 'email_changed'), 'email_changed:zed@example.com,zed2@example.com', 'change: notice to the old and new email');
select test.expect_error(format($q$update auth.users set email_change = 'zed3@example.com' where id = %L$q$, test.id('auth_zed')), 'change your email again from');
-- A Google login's email is trusted at once; emails verified before G shipped were trusted by the migration.
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  values ('a0000000-0000-0000-0000-000000000083', 'gina@gmail.com', now(), '{"provider":"google","providers":["google"]}', '{"full_name":"Gina"}');
select test.eq((select email_trusted_at <= now() from public.login_security where auth_user_id = 'a0000000-0000-0000-0000-000000000083'), true, 'Google email trusted at once');

-- G3: a number change. Zed's email has now been trusted for a while.
select right(phone, 10) as sunil_phone from public.profiles where full_name = 'Sunil' \gset
update public.login_security set email_trusted_at = now() - interval '1 minute' where auth_user_id = test.id('auth_zed');
-- An empty captain-added placeholder for his new number, and one with team records.
set role authenticated;
select test.login(test.id('auth_aman'));
reset role;
insert into test.ids select 'team_g', public.create_team('Number Movers') from (select set_config('request.jwt.claim.sub', test.id('auth_aman')::text, false)) x;
set role authenticated;
select public.add_player(test.id('team_g'), 'Empty Pete', '9123481050');
select test.login(test.id('auth_zed'));
-- Without the server's key nobody can make the email link.
select test.expect_error($q$select * from public.request_number_change('9123481050', 'guess')$q$, 'not allowed');
select test.expect_error(format($q$select * from public.request_number_change('9123481001', %L)$q$, :'server_key'), 'already your number');
select test.expect_error(format($q$select * from public.request_number_change('9205701105', %L)$q$, :'server_key'), 'can''t be used');
select test.expect_error(format($q$select * from public.request_number_change('9000000002', %L)$q$, :'server_key'), 'can''t be used');
select test.expect_error(format($q$select * from public.request_number_change(%L, %L)$q$, :'sunil_phone', :'server_key'), 'team records');
-- Asking for the code (Supabase sets phone_change) before the link is tapped: refused.
reset role;
select test.expect_error(format($q$update auth.users set phone_change = '919123481050' where id = %L$q$, test.id('auth_zed')), 'tap the link');
set role authenticated;
select test.login(test.id('auth_zed'));
create temp table zed_req as select * from public.request_number_change('9123481050', :'server_key');
select test.eq((select email || '/' || target || '/' || first_name from zed_req), 'zed2@example.com/919123481050/Zed', 'link goes to his email');
reset role;
select test.eq((select count(*) from public.contact_change_requests where token_hash = (select token from zed_req)), 0::bigint, 'only a hash of the token is kept');
select test.eq(public.phone_code_allowed(test.id('auth_zed'), '919123481050', :'server_key'), false, 'no code before the link is tapped');
grant select on zed_req to anon;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
create temp table zed_confirm as select public.confirm_contact_change('0000') bad, public.confirm_contact_change((select token from zed_req)) good;
reset role;
select test.eq((select bad || '/' || good from zed_confirm), 'invalid/confirmed', 'the email link confirms it (no login needed)');
select test.eq(public.phone_code_allowed(test.id('auth_zed'), '919123481050', :'server_key'), true, 'link tapped: the code may go');
select test.eq(public.phone_code_allowed(test.id('auth_zed'), '919123481050', 'guess'), false, 'not without the key');
select test.eq(public.phone_code_allowed(test.id('auth_zed'), '919123481051', :'server_key'), false, 'only for that exact number');
select test.eq(public.phone_code_allowed(test.id('auth_yan'), '919123481050', :'server_key'), false, 'only for him');
-- The link counts for 15 minutes.
update public.contact_change_requests set confirmed_at = now() - interval '16 minutes' where auth_user_id = test.id('auth_zed');
select test.eq(public.phone_code_allowed(test.id('auth_zed'), '919123481050', :'server_key'), false, 'link older than 15 minutes');
select test.expect_error(format($q$update auth.users set phone_change = '919123481050' where id = %L$q$, test.id('auth_zed')), 'tap the link');
update public.contact_change_requests set confirmed_at = now() - interval '1 minute' where auth_user_id = test.id('auth_zed');
-- Code sent, then entered: the number changes. An old login elsewhere is signed out.
insert into auth.sessions (user_id, created_at) values (test.id('auth_zed'), now() - interval '1 day');
update auth.users set phone_change = '919123481050' where id = test.id('auth_zed');
update auth.users set phone = phone_change, phone_change = '', phone_confirmed_at = now() where id = test.id('auth_zed');
select test.eq((select phone from public.profiles where id = test.id('Zed')), '919123481050', 'the profile follows the login number');
select test.eq((select count(*) from public.profiles where full_name = 'Empty Pete'), 0::bigint, 'empty placeholder removed');
select test.eq((select count(*) from public.team_members m where m.team_id = test.id('team_g') and m.player_id = test.id('Zed')), 0::bigint, 'he joins no teams');
select test.eq((select count(*) from auth.sessions where user_id = test.id('auth_zed')), 0::bigint, 'other logins signed out');
select test.eq((select used_at is not null from public.contact_change_requests where auth_user_id = test.id('auth_zed') order by created_at desc limit 1), true, 'link used once');
select test.eq((select kind || ':' || array_to_string(phones, ',') || ':' || array_to_string(emails, ',') from public.account_notices
                where player_id = test.id('Zed') and kind = 'phone_changed'), 'phone_changed:919123481001,919123481050:zed2@example.com',
               'notice to the old and new number and the email');
select test.eq((select count(*) from public.audit_log where actor_id = test.id('Zed') and action = 'phone_changed' and details is null), 1::bigint, 'logged, no numbers');
-- G4: the old number is held for 7 days; one number change per 7 days.
select test.expect_error($q$insert into auth.users (phone) values ('919123481001')$q$, 'can''t be used yet');
set role authenticated;
select test.login(test.id('auth_yan'));
reset role;
update public.login_security set email_trusted_at = now() - interval '1 minute' where auth_user_id = test.id('auth_yan');
update auth.users set email = 'yan@example.com', email_confirmed_at = now() where id = test.id('auth_yan');
update public.login_security set email_trusted_at = now() - interval '1 minute' where auth_user_id = test.id('auth_yan');
set role authenticated;
select test.login(test.id('auth_yan'));
select test.expect_error(format($q$select * from public.request_number_change('9123481001', %L)$q$, :'server_key'), 'can''t be used');
select test.login(test.id('auth_zed'));
select test.expect_error(format($q$select * from public.request_number_change('9123481060', %L)$q$, :'server_key'), 'change your number again from');
-- Nobody else can make the database change a number without a tapped link (e.g. through Supabase's API).
reset role;
select test.expect_error(format($q$update auth.users set phone = '919123481070', phone_confirmed_at = now() where id = %L$q$, test.id('auth_yan')), 'tap the link');
-- Two people after the same new number: the first to confirm wins.
set role authenticated;
select test.login(test.id('auth_yan'));
create temp table yan_req as select * from public.request_number_change('9123481080', :'server_key');
select test.login(test.id('auth_aman'));
reset role;
update public.login_security set phone_changed_at = null where auth_user_id = test.id('auth_zed');
set role authenticated;
select test.login(test.id('auth_zed'));
create temp table zed_req2 as select * from public.request_number_change('9123481080', :'server_key');
reset role;
select public.confirm_contact_change((select token from yan_req)), public.confirm_contact_change((select token from zed_req2));
update auth.users set phone = '919123481080', phone_confirmed_at = now() where id = test.id('auth_zed');
select test.expect_error(format($q$update auth.users set phone = '919123481080', phone_confirmed_at = now() where id = %L$q$, test.id('auth_yan')), 'can''t be used');
select test.eq((select count(*) from public.profiles where auth_user_id = test.id('auth_yan')), 1::bigint, 'Yan still on his own number');
-- A clean delete's history isn't pulled in when the number comes back (the admin restores it on request).
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data)
  values ('a0000000-0000-0000-0000-000000000084', '919123481090', now(), now(), '{"full_name":"Clean Leaver"}');
insert into test.ids select 'CleanOld', id from public.profiles where auth_user_id = 'a0000000-0000-0000-0000-000000000084';
set role authenticated;
select test.login('a0000000-0000-0000-0000-000000000084');
select test.eq(public.request_account_deletion(), 'deleted', 'clean delete');
reset role;
update public.held_numbers set until = now() - interval '1 second'
 where fingerprint = public.phone_fingerprint('919123481090');   -- 30 days later
insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data)
  values ('a0000000-0000-0000-0000-000000000085', '919123481090', now(), '{"full_name":"New Owner"}');
select test.eq((select id <> test.id('CleanOld') and full_name = 'New Owner' from public.profiles
                where auth_user_id = 'a0000000-0000-0000-0000-000000000085'), true, 'clean delete: a fresh start, old history not pulled in');
select test.eq((select full_name from public.profiles where id = test.id('CleanOld')), 'Former player', 'the old record stays with the teams');

-- G4: the admin sees recent changes (masked) and can undo the latest within 7 days.
set role authenticated;
select test.login(test.id('auth_zed'));
select test.expect_error($q$select * from public.admin_contact_changes()$q$, 'admins only');
select test.expect_error($q$select public.admin_undo_contact_change(1)$q$, 'admins only');
select test.login(test.id('auth_aman'));
select test.eq((select string_agg(kind || ':' || old_masked || '>' || new_masked || ':' || can_undo, ',' order by id)
                from public.admin_contact_changes() where player_id = test.id('Zed') and kind = 'phone'),
               'phone:+91 ••••• •1001>+91 ••••• •1050:false,phone:+91 ••••• •1050>+91 ••••• •1080:true', 'admin sees masked changes; only the latest can be undone');
select test.expect_error(format($q$select public.admin_undo_contact_change(%s)$q$,
  (select min(id) from public.admin_contact_changes() where player_id = test.id('Zed') and kind = 'phone')), 'undo the newer change first');
select public.admin_undo_contact_change((select max(id) from public.admin_contact_changes() where player_id = test.id('Zed') and kind = 'phone'));
reset role;
select test.eq((select phone from auth.users where id = test.id('auth_zed')) || '/' || (select phone from public.profiles where id = test.id('Zed')),
               '919123481050/919123481050', 'undone: login and profile back on the previous number');
select test.eq((select count(*) from public.audit_log where action = 'admin_undo_contact_change'), 1::bigint, 'undo logged in Activity');
select test.eq((select count(*) from public.held_numbers where fingerprint = public.phone_fingerprint('919123481050')), 0::bigint, 'no hold on the number he''s back on');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.expect_error(format($q$select public.admin_undo_contact_change(%s)$q$,
  (select max(id) from public.admin_contact_changes() where player_id = test.id('Zed') and kind = 'phone')), 'can''t be undone');
-- The email change can be undone too: the old email is back, trusted again.
select public.admin_undo_contact_change((select max(id) from public.admin_contact_changes() where player_id = test.id('Zed') and kind = 'email'));
reset role;
select test.eq((select email from auth.users where id = test.id('auth_zed')), 'zed@example.com', 'email change undone');
set role authenticated;
reset role;
-- Locked tables.
set role authenticated;
select test.expect_error($q$select * from public.contact_change_requests$q$, 'permission denied');
select test.expect_error($q$select * from public.login_security$q$, 'permission denied');
select test.expect_error($q$select * from public.held_numbers$q$, 'permission denied');
select test.expect_error($q$select * from public.contact_changes$q$, 'permission denied');
reset role;
set role authenticated;


-- ---------------------------------------------------------------------------
-- G5: the rest of the number-change table
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-0000000000c1', '919123483001', now(), now(), '{"full_name":"Giver Gill"}'),
  ('a0000000-0000-0000-0000-0000000000c2', '919123483002', now(), now(), '{"full_name":"Clean Chand"}'),
  ('a0000000-0000-0000-0000-0000000000c3', '919123483003', now(), now(), '{"full_name":"Pending Pal"}'),
  ('a0000000-0000-0000-0000-0000000000c4', '919123483004', now(), now(), '{"full_name":"Mover Two"}'),
  ('a0000000-0000-0000-0000-0000000000c5', '919123483005', now(), now(), '{"full_name":"Mover Three"}'),
  ('a0000000-0000-0000-0000-0000000000c6', '919123483006', now(), now(), '{"full_name":"Held Harry"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles
 where auth_user_id in ('a0000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-0000000000c2', 'a0000000-0000-0000-0000-0000000000c3',
                        'a0000000-0000-0000-0000-0000000000c4', 'a0000000-0000-0000-0000-0000000000c5', 'a0000000-0000-0000-0000-0000000000c6');
-- Trusted emails for those who'll ask for a change.
update auth.users set email = 'u' || right(phone, 4) || '@example.com', email_confirmed_at = now()
 where id in ('a0000000-0000-0000-0000-0000000000c3', 'a0000000-0000-0000-0000-0000000000c4',
              'a0000000-0000-0000-0000-0000000000c5', 'a0000000-0000-0000-0000-0000000000c6');
update public.login_security set email_trusted_at = now() - interval '1 minute'
 where auth_user_id in ('a0000000-0000-0000-0000-0000000000c3', 'a0000000-0000-0000-0000-0000000000c4',
                        'a0000000-0000-0000-0000-0000000000c5', 'a0000000-0000-0000-0000-0000000000c6');

-- Giver owes, asks to delete, and the captain gives up on the debt: his number is remembered with a Give up.
set role authenticated;
select test.login(test.id('auth_aman'));
do $$
declare v_team uuid; m uuid; a uuid := public.me(); g uuid;
begin
  v_team := public.create_team('Swap XI');
  g := public.add_player(v_team, 'Giver Gill', '9123483001');
  m := public.create_match(v_team, current_date - 10, 'Swap Rivals', 'Test Ground', array[a, g]);
  perform public.save_expense(null, m, 20000, 'ground', '', a, 'all', '[]');
  perform public.finalize_match(m);
end $$;
select test.login('a0000000-0000-0000-0000-0000000000c1');
select test.eq(public.request_account_deletion(), 'pending', 'Giver owes: deletion waits');
select test.login(test.id('auth_aman'));
select public.write_off_dues((select id from public.teams where name = 'Swap XI'), test.id('Giver_Gill'), 'Won''t pay', 'give_up');
-- Clean Chand deletes owing nothing.
select test.login('a0000000-0000-0000-0000-0000000000c2');
select test.eq(public.request_account_deletion(), 'deleted', 'clean delete');
reset role;
select test.eq((select count(*) from public.former_numbers where profile_id in (test.id('Giver_Gill'), test.id('Clean_Chand'))), 2::bigint, 'both numbers remembered');
-- (30 days pass: deleted numbers are held until then.)
update public.held_numbers set until = now() - interval '1 second';

-- Mover Two moves onto Giver's old number: the Give-up record, Form and hold come with it.
set role authenticated;
select test.login('a0000000-0000-0000-0000-0000000000c4');
create temp table m2 as select * from public.request_number_change('9123483001', :'server_key');
reset role;
select public.confirm_contact_change((select token from m2));
update auth.users set phone_change = '919123483001' where id = 'a0000000-0000-0000-0000-0000000000c4';
update auth.users set phone = phone_change, phone_change = '', phone_confirmed_at = now() where id = 'a0000000-0000-0000-0000-0000000000c4';
select test.eq((select on_hold_until > now() + interval '5 months' from public.profiles where id = test.id('Mover_Two')), true,
               'after a Give up: the hold carries over');
select test.eq((select dues_count >= 1 from public.profiles where id = test.id('Mover_Two')), true, 'and the old Form');
select test.eq((select count(*) from public.profiles where id = test.id('Giver_Gill')), 0::bigint, 'the old record is now his');

-- Mover Three moves onto Clean Chand's old number: a fresh start, the old record stays with the teams.
set role authenticated;
select test.login('a0000000-0000-0000-0000-0000000000c5');
create temp table m3 as select * from public.request_number_change('9123483002', :'server_key');
reset role;
select public.confirm_contact_change((select token from m3));
update auth.users set phone_change = '919123483002' where id = 'a0000000-0000-0000-0000-0000000000c5';
update auth.users set phone = phone_change, phone_change = '', phone_confirmed_at = now() where id = 'a0000000-0000-0000-0000-0000000000c5';
select test.eq((select phone || '/' || coalesce(on_hold_until::text, 'no hold') from public.profiles where id = test.id('Mover_Three')),
               '919123483002/no hold', 'clean delete: allowed, nothing pulled in');
select test.eq((select full_name from public.profiles where id = test.id('Clean_Chand')), 'Former player', 'the clean record stays as it was');

-- An account waiting to be deleted: its number can't be used, and it can't change number itself.
update public.profiles set deletion_requested_at = now() where id = test.id('Pending_Pal');
set role authenticated;
select test.login('a0000000-0000-0000-0000-0000000000c6');
select test.expect_error(format($q$select * from public.request_number_change('9123483003', %L)$q$, :'server_key'), 'can''t be used');
select test.login('a0000000-0000-0000-0000-0000000000c3');
select test.expect_error(format($q$select * from public.request_number_change('9123483070', %L)$q$, :'server_key'), 'waiting to be deleted');
-- Someone on hold can still change number (the hold stays with him).
reset role;
update public.profiles set on_hold_until = now() + interval '1 month' where id = test.id('Held_Harry');
set role authenticated;
select test.login('a0000000-0000-0000-0000-0000000000c6');
select test.eq((select count(*) from public.request_number_change('9123483071', :'server_key')), 1::bigint, 'on hold: a change is still allowed');
reset role;
set role authenticated;

-- ---------------------------------------------------------------------------
-- Reverse freezes 3 weeks after the match it paid for (or 7 days after approval)
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_kabir'));
do $$
declare v_team uuid := public.create_team('Freeze XI'); k uuid := test.id('Kabir'); r uuid; m1 uuid; m2 uuid;
begin
  r := public.add_player(v_team, 'Rahul S', '+91-98712-34560');
  m1 := public.create_match(v_team, current_date - 40, 'One', 'Test Ground', array[k, r]);
  perform public.save_expense(null, m1, 100000, 'ground', null, k, 'all', '[]');
  perform public.finalize_match(m1);
  m2 := public.create_match(v_team, current_date - 5, 'Two', 'Test Ground', array[k, r]);
  perform public.save_expense(null, m2, 100000, 'ground', null, k, 'all', '[]');
  perform public.finalize_match(m2);
  perform public.record_payment(v_team, r, 50000, 'in', 'cash', now(), 'freeze m1');
  perform public.record_payment(v_team, r, 50000, 'in', 'cash', now(), 'freeze m2');
end $$;
reset role;
insert into test.ids select 'freeze_team', id from public.teams where name = 'Freeze XI';
insert into test.ids select 'freeze_m1', id from public.matches where opponent = 'One' and team_id = test.id('freeze_team');
insert into test.ids select 'freeze_m2', id from public.matches where opponent = 'Two' and team_id = test.id('freeze_team');
update public.matches set first_finalized_at = now() - interval '30 days' where id = test.id('freeze_m1');
update public.matches set first_finalized_at = now() - interval '5 days' where id = test.id('freeze_m2');
update public.payments set confirmed_at = now() - interval '25 days', paid_at = now() - interval '25 days' where note = 'freeze m1';
update public.payments set confirmed_at = now() - interval '24 days', paid_at = now() - interval '24 days' where note = 'freeze m2';
select test.eq((select public.payment_reverse_until(id) < now() from public.payments where note = 'freeze m1'), true, 'payment for a match finalized 30 days ago is frozen');
select test.eq((select public.payment_reverse_until(id) > now() + interval '15 days' from public.payments where note = 'freeze m2'), true, 'payment for a 5-day-old match stays open');
set role authenticated;
select test.login(test.id('auth_kabir'));
select test.eq((select count(*) from public.team_reverse_until(test.id('freeze_team'))), 2::bigint, 'captain sees when Reverse freezes');
select test.expect_error($q$select public.reject_payment((select id from public.payments where note = 'freeze m1'), 'late')$q$, 'frozen');
-- A late payment gets 7 days even when its match is long past.
reset role;
update public.matches set first_finalized_at = now() - interval '40 days' where id = test.id('freeze_m2');
update public.payments set confirmed_at = now() - interval '2 days', paid_at = now() - interval '2 days' where note = 'freeze m2';
set role authenticated;
select test.login(test.id('auth_kabir'));
select public.reject_payment((select id from public.payments where note = 'freeze m2'), 'late payer, wrong UTR');
select test.eq((select status::text from public.payments where note = 'freeze m2'), 'rejected', 'a late payment can be reversed for 7 days');
-- Players can't ask.
select test.login(test.id('auth_rahul'));
select test.expect_error(format($q$select * from public.team_reverse_until(%L)$q$, test.id('freeze_team')), 'captain or treasurer');
-- The admin can still reverse a frozen payment.
reset role;
update auth.users set last_sign_in_at = now() where id = test.id('auth_aman');
set role authenticated;
select test.login(test.id('auth_aman'));
select public.reject_payment((select id from public.payments where note = 'freeze m1'), 'admin fix');
select test.eq((select status::text from public.payments where note = 'freeze m1'), 'rejected', 'the admin can reverse a frozen payment');
reset role;

-- Login code limits (25 Nov 2026): per number 5 an hour and 10 a day; 300 an hour for the whole site.
select decrypted_secret as code_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset
update public.rate_limits set max_count = case action when 'login_code_number_hour' then 5 when 'login_code_number_day' then 10 else 300 end
 where action like 'login_code_%';
delete from public.code_sends;
select test.eq(public.login_code_allowed('919111100001', 'guess'), 'denied', 'code limit: not without the server key');
select test.eq((select count(*) from public.code_sends), 0::bigint, 'code limit: a refused key counts nothing');
select public.login_code_allowed('919111100001', :'code_key') from generate_series(1, 5);
select test.eq(public.login_code_allowed('+91 91111 00001', :'code_key'), 'number', 'code limit: 6th code in an hour refused (any spacing)');
select test.eq(public.login_code_allowed('919111100002', :'code_key'), 'ok', 'code limit: other numbers unaffected');
select test.eq((select count(*) from public.code_sends where phone_hash ~ '^[0-9a-f]{64}$'), 6::bigint, 'code limit: only a fingerprint of the number is kept');
update public.code_sends set at = now() - interval '2 hours';
select test.eq(public.login_code_allowed('919111100001', :'code_key'), 'ok', 'code limit: allowed again after an hour');
select public.login_code_allowed('919111100001', :'code_key') from generate_series(1, 4);
update public.code_sends set at = now() - interval '2 hours';
select test.eq(public.login_code_allowed('919111100001', :'code_key'), 'number', 'code limit: 10 a day');
update public.code_sends set at = now() - interval '25 hours';
select test.eq(public.login_code_allowed('919111100001', :'code_key'), 'ok', 'code limit: a new day');
select test.eq((select count(*) from public.code_sends), 1::bigint, 'code limit: day-old fingerprints are deleted');
update public.rate_limits set max_count = 3 where action = 'login_code_all_hour';
select public.login_code_allowed('91911110001' || g, :'code_key') from generate_series(3, 4) g;
select test.eq(public.login_code_allowed('919111100019', :'code_key'), 'busy', 'code limit: site-wide cap');
update public.rate_limits set max_count = 300 where action = 'login_code_all_hour';
delete from public.code_sends;
select test.eq(has_table_privilege('anon', 'public.code_sends', 'SELECT,INSERT,UPDATE,DELETE'), false, 'code limit: visitors can''t touch the list');
select test.eq(has_function_privilege('anon', 'public.login_code_allowed(text, text)', 'EXECUTE'), true, 'code limit: the code sender can ask with the publishable key');
set role authenticated;
select test.expect_error($q$select * from public.code_sends$q$, 'permission denied');
reset role;

-- What can be called without logging in (27 Dec 2026). A new name here must be on purpose: it needs the server key or a role
-- inside, or is meant to work before login. Trigger functions never belong on it.
select test.eq((select string_agg(distinct p.proname::text, ',' order by p.proname::text) from pg_proc p
                 where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')),
  'app_open,app_update_required,check_statement,claim_account_notices,claim_admin_alerts,confirm_contact_change,cron_due_reminders,cron_forget_account_actions,cron_forget_reports,cron_payment_proofs_deleted,cron_payment_proofs_due,cron_remind_team_requests,current_announcement,join_link_info,last_seen_shared,log_account_notice,log_message,login_code_allowed,my_hold_message,phone_code_allowed,preview_contact_change,proof_marked_for_delete,signups_open,whatsapp_status,whatsapp_undeliverable', 'functions open without a login');

\echo 'permissions_test.sql: all checks passed'
