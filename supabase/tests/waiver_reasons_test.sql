-- Waiver reasons (6 Dec 2026): Waive and Reduce fee need a real reason; Undo waiver's is optional.
-- Same rules as shared/waiver-reasons.ts (its unit test checks the same examples). Runs after payment_proof_test.sql.
\set QUIET on
set client_min_messages = warning;

-- The rules themselves.
select test.eq(public.waiver_reason_problem(r), null::text, 'reason ok: ' || r)
  from unnest(array['Player of the match', 'Played only part of the match', 'Guest / trial player', 'Birthday',
                    'Student / not earning', 'Injured', 'He asked to pay', 'Waiver given to someone else',
                    'Waived by mistake', 'Left early, family function', 'Kept wicket']) r;
select test.eq(public.waiver_reason_problem(r) is not null, true, 'reason refused: ' || coalesce(r, '(null)'))
  from unnest(array[null, '', '   ', 'na', 'N/A', 'nil', 'NONE', 'test', 'ok', 'abc', 'asdf', 'idk', 'no reason',
                    'No-Reason', 'aaaaaa', 'x', 'ab', '1234', '!!!!', 'zzzz zzzz']) r;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9c00000-0000-0000-0000-000000000011', '919300920011', now(), now(), '{"full_name":"Waiver Captain"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9c00000-0000-0000-0000-00000000001%';

set role authenticated;
select test.login('c9c00000-0000-0000-0000-000000000011');
insert into test.ids select 'team_wr', public.create_team('Waiver XI');
insert into test.ids select 'Wr_Ravi', public.add_player(test.id('team_wr'), 'Wr Ravi', '9300920012');
insert into test.ids select 'Wr_Sam', public.add_player(test.id('team_wr'), 'Wr Sam', '9300920013');
insert into test.ids select 'match_wr', public.create_match(test.id('team_wr'), current_date, 'Reasons CC', 'Main Ground',
  array[test.id('Waiver_Captain'), test.id('Wr_Ravi'), test.id('Wr_Sam')]);

-- Whole match: no reason or a junk one is refused; a real one works.
select test.expect_error(format($q$select public.set_participant_waiver(%L, %L, true, null)$q$, test.id('match_wr'), test.id('Wr_Ravi')), 'Pick or type a reason');
select test.expect_error(format($q$select public.set_participant_waiver(%L, %L, true, 'na')$q$, test.id('match_wr'), test.id('Wr_Ravi')), 'real reason');
select test.expect_error(format($q$select public.set_participant_waiver(%L, %L, true, 'ok!!')$q$, test.id('match_wr'), test.id('Wr_Ravi')), 'real reason');
select public.set_participant_waiver(test.id('match_wr'), test.id('Wr_Ravi'), true, 'Birthday');

-- Per cost: Waive and Reduce fee need a reason; Charge anyway and normal shares don't.
select test.expect_error(format($q$select public.save_expense(null, %L, 300000, 'ground', null, %L, 'all', '[{"player_id":"%s","adjustment":"waived"}]')$q$,
  test.id('match_wr'), test.id('Waiver_Captain'), test.id('Wr_Sam')), 'Pick or type a reason');
select test.expect_error(format($q$select public.save_expense(null, %L, 300000, 'ground', null, %L, 'all', '[{"player_id":"%s","adjustment":"fixed","fixed_paise":50000,"reason":"test"}]')$q$,
  test.id('match_wr'), test.id('Waiver_Captain'), test.id('Wr_Sam')), 'real reason');
insert into test.ids select 'cost_ground', public.save_expense(null, test.id('match_wr'), 300000, 'ground', null, test.id('Waiver_Captain'), 'all',
  format('[{"player_id":"%s","adjustment":"fixed","fixed_paise":50000,"reason":"Student / not earning"}]', test.id('Wr_Sam'))::jsonb);
insert into test.ids select 'cost_balls', public.save_expense(null, test.id('match_wr'), 60000, 'balls', null, test.id('Waiver_Captain'), 'all',
  format('[{"player_id":"%s","adjustment":"waived","reason":"Injured"},{"player_id":"%s","adjustment":"charged"}]', test.id('Wr_Sam'), test.id('Wr_Ravi'))::jsonb);

-- The PDF's lines (same as the match screen).
reset role;
select test.eq(public.waiver_notes(test.id('match_wr'), test.id('Wr_Ravi')), array['Waived: Birthday'], 'notes: whole-match waiver');
select test.eq(public.waiver_notes(test.id('match_wr'), test.id('Wr_Sam')),
  array['Reduced ₹2,000 (Ground Fee): Student / not earning', 'Waived ₹300 (Balls): Injured'], 'notes: per cost');
select test.eq(public.rupees_text(12345678), '₹1,23,456.78', 'rupees: Indian grouping and paise');
select test.eq(public.rupees_text(50000), '₹500', 'rupees: whole rupees');
set role authenticated;

-- Undo waiver: reason optional; if given it must be real; shown as "Waiver removed".
select test.expect_error(format($q$select public.set_participant_waiver(%L, %L, false, 'na')$q$, test.id('match_wr'), test.id('Wr_Ravi')), 'real reason');
select public.set_participant_waiver(test.id('match_wr'), test.id('Wr_Ravi'), false, 'Waived by mistake');
reset role;
select test.eq(public.waiver_notes(test.id('match_wr'), test.id('Wr_Ravi')), array['Waiver removed: Waived by mistake'], 'notes: waiver removed with reason');
select test.eq((select waive_reason from public.match_participants where match_id = test.id('match_wr') and player_id = test.id('Wr_Ravi')), null::text, 'undo: waive reason cleared');
set role authenticated;
select public.set_participant_waiver(test.id('match_wr'), test.id('Wr_Ravi'), true, 'Player of the match');
select public.set_participant_waiver(test.id('match_wr'), test.id('Wr_Ravi'), false, null);
reset role;
select test.eq(public.waiver_notes(test.id('match_wr'), test.id('Wr_Ravi')), array['Waiver removed'], 'notes: waiver removed, no reason');

-- Old waivers without a reason keep working (only new or changed ones are checked) and show "Waived".
alter table public.match_participants disable trigger b_waive_reason;
update public.match_participants set waived = true, waive_reason = null where match_id = test.id('match_wr') and player_id = test.id('Wr_Ravi');
alter table public.match_participants enable trigger b_waive_reason;
select test.eq(public.waiver_notes(test.id('match_wr'), test.id('Wr_Ravi')), array['Waived'], 'notes: old waiver without a reason');
update public.match_participants set player_id = player_id where match_id = test.id('match_wr');  -- untouched columns: no check
select test.eq((select count(*)::int from public.match_participants where match_id = test.id('match_wr') and waived), 1, 'old waiver still there');

-- W3: waived/reduced fees after finalizing (Payments page, Home → Activity), the bell's reason, player cards.
set role authenticated;
select test.login('c9c00000-0000-0000-0000-000000000011');
select public.finalize_match(test.id('match_wr'));
reset role;
select test.eq((select kind from public.waivers_for(test.id('Wr_Ravi'))), 'reduced', 'waivers: waived for the match but charged for the balls, so reduced');
select test.eq((select reason from public.waivers_for(test.id('Wr_Ravi'))), null::text, 'waivers: old waiver has no reason');
select test.eq((select kind from public.waivers_for(test.id('Wr_Sam'))), 'reduced', 'waivers: pays something, so reduced');
select test.eq((select reason from public.waivers_for(test.id('Wr_Sam'))), 'Injured; Student / not earning', 'waivers: per-cost reasons');
select test.eq((select saved_paise > 0 from public.waivers_for(test.id('Wr_Sam'))), true, 'waivers: what he saved');
select test.eq((select count(*)::int from public.waivers_for(test.id('Waiver_Captain'))), 0, 'waivers: none for a normal payer');

-- The captain waived for a whole match: Activity shows it only when asked (old app builds don't ask).
set role authenticated;
select test.login('c9c00000-0000-0000-0000-000000000011');
insert into test.ids select 'match_wr2', public.create_match(test.id('team_wr'), current_date, 'Second CC', 'Main Ground',
  array[test.id('Waiver_Captain'), test.id('Wr_Sam')]);
select public.set_participant_waiver(test.id('match_wr2'), test.id('Waiver_Captain'), true, 'Birthday');
select public.save_expense(null, test.id('match_wr2'), 100000, 'ground', null, test.id('Waiver_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('match_wr2'));
select test.eq((select count(*)::int from public.my_waivers()), 1, 'my_waivers: my one waiver');
select test.eq((select note from public.my_activity(30, true) where kind = 'waived'), 'Birthday', 'activity: waived entry with the reason');
select test.eq((select amount_paise from public.my_activity(30, true) where kind = 'waived'), 100000::bigint, 'activity: what the others pay (Sam paid it all)');
select test.eq((select count(*)::int from public.my_activity(30) where kind in ('waived', 'reduced')), 0, 'activity: old callers get no waiver rows');

-- Player card: teammates only; never about someone outside the team.
select test.eq((select full_name from public.player_card(test.id('team_wr'), test.id('Wr_Sam'))), 'Wr Sam', 'card: a teammate');
reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9c00000-0000-0000-0000-000000000014', '919300920014', now(), now(), '{"full_name":"Card Outsider"}');
insert into test.ids select 'Card_Outsider', id from public.profiles where auth_user_id = 'c9c00000-0000-0000-0000-000000000014';
set role authenticated;
select test.expect_error(format($q$select * from public.player_card(%L, %L)$q$, test.id('team_wr'), test.id('Card_Outsider')), 'not in this team');
select test.login('c9c00000-0000-0000-0000-000000000014');
select test.expect_error(format($q$select * from public.player_card(%L, %L)$q$, test.id('team_wr'), test.id('Wr_Sam')), 'not in this team');
select test.expect_error($q$select * from public.waivers_for(public.me())$q$, 'permission denied');
reset role;

-- W4: short IDs, the match log, Activity pages.
reset role;
select test.eq((select short_id ~ '^T-[2-9A-HJ-NP-Z]{5}$' from public.teams where id = test.id('team_wr')), true, 'short id: team');
select test.eq((select short_id ~ '^M-[2-9A-HJ-NP-Z]{6}$' from public.matches where id = test.id('match_wr')), true, 'short id: match');
select test.eq((select count(distinct short_id) = count(*) from public.matches), true, 'short id: all different');
select test.eq(public.cat_label('ground'), 'Ground Fee', 'Ground is called Ground Fee');
select test.eq(public.cat_label('balls'), 'Balls', 'other cost types keep their names');
set role authenticated;
select test.login('c9c00000-0000-0000-0000-000000000011');
select test.eq((select what from public.match_log(test.id('match_wr')) order by at limit 1), 'created the match', 'log: oldest is creating it');
select test.eq((select count(*)::int from public.match_log(test.id('match_wr')) where what = 'finalized the match'), 1, 'log: finalized');
select test.eq((select count(*)::int from public.match_log(test.id('match_wr')) where what = 'waived Wr Ravi''s fee for the match: Birthday'), 1, 'log: whole-match waiver with reason');
select test.eq((select count(*)::int from public.match_log(test.id('match_wr')) where what = 'removed Wr Ravi''s waiver: Waived by mistake'), 1, 'log: waiver removed');
select test.eq((select count(*)::int from public.match_log(test.id('match_wr')) where what = 'reduced Wr Sam''s Ground Fee to ₹500: Student / not earning'), 1, 'log: reduced fee');
select test.eq((select count(*)::int from public.match_log(test.id('match_wr')) where what = 'added Ground Fee ₹3,000, paid by Waiver Captain'), 1, 'log: cost added');
select test.eq((select who from public.match_log(test.id('match_wr')) limit 1), 'Waiver Captain', 'log: who did it');
select test.eq((select count(*)::int from public.my_activity(50, true, (select max(at) from public.my_activity(50, true)))) <
               (select count(*)::int from public.my_activity(50, true)), true, 'activity: p_before pages back');
select test.login('c9c00000-0000-0000-0000-000000000014');
select test.expect_error(format($q$select * from public.match_log(%L)$q$, test.id('match_wr')), 'captain or treasurer');
reset role;

\echo 'waiver_reasons_test.sql: all checks passed'
