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
  array['Reduced from ₹2,500 (Ground): Student / not earning', 'Waived (Balls): Injured'], 'notes: per cost');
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

\echo 'waiver_reasons_test.sql: all checks passed'
