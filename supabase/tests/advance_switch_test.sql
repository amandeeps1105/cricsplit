-- Advance switch, UPI pay-back screenshot, and the WhatsApp data after a recorded payment (11 Dec 2026).
-- Runs after waiver_reasons_test.sql (uses the test helpers).
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9e00000-0000-0000-0000-000000000001', '919300940001', now(), now(), '{"full_name":"Adv Captain"}'),
  ('c9e00000-0000-0000-0000-000000000002', '919300940002', now(), now(), '{"full_name":"Adv Ravi"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9e00000-%';

-- Earlier test files switch everything on; start from the real default (off).
update public.app_settings set on_value = false where key = 'advance_open';
select test.eq(public.advance_allowed(), false, 'advance: off');

set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_adv', public.create_team('Advance XI');
select public.add_player(test.id('team_adv'), 'Adv Ravi', '9300940002');
insert into test.ids select 'Adv_Sam', public.add_player(test.id('team_adv'), 'Adv Sam', '9300940003');
-- Two matches: ₹300 each for the older one, ₹200 each for the newer one. The captain paid both.
insert into test.ids select 'm_old', public.create_match(test.id('team_adv'), current_date - 7, 'Old CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Adv_Sam')]);
select public.save_expense(null, test.id('m_old'), 90000, 'ground', null, test.id('Adv_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('m_old'));
insert into test.ids select 'm_new', public.create_match(test.id('team_adv'), current_date, 'New CC', 'Ground 2',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Adv_Sam')]);
select public.save_expense(null, test.id('m_new'), 60000, 'ground', null, test.id('Adv_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('m_new'));

-- Switch off: no more than what's owed (₹500), from the captain or the player.
select test.expect_error(format($q$select public.record_payment(%L, %L, 60000, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'Adv owes ₹500. Advance payments are switched off, so record ₹500 or less');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.claim_payment(%L, 60000, 'cash', null, null)$q$, test.id('team_adv')),
  'You owe ₹500 right now. Paying in advance is switched off');
insert into test.ids select 'claim_200', public.claim_payment(test.id('team_adv'), 20000, 'cash', null, null);

-- What's In Review counts as paid.
select test.login('c9e00000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.record_payment(%L, %L, 40000, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'record ₹300 or less');
insert into test.ids select 'rec_300', public.record_payment(test.id('team_adv'), test.id('Adv_Ravi'), 30000, 'in', 'cash', now());
select test.expect_error(format($q$select public.record_payment(%L, %L, 100, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'In Review. Approve that payment instead');

-- The message data: ₹300 cleared the older match only (oldest first); nothing left once the claim counts.
select test.eq((select jsonb_array_length(matches) from public.recorded_payment_message_data(test.id('rec_300'))), 1, 'message: one match cleared');
select test.eq((select matches->0->>'opponent' from public.recorded_payment_message_data(test.id('rec_300'))), 'Old CC', 'message: the older match');
select test.eq((select left_paise from public.recorded_payment_message_data(test.id('rec_300'))), 0::bigint, 'message: nothing left to pay');
select test.eq((select direction || '/' || method || '/' || recorder_name || '/' || first_name || '/' || team_name
                  from public.recorded_payment_message_data(test.id('rec_300'))), 'in/cash/Adv/Adv/Advance XI', 'message: words');
select test.eq((select phone from public.recorded_payment_message_data(test.id('rec_300'))) is not null, true, 'message: has the number to send to');

-- Sam pays everything at once: both matches named, oldest first.
insert into test.ids select 'rec_sam', public.record_payment(test.id('team_adv'), test.id('Adv_Sam'), 50000, 'in', 'upi', now());
select test.eq((select jsonb_array_length(matches) from public.recorded_payment_message_data(test.id('rec_sam'))), 2, 'message: two matches cleared');
select test.eq((select matches->1->>'opponent' from public.recorded_payment_message_data(test.id('rec_sam'))), 'New CC', 'message: newest last');

-- Only the captain/treasurer who recorded it; never for a player's own claim.
select test.expect_error(format($q$select * from public.recorded_payment_message_data(%L)$q$, test.id('claim_200')), 'who recorded it');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select * from public.recorded_payment_message_data(%L)$q$, test.id('rec_300')), 'who recorded it');
-- The guard itself is internal.
select test.expect_error(format($q$select public.check_advance(%L, %L, 1, true)$q$, test.id('team_adv'), test.id('Adv_Ravi')), 'permission denied');

-- Approved: he owes nothing now.
select test.login('c9e00000-0000-0000-0000-000000000001');
select public.confirm_payment(test.id('claim_200'));
select test.expect_error(format($q$select public.record_payment(%L, %L, 100, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'Adv doesn''t owe anything right now. Advance payments are switched off');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.claim_payment(%L, 100, 'cash', null, null)$q$, test.id('team_adv')),
  'You don''t owe anything right now, and paying in advance is switched off');

-- Switch on: extra money is fine again, kept as credit (no match named).
reset role;
update public.app_settings set on_value = true where key = 'advance_open';
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'rec_credit', public.record_payment(test.id('team_adv'), test.id('Adv_Ravi'), 10000, 'in', 'cash', now());
select test.eq((select jsonb_array_length(matches) from public.recorded_payment_message_data(test.id('rec_credit'))), 0, 'message: credit clears no match');

-- Paying back by UPI needs the screenshot; cash doesn't. The message says what the team still owes.
select test.expect_error(format($q$select public.record_payment(%L, %L, 10000, 'out', 'upi', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'Add the screenshot of the UPI payment you sent');
insert into test.ids select 'out_cash', public.record_payment(test.id('team_adv'), test.id('Adv_Ravi'), 4000, 'out', 'cash', now());
select test.eq((select direction || '/' || method from public.recorded_payment_message_data(test.id('out_cash'))), 'out/cash', 'message: pay-back by cash');
select test.eq((select owed_back_paise from public.recorded_payment_message_data(test.id('out_cash'))), 6000::bigint, 'message: team still owes ₹60');
select test.eq((select proof_path from public.recorded_payment_message_data(test.id('out_cash'))), null::text, 'message: no screenshot for cash');

-- The log takes the new templates.
select public.log_message('payment_recorded', test.id('Adv_Ravi'), test.id('team_adv'), 'sent');
select public.log_message('money_sent', test.id('Adv_Ravi'), test.id('team_adv'), 'sent');
select public.log_message('money_sent_screenshot', test.id('Adv_Ravi'), test.id('team_adv'), 'sent');
reset role;
select test.eq((select count(*)::int from public.message_log where team_id = test.id('team_adv')), 3, 'log: new templates accepted');

-- A player who paid upfront: his upfront covers his own share in that match first, so his real
-- payment's date stays on the older match it paid (owner, 11 Dec 2026: "Paid 6 December" was wrong).
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_up', public.create_team('Upfront XI');
insert into test.ids select 'Up_Ammy', public.add_player(test.id('team_up'), 'Up Ammy', '9300940009');
insert into test.ids select 'up_old', public.create_match(test.id('team_up'), current_date - 5, 'Older CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Up_Ammy')]);
select public.save_expense(null, test.id('up_old'), 2000, 'ground', null, test.id('Adv_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('up_old'));
select public.record_payment(test.id('team_up'), test.id('Up_Ammy'), 1000, 'in', 'cash', now() - interval '4 days');
insert into test.ids select 'up_new', public.create_match(test.id('team_up'), current_date, 'Newer CC', 'Ground 2',
  array[test.id('Adv_Captain'), test.id('Up_Ammy')]);
select public.save_expense(null, test.id('up_new'), 2000, 'ground', null, test.id('Up_Ammy'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('up_new'));
select public.record_payment(test.id('team_up'), test.id('Up_Ammy'), 1000, 'out', 'cash', now());
reset role;
select test.eq(public.match_payment_dates(test.id('team_up'), test.id('Up_Ammy'), test.id('up_new')), '{}'::date[],
  'upfront: no payment date on the match he paid upfront for');
select test.eq(public.match_payment_dates(test.id('team_up'), test.id('Up_Ammy'), test.id('up_old')),
  array[(now() at time zone 'Asia/Kolkata')::date], 'upfront: his payment stays on the older match');
select test.eq((select count(*)::int from public.match_payments_for(test.id('team_up'), test.id('Up_Ammy'), test.id('up_new'))), 0,
  'upfront: Who owes what names no payment for the newer match');
select test.eq((select status from public.match_allocation(test.id('team_up')) a
                 cross join lateral (select case when a.paid >= a.amt then 'paid' else 'not' end as status) x
                where a.match_id = test.id('up_new') and a.player_id = test.id('Up_Ammy')), 'paid', 'upfront: still shown as paid');

-- Dues per match (11 Dec 2026): what the team owes per match, upfront covering its own match in
-- match_allocation, and the WhatsApp for a player the team owes at finalizing.
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_ob', public.create_team('Owed XI');
select public.add_player(test.id('team_ob'), 'Adv Ravi', '9300940002');
insert into test.ids select 'Ob_Sam', public.add_player(test.id('team_ob'), 'Ob Sam', '9300940031');
insert into test.ids select 'ob_m1', public.create_match(test.id('team_ob'), current_date - 9, 'First CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Ob_Sam')]);
select public.save_expense(null, test.id('ob_m1'), 90000, 'ground', null, test.id('Adv_Ravi'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('ob_m1'));
insert into test.ids select 'ob_m2', public.create_match(test.id('team_ob'), current_date - 2, 'Second CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Ob_Sam')]);
select public.save_expense(null, test.id('ob_m2'), 30000, 'ground', null, test.id('Adv_Ravi'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('ob_m2'));
-- Ravi is owed ₹600 + ₹200; ₹500 paid back comes off the oldest match first.
select test.eq((select sum(owed_paise)::bigint from public.team_owed_back_by_match(test.id('team_ob')) where player_id = test.id('Adv_Ravi')),
  80000::bigint, 'owed by match: ₹800 in all');
select test.eq((select count(*)::int from public.match_owed_message_data(test.id('ob_m2'))), 1, 'owed message: one player');
select test.eq((select first_name || '/' || owed_paise || '/' || upfront_paise || '/' || share_paise || '/' || collector_name
                  from public.match_owed_message_data(test.id('ob_m2'))), 'Adv/20000/30000/10000/Adv', 'owed message: the words');
insert into test.ids select 'ob_back', public.record_payment(test.id('team_ob'), test.id('Adv_Ravi'), 50000, 'out', 'cash', now());
-- The cash pay-back message names the match it settles (the oldest first).
select test.eq((select matches->0->>'opponent' || '/' || jsonb_array_length(matches)
                  from public.recorded_payment_message_data(test.id('ob_back'))), 'First CC/1', 'pay-back message: names the match it settles');
select test.eq((select owed_paise from public.team_owed_back_by_match(test.id('team_ob')) where match_id = test.id('ob_m1')), 10000::bigint,
  'owed by match: the oldest match settled first');
select test.eq((select owed_paise from public.team_owed_back_by_match(test.id('team_ob')) where match_id = test.id('ob_m2')), 20000::bigint,
  'owed by match: the newer match still owed');
-- Sam pays ₹60 upfront in a third match (his share ₹20): that match is paid, his older ones still owed.
insert into test.ids select 'ob_m3', public.create_match(test.id('team_ob'), current_date, 'Third CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Ob_Sam')]);
select public.save_expense(null, test.id('ob_m3'), 6000, 'balls', null, test.id('Ob_Sam'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('ob_m3'));
select test.eq((select count(*)::int from public.match_owed_message_data(test.id('ob_m3'))), 0, 'owed message: not to someone who owes overall');
reset role;
select test.eq((select paid = amt from public.match_allocation(test.id('team_ob')) where match_id = test.id('ob_m3') and player_id = test.id('Ob_Sam')),
  true, 'allocation: upfront pays its own match first');
select test.eq((select paid from public.match_allocation(test.id('team_ob')) where match_id = test.id('ob_m1') and player_id = test.id('Ob_Sam')),
  4000::bigint, 'allocation: only the ₹40 beyond his own share goes to the oldest match');
-- Pay-backs follow the order matches were finalized, not their date: an older-dated match finalized
-- last is paid back last (owner, 11 Dec 2026).
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'ob_m4', public.create_match(test.id('team_ob'), current_date - 20, 'Late Entry CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Ob_Sam')]);
select public.save_expense(null, test.id('ob_m4'), 30000, 'ground', null, test.id('Adv_Ravi'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('ob_m4'));
-- The test runs in one transaction (one clock): say it was finalized a minute later than the others.
reset role;
update public.matches set first_finalized_at = now() + interval '1 minute' where id = test.id('ob_m4');
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'ob_back2', public.record_payment(test.id('team_ob'), test.id('Adv_Ravi'), 28000, 'out', 'cash', now());
select test.eq((select string_agg(x->>'opponent', ',') from public.recorded_payment_message_data(test.id('ob_back2')) d,
                       jsonb_array_elements(d.matches) x), 'First CC,Second CC', 'pay-back: settles the matches finalized first');
select test.eq((select string_agg(coalesce(opponent, '-') || ':' || owed_paise, ',') from public.team_owed_back_by_match(test.id('team_ob'))
                 where player_id = test.id('Adv_Ravi')), 'Late Entry CC:20000', 'owed by match: the match finalized last is still owed');
reset role;

-- Payments → History: each payment's match(es) (11 Dec 2026).
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
select test.eq((select string_agg(x->>'opponent', ',') from public.team_payment_matches(test.id('team_ob')) t,
                       jsonb_array_elements(t.matches) x where t.payment_id = test.id('ob_back')), 'First CC', 'history: first pay-back for the first match');
select test.eq((select string_agg(x->>'opponent', ',') from public.team_payment_matches(test.id('team_ob')) t,
                       jsonb_array_elements(t.matches) x where t.payment_id = test.id('ob_back2')), 'First CC,Second CC', 'history: second pay-back');
select test.eq((select string_agg(x->>'opponent', ',') from public.team_payment_matches(test.id('team_adv')) t,
                       jsonb_array_elements(t.matches) x where t.payment_id = test.id('rec_300')), 'Old CC', 'history: money in names its match');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select * from public.team_payment_matches(%L)$q$, test.id('team_ob')), 'captain or treasurer');
reset role;
-- A dispute's matches (27 Dec 2026) follow the same rule as History, payment by payment.
create temp table hist_matches (payment_id uuid, names text);
grant all on hist_matches to authenticated;
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into hist_matches select t.payment_id, (select string_agg(x->>'opponent', ',' order by x->>'opponent') from jsonb_array_elements(t.matches) x)
  from (select * from public.team_payment_matches(test.id('team_ob')) union all select * from public.team_payment_matches(test.id('team_adv'))) t;
reset role;
select test.eq((select count(*) >= 3 from hist_matches), true, 'some payments to compare');
select test.eq((select count(*)::int from public.payments p left join hist_matches h on h.payment_id = p.id
                 where p.team_id in (test.id('team_ob'), test.id('team_adv')) and p.status = 'confirmed' and p.method in ('upi', 'cash')
                   and h.names is distinct from (select string_agg(m.opponent, ',' order by m.opponent) from public.matches m
                                                  where m.id in (select public.payment_match_ids(p.id)))), 0, 'a dispute names the same matches as History');
drop table hist_matches;

-- Reverse switch (11 Dec 2026): off = a captain can't reverse an approved payment; on = he can.
reset role;
update public.app_settings set on_value = false where key = 'reverse_open';
select test.eq(public.reverse_allowed(), false, 'reverse: off');
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.reject_payment(%L, 'test', false)$q$, test.id('rec_sam')), 'Reversing payments is switched off');
reset role;
update public.app_settings set on_value = true where key = 'reverse_open';
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
select public.reject_payment(test.id('rec_sam'), 'Wrong player', false);
reset role;
select test.eq((select status::text from public.payments where id = test.id('rec_sam')), 'rejected', 'reverse: allowed when switched on');

-- The match PDF's pay-backs per match (12 Dec 2026): how much of each pay-back settled each match.
select test.eq((select string_agg(part::text, ',' order by ts) from public.match_paybacks_for(test.id('team_ob'), test.id('Adv_Ravi'), test.id('ob_m1'))),
  '50000,8000', 'pdf: pay-backs for the first match');
select test.eq((select string_agg(part::text || ':' || method, ',') from public.match_paybacks_for(test.id('team_ob'), test.id('Adv_Ravi'), test.id('ob_m2'))),
  '20000:cash', 'pdf: pay-back for the second match');
select test.eq((select count(*)::int from public.match_paybacks_for(test.id('team_ob'), test.id('Adv_Ravi'), test.id('ob_m4'))), 0,
  'pdf: nothing paid back yet for the match finalized last');

-- Players can't see what the team owes others.
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select * from public.team_owed_back_by_match(%L)$q$, test.id('team_ob')), 'captain or treasurer');
select test.expect_error(format($q$select * from public.match_owed_message_data(%L)$q$, test.id('ob_m2')), 'not allowed');
-- match_paybacks (29 Dec 2026): what the match page shows. Ravi himself: his money and how it came back.
select test.eq((select upfront_paise || '/' || share_paise || '/' || left_paise from public.match_paybacks(test.id('ob_m1')) where player_id = test.id('Adv_Ravi')),
  '90000/30000/0', 'paybacks: the first match is settled');
select test.eq((select string_agg((x->>'amount_paise') || ':' || (x->>'method') || ':' || (x->>'date'), ',')
                  from public.match_paybacks(test.id('ob_m1')) b, jsonb_array_elements(b.paid_back) x),
  '50000:cash:' || (now() at time zone 'Asia/Kolkata')::date || ',8000:cash:' || (now() at time zone 'Asia/Kolkata')::date, 'paybacks: both parts, with day and mode');
select test.eq((select left_paise::text || paid_back::text from public.match_paybacks(test.id('ob_m4'))), '20000[]', 'paybacks: the last match is still owed');
-- The captain gets the same, and it always agrees with "Pay players back".
select test.login('c9e00000-0000-0000-0000-000000000001');
select test.eq((select count(*)::int from public.matches m cross join lateral public.match_paybacks(m.id) b
                  left join public.team_owed_back_by_match(m.team_id) o on o.match_id = m.id and o.player_id = b.player_id
                 where m.team_id in (test.id('team_ob'), test.id('team_adv')) and b.left_paise <> coalesce(o.owed_paise, 0)), 0, 'paybacks: agrees with what the team owes');
select test.eq((select count(*)::int from public.matches m cross join lateral public.team_owed_back_by_match(m.team_id) o
                 where m.team_id in (test.id('team_ob'), test.id('team_adv')) and o.match_id = m.id
                   and not exists (select 1 from public.match_paybacks(m.id) b where b.player_id = o.player_id)), 0, 'paybacks: nobody the team owes is missing');
select test.eq((select count(*)::int from public.match_paybacks(test.id('ob_m1')) where player_id = test.id('Adv_Captain')), 0, 'paybacks: never the collector');
-- A teammate who played: the amount and the day, never how.
reset role;
insert into auth.users (id, phone, phone_confirmed_at, created_at, raw_user_meta_data) values
  ('c9e00000-0000-0000-0000-000000000031', '919300940031', now(), now(), '{"full_name":"Ob Sam"}');
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000031');
select test.eq((select count(*)::int from public.match_paybacks(test.id('ob_m1')) b, jsonb_array_elements(b.paid_back) x
                 where x->>'method' is null and (x->>'amount_paise')::int > 0 and x->>'date' is not null), 2, 'paybacks: a teammate sees amount and day, not the mode');
select test.eq((select count(*)::int from public.match_paybacks(test.id('ob_m1')) b, jsonb_array_elements(b.paid_back) x where x->>'method' is not null), 0, 'paybacks: no mode for a teammate');
select test.login(test.id('auth_kabir'));
select test.expect_error(format($q$select * from public.match_paybacks(%L)$q$, test.id('ob_m1')), 'Only players in this match');
reset role;
select test.eq(has_function_privilege('anon', 'public.match_paybacks(uuid)', 'execute'), false, 'paybacks: not without a login');

\echo 'advance_switch_test.sql: all checks passed'
