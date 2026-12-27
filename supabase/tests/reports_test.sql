-- Security round, group 3b: reports and money disputes.
-- Runs after standing_test.sql (uses its helpers and people).
\set QUIET on
set client_min_messages = warning;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset

insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('c4000000-0000-0000-0000-000000000001', '919300800001', now(), '{"full_name":"Rep Captain"}'),
  ('c4000000-0000-0000-0000-000000000002', '919300800002', now(), '{"full_name":"Rep Treasurer"}'),
  ('c4000000-0000-0000-0000-000000000003', '919300800003', now(), '{"full_name":"Rep Player"}'),
  ('c4000000-0000-0000-0000-000000000004', '919300800004', now(), '{"full_name":"Rep Stranger"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c4000000-%';
update public.rate_limits set max_count = 5 where action = 'report';

set role authenticated;
select test.login('c4000000-0000-0000-0000-000000000001');
insert into test.ids select 'team_rep', public.create_team('Report XI');
select public.add_player(test.id('team_rep'), 'Rep Treasurer', '9300800002');
select public.add_player(test.id('team_rep'), 'Rep Player', '9300800003');
select test.give_upi(test.id('Rep_Treasurer'), 'rep@okaxis');
select public.set_treasurer(test.id('team_rep'), test.id('Rep_Treasurer'));
insert into test.ids select 'match_rep', public.create_match(test.id('team_rep'), current_date, 'Rivals', 'Main Ground',
  array[test.id('Rep_Captain'), test.id('Rep_Treasurer'), test.id('Rep_Player')]);
select test.login('c4000000-0000-0000-0000-000000000003');
insert into test.ids select 'pay_rep', public.claim_payment(test.id('team_rep'), 30000, 'cash', null, null);

-- ---------------------------------------------------------------------------
-- A dispute on his own payment: the captain and treasurer are told; the admin sees it.
-- ---------------------------------------------------------------------------
select test.eq((select label from public.report_target('payment', test.id('pay_rep'))) like 'Payment of ₹300.00,%', true, 'label');
insert into test.ids select 'dispute', public.raise_report('payment', test.id('pay_rep'), 'paid_not_counted', 'I paid in cash after the game');
select test.expect_error(format($q$select public.raise_report('payment', %L, 'wrong_amount')$q$, test.id('pay_rep')), 'already reported this');
select test.expect_error(format($q$select public.raise_report('match', %L, 'other')$q$, test.id('match_rep')), 'say what the problem is');
select test.expect_error(format($q$select public.raise_report('match', %L, 'made_up')$q$, test.id('match_rep')), 'reports_reason');
select test.expect_error(format($q$select public.raise_report('match', %L, 'wrong_share', 'Too much 😡')$q$, test.id('match_rep')), 'no emojis');
reset role;
select test.eq((select kind from public.reports where id = test.id('dispute')), 'dispute', 'money reason = dispute');
select test.eq((select count(*)::int from public.notifications where kind = 'dispute_raised'
                and player_id in (test.id('Rep_Captain'), test.id('Rep_Treasurer'))), 2, 'captain and treasurer told');
set role authenticated;
select test.login('c4000000-0000-0000-0000-000000000001');
select test.eq((select count(*)::int from public.team_disputes(test.id('team_rep'))), 1, 'captain sees the dispute');
select test.expect_error(format($q$select public.admin_set_report(%L, 'resolved', 'Done')$q$, test.id('dispute')), 'admins only');
select test.login('c4000000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select * from public.team_disputes(%L)$q$, test.id('team_rep')), 'only the captain or treasurer');
-- The match behind each report (27 Dec 2026): the same people, the same reports; the helper is internal.
select test.expect_error(format($q$select * from public.report_matches(%L)$q$, test.id('team_rep')), 'only the captain or treasurer');
select test.expect_error(format($q$select public.payment_match_ids(%L)$q$, test.id('pay_rep')), 'permission denied');
select test.eq((select matches::text || (paid_at is not null) from public.report_matches() where report_id = test.id('dispute')), '[]true',
  'a payment with no finalized match: its day, no match');

-- Reports: a teammate yes, himself and strangers no; 5 a day.
insert into test.ids select 'rep_player', public.raise_report('player', test.id('Rep_Treasurer'), 'abusive', 'Shouted at the umpire');
select test.expect_error(format($q$select public.raise_report('player', %L, 'abusive', 'Me')$q$, test.id('Rep_Player')), 'can''t report this');
select test.expect_error(format($q$select public.raise_report('player', %L, 'abusive', 'Who')$q$, test.id('Rep_Stranger')), 'can''t report this');
select public.raise_report('match', test.id('match_rep'), 'did_not_play', null);
select public.raise_report('player', test.id('Rep_Captain'), 'other', 'Never answers');
select test.expect_error(format($q$select public.raise_report('player', %L, 'fake_player')$q$, test.id('Rep_Captain')), 'already reported');
-- 5 a day: with the limit at 4 (he has made 4), a fifth is refused.
reset role;
update public.rate_limits set max_count = 4 where action = 'report';
set role authenticated;
select test.expect_error(format($q$select public.raise_report('match', %L, 'wrong_share')$q$, test.id('match_rep')), 'already reported');
reset role;
delete from public.reports where reporter_id = test.id('Rep_Player') and reason = 'did_not_play';
set role authenticated;
select test.expect_error(format($q$select public.raise_report('match', %L, 'wrong_share')$q$, test.id('match_rep')), 'too often');
reset role;
update public.rate_limits set max_count = 5 where action = 'report';
set role authenticated;
select public.raise_report('match', test.id('match_rep'), 'did_not_play', null) is not null;
select test.eq((select count(*)::int from public.my_reports()), 4, 'his own list');
select test.eq((select matches->0->>'id' from public.report_matches() where jsonb_array_length(matches) = 1), test.id('match_rep')::text, 'a match report links to its match');
select test.eq((select count(*)::int from public.report_matches()), 2, 'nothing for a report about a player');
select test.login('c4000000-0000-0000-0000-000000000001');
select test.eq((select count(*)::int from public.report_matches(test.id('team_rep'))), (select count(*)::int from public.team_disputes(test.id('team_rep'))), 'captain: the same disputes');
select test.eq((select count(*)::int from public.report_matches()), 0, 'captain: no reports of his own');
select test.login('c4000000-0000-0000-0000-000000000004');
select test.eq((select count(*)::int from public.report_matches()), 0, 'a stranger sees none');
select test.expect_error(format($q$select * from public.report_matches(%L)$q$, test.id('team_rep')), 'only the captain or treasurer');
select test.expect_error(format($q$select public.raise_report('match', %L, 'wrong_share')$q$, test.id('match_rep')), 'can''t report this');

-- ---------------------------------------------------------------------------
-- The admin: looking, resolved (note), the reporter hears; dismissed; the flag.
-- ---------------------------------------------------------------------------
select test.login(test.id('auth_aman'));
select test.eq((select count(*)::int from public.admin_reports('open') where team_name = 'Report XI'), 4, 'admin sees them');
select test.eq((select count(*)::int from public.admin_attention() where kind = 'report' and team_id = test.id('team_rep')), 4, 'needs attention');
select public.admin_set_report(test.id('dispute'), 'looking');
select test.expect_error(format($q$select public.admin_set_report(%L, 'resolved', 'ok')$q$, test.id('dispute')), 'at least 5');
select public.admin_set_report(test.id('dispute'), 'resolved', 'Captain confirmed the cash; payment approved');
select test.expect_error(format($q$select public.admin_set_report(%L, 'dismissed', 'Again here')$q$, test.id('dispute')), 'already closed');
select public.admin_set_report(test.id('rep_player'), 'resolved', 'Warned the player');
select test.eq((select 'Reports about him upheld (90 days): 1' = any(flags) from public.admin_standings() where player_id = test.id('Rep_Treasurer')),
  true, 'flag on him');
reset role;
select test.eq(public.standing_of(test.id('Rep_Treasurer')), 'ok', 'a flag does nothing by itself');
select test.eq((select kind from public.reports where id = test.id('rep_player')), 'report', 'a report, not a dispute');
select test.eq((select count(*)::int from public.notifications where player_id = test.id('Rep_Player') and kind = 'report_closed'), 2,
  'reporter hears each outcome');
select test.eq((select body from public.notifications where player_id = test.id('Rep_Player') and title = 'Your dispute was resolved'),
  'Captain confirmed the cash; payment approved', 'with the note');
-- A dispute never changes amounts.
select test.eq((select amount_paise from public.payments where id = test.id('pay_rep')), 30000::bigint, 'amount untouched');

-- Withdraw, held players, the 12-month clean-up.
set role authenticated;
select test.login('c4000000-0000-0000-0000-000000000003');
select public.withdraw_report((select id from public.my_reports() where reason = 'did_not_play'));
select test.expect_error(format($q$select public.withdraw_report(%L)$q$, test.id('dispute')), 'can''t be taken back');
select test.login(test.id('auth_aman'));
select public.admin_hold(test.id('Rep_Player'), 'Testing reports on hold') is not null;
select test.login('c4000000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select public.raise_report('player', %L, 'fake_player')$q$, test.id('Rep_Treasurer')), 'on hold until');
reset role;
update public.reports set closed_at = now() - interval '13 months' where id = test.id('dispute');
select test.eq(public.cron_forget_reports(:'server_key') >= 1, true, 'old closed reports forgotten');
select test.eq((select count(*)::int from public.reports where id = test.id('dispute')), 0, 'gone');
set role anon;
select test.expect_error($q$select * from public.reports$q$, 'permission denied');
select test.expect_error($q$select * from public.report_matches()$q$, 'permission denied');
reset role;
update public.rate_limits set max_count = 100000 where action = 'report';

\echo 'reports_test.sql: all checks passed'
