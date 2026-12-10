-- The bell (section H): each event writes exactly one item to the right people,
-- never to whoever acted; players read only their own; 90-day clean-up.
-- Runs after permissions_test.sql (uses its test helpers and settings).
\set QUIET on
set client_min_messages = warning;

grant insert on test.ids to authenticated;

-- How many items of a kind someone has (optionally for one team).
create function test.bell(p_player uuid, p_kind text, p_team uuid default null) returns bigint
language sql stable as $$
  select count(*) from public.notifications
   where player_id = p_player and kind = p_kind and (p_team is null or team_id = p_team)
$$;

insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('b0000000-0000-0000-0000-0000000000a2', '919555000002', now(), '{"full_name":"Tara Treasurer"}'),
  ('b0000000-0000-0000-0000-0000000000a3', '919555000003', now(), '{"full_name":"Pia Player"}'),
  ('b0000000-0000-0000-0000-0000000000a4', '919555000004', now(), '{"full_name":"Raj Waived"}');
insert into test.ids
  select replace(p.full_name, ' ', '_'), p.id from public.profiles p
   where p.auth_user_id::text like 'b0000000-0000-0000-0000-0000000000a%';

-- The captain (Amandeep) sets up a team: adding registered players tells them; not himself.
set role authenticated;
select test.login(test.id('auth_aman'));
insert into test.ids select 'team_bell', public.create_team('Bell XI');
select public.add_player(test.id('team_bell'), 'Tara Treasurer', '9555000002');
select public.add_player(test.id('team_bell'), 'Pia Player', '9555000003');
select public.add_player(test.id('team_bell'), 'Raj Waived', '9555000004');
insert into test.ids select 'Uma_Unreg', public.add_player(test.id('team_bell'), 'Uma Unreg', '9555000005');
select test.give_upi(test.id('Tara_Treasurer'), 'tara@okaxis');
select public.set_treasurer(test.id('team_bell'), test.id('Tara_Treasurer'));
reset role;

select test.eq(test.bell(test.id('Pia_Player'), 'team_added', test.id('team_bell')), 1::bigint, 'added: the player is told once');
select test.eq(test.bell(test.id('Uma_Unreg'), 'team_added'), 0::bigint, 'added: not for players who never logged in');
select test.eq(test.bell(test.id('Amandeep'), 'team_added', test.id('team_bell')), 0::bigint, 'added: not the captain himself');
select test.eq(test.bell(test.id('Tara_Treasurer'), 'role_changed', test.id('team_bell')), 1::bigint, 'made treasurer: told');
select test.eq((select title from public.notifications where player_id = test.id('Tara_Treasurer') and kind = 'role_changed'),
               'You''re now treasurer of Bell XI', 'treasurer: plain title');

-- A match: Raj waived. Finalizing tells each player with a share; Raj hears about his waiver.
set role authenticated;
select test.login(test.id('auth_aman'));
insert into test.ids select 'match_bell', public.create_match(test.id('team_bell'), current_date - 1, 'Ring Rivals', 'Test Ground',
  array[test.id('Amandeep'), test.id('Tara_Treasurer'), test.id('Pia_Player'), test.id('Raj_Waived'), test.id('Uma_Unreg')]);
select public.set_participant_waiver(test.id('match_bell'), test.id('Raj_Waived'), true, 'Injured');
select public.save_expense(null, test.id('match_bell'), 100000, 'ground', 'Ground', test.id('Amandeep'), 'all',
  format('[{"player_id":"%s","adjustment":"fixed","fixed_paise":25000,"reason":"Kept wicket"}]', test.id('Tara_Treasurer'))::jsonb);
select public.finalize_match(test.id('match_bell'));
reset role;

select test.eq(test.bell(test.id('Pia_Player'), 'match_finalized', test.id('team_bell')), 1::bigint, 'finalized: one item');
select test.eq((select body from public.notifications where player_id = test.id('Pia_Player') and kind = 'match_finalized'),
               'Bell XI vs Ring Rivals, ' || to_char(current_date - 1, 'FMDD Mon') || ': your share is ₹250.',
               'finalized: says the share in rupees');
select test.eq(test.bell(test.id('Raj_Waived'), 'match_finalized'), 0::bigint, 'finalized: nothing to pay, no share item');
select test.eq(test.bell(test.id('Raj_Waived'), 'fee_waived'), 1::bigint, 'finalized: the waived player is told');
select test.eq((select title || ' / ' || body from public.notifications where player_id = test.id('Tara_Treasurer') and kind = 'fee_waived'),
               'Your fee was reduced / Bell XI vs Ring Rivals, ' || to_char(current_date - 1, 'FMDD Mon') || '. Reason: Kept wicket.',
               'finalized: a reduced fee comes with its reason');
select test.eq(test.bell(test.id('Amandeep'), 'match_finalized', test.id('team_bell')), 0::bigint, 'finalized: not the captain who did it');

-- Pia pays: the treasurer is asked to approve; Pia isn't told about her own payment.
set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a3');
insert into test.ids select 'pay_1', public.claim_payment(test.id('team_bell'), 25000, 'upi', 'gpay', '555000000001');
reset role;
select test.eq(test.bell(test.id('Tara_Treasurer'), 'payment_to_approve'), 1::bigint, 'In Review: the treasurer is asked');
select test.eq(test.bell(test.id('Amandeep'), 'payment_to_approve', test.id('team_bell')), 0::bigint, 'In Review: not the captain when there is a treasurer');
select test.eq(test.bell(test.id('Pia_Player'), 'payment_in_review'), 0::bigint, 'In Review: not the player who submitted it');

-- Approved, then reversed by mistake, then undone; another one Not received.
set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a2');
select public.confirm_payment(test.id('pay_1'));
reset role;
select test.eq(test.bell(test.id('Pia_Player'), 'payment_approved'), 1::bigint, 'approved: told');
select test.eq(test.bell(test.id('Tara_Treasurer'), 'payment_approved'), 0::bigint, 'approved: not the treasurer who approved');

set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a2');
select public.reject_payment(test.id('pay_1'), 'Typed twice', false);
select test.eq((select count(*) from public.not_received_message_data(test.id('pay_1'))), 0::bigint,
               'my mistake: no WhatsApp message');
select public.restore_payment(test.id('pay_1'));
reset role;
select test.eq(test.bell(test.id('Pia_Player'), 'payment_reversed'), 1::bigint, 'reversed by mistake: told');
select test.eq(test.bell(test.id('Pia_Player'), 'payment_not_received'), 0::bigint, 'reversed by mistake: not a Not received');
select test.eq(test.bell(test.id('Pia_Player'), 'payment_restored'), 1::bigint, 'undo: told');
select test.eq((select reject_kind from public.payments where id = test.id('pay_1')), null::text, 'undo clears how it was rejected');

set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a2');
select public.reject_payment(test.id('pay_1'), 'Never reached www.bank.example', true);
reset role;
create temp table nr as select * from public.not_received_message_data(test.id('pay_1'));
reset role;
select test.eq(test.bell(test.id('Pia_Player'), 'payment_not_received'), 1::bigint, 'money never arrived: told');
select test.eq((select body from public.notifications where player_id = test.id('Pia_Player') and kind = 'payment_not_received'),
               'Your payment of ₹250 to Bell XI was marked as not received. This amount is still due.',
               'not received: a reason that looks like a link is left out');
select test.eq((select first_name || '/' || amount_paise || '/' || team_name || '/' || marked_by || '/' || reason from nr),
               'Pia/25000/Bell XI/Tara/No reason given', 'never arrived: the WhatsApp values');

set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a3');
insert into test.ids select 'pay_2', public.claim_payment(test.id('team_bell'), 25000, 'upi', 'gpay', '555000000002');
select test.login('b0000000-0000-0000-0000-0000000000a2');
select public.reject_payment(test.id('pay_2'), 'Not in my bank statement', false);
reset role;
create temp table nr2 as select * from public.not_received_message_data(test.id('pay_2'));
reset role;
select test.eq(test.bell(test.id('Pia_Player'), 'payment_not_received'), 2::bigint, 'Not received on an In Review payment: told');
select test.eq((select reason from nr2), 'Not in my bank statement', 'Not received: the reason goes in the message');

-- Cash recorded for Raj by the treasurer.
set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a2');
select public.record_payment(test.id('team_bell'), test.id('Raj_Waived'), 5000, 'in', 'cash', now(), null);
reset role;
select test.eq(test.bell(test.id('Raj_Waived'), 'payment_recorded'), 1::bigint, 'cash recorded: told');

-- A dues reminder: one bell item per stage, however often the message is tried.
set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a2');
select public.log_message('dues_reminder', test.id('Pia_Player'), test.id('team_bell'), 'skipped', null, test.id('match_bell'), 1, 25000);
select public.log_message('dues_reminder', test.id('Pia_Player'), test.id('team_bell'), 'sent', null, test.id('match_bell'), 1, 25000);
select public.log_message('dues_reminder', test.id('Pia_Player'), test.id('team_bell'), 'sent', null, test.id('match_bell'), 2, 25000);
reset role;
select test.eq(test.bell(test.id('Pia_Player'), 'dues_reminder'), 2::bigint, 'reminders: one item per stage');

-- Write-off (Forgive): told, with the reason.
set role authenticated;
select test.login(test.id('auth_aman'));
select public.write_off_dues(test.id('team_bell'), test.id('Pia_Player'), 'Paid for the balls', 'forgive');
reset role;
select test.eq(test.bell(test.id('Pia_Player'), 'write_off'), 1::bigint, 'write-off: told');
select test.eq((select body like '%let you off%Reason: Paid for the balls' from public.notifications
                 where player_id = test.id('Pia_Player') and kind = 'write_off'), true, 'write-off: Forgive wording and reason');

-- Account notices go to the player even though he made the change himself.
insert into public.account_notices (player_id, kind) values (test.id('Pia_Player'), 'upi_changed');
select test.eq(test.bell(test.id('Pia_Player'), 'account_changed'), 1::bigint, 'UPI ID changed: told');

-- Nothing private in any text.
select test.eq((select count(*) from public.notifications n
                 where n.body ~ '[0-9]{10}' or n.title ~ '[0-9]{10}' or n.body ~* '@[a-z]' or n.body ~* '(https?:|www\.)'),
               0::bigint, 'no numbers, UPI IDs or links in bell text');

-- Reading: only your own; nobody writes or changes items directly.
set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a3');
select test.eq((select count(*) from public.notifications where player_id <> public.me()), 0::bigint, 'RLS: only your own items');
select test.eq((select count(*) from public.notifications), (select unread::bigint from public.my_bell_status()), 'badge: all unread');
select test.expect_error(format($q$insert into public.notifications (player_id, kind, title) values (%L, 'team_added', 'x')$q$,
                                test.id('Pia_Player')), 'permission denied');
select test.expect_error($q$update public.notifications set read_at = now()$q$, 'permission denied');
select test.eq(public.open_notification((select id from public.notifications where kind = 'payment_approved')),
               '/payments', 'tap: says where to go');
select test.eq((select read_at is not null from public.notifications where kind = 'payment_approved'), true, 'tap: marks it read');
select test.eq(public.mark_notifications_read(null, false), 0, 'no ids: marks nothing');
select test.eq(public.mark_notifications_read(array[(select id from public.notifications where kind = 'match_finalized')]), 1,
               'mark one read');
select test.eq(public.mark_notifications_read(null, true) > 0, true, 'mark all read');
select test.eq((select unread from public.my_bell_status()), 0, 'badge: none left');
select test.login('b0000000-0000-0000-0000-0000000000a2');
select test.eq(public.open_notification((select n.id from public.notifications n limit 1)) is not null, true, 'her own item opens');
reset role;
select test.eq((select count(*) from public.notifications where player_id = test.id('Pia_Player') and read_at is null), 0::bigint,
               'mark all only touched Pia''s');
set role authenticated;
select test.login('b0000000-0000-0000-0000-0000000000a2');
select test.eq(public.open_notification((select id from public.notifications where player_id = test.id('Pia_Player') limit 1)),
               null::text, 'someone else''s item: nothing (she can''t even see it)');
reset role;

-- Removed from the team; treasurer removed; team closed and reopened.
set role authenticated;
select test.login(test.id('auth_aman'));
select public.set_treasurer(test.id('team_bell'), null);
select public.remove_player(test.id('team_bell'), test.id('Raj_Waived'));
reset role;
select test.eq(test.bell(test.id('Tara_Treasurer'), 'role_changed', test.id('team_bell')), 2::bigint, 'treasurer removed: told');
select test.eq(test.bell(test.id('Raj_Waived'), 'team_removed'), 1::bigint, 'removed: told');
update public.teams set closed_at = now() where id = test.id('team_bell');
update public.teams set closed_at = null where id = test.id('team_bell');
select test.eq(test.bell(test.id('Pia_Player'), 'team_closed') + test.bell(test.id('Pia_Player'), 'team_reopened'), 2::bigint,
               'closed and reopened: members told');
select test.eq(test.bell(test.id('Raj_Waived'), 'team_closed'), 0::bigint, 'closed: not players who left');

-- Owed back (10 Dec 2026): Pia paid ₹3,000 for food she didn't eat, so the team owes her; Tara (treasurer) pays back.
set role authenticated;
select test.login(test.id('auth_aman'));
select public.set_treasurer(test.id('team_bell'), test.id('Tara_Treasurer'))
 where (select treasurer_id from public.teams where id = test.id('team_bell')) is distinct from test.id('Tara_Treasurer');
insert into test.ids select 'match_owed', public.create_match(test.id('team_bell'), current_date - 1, 'Owed Rivals', 'Test Ground',
  array[test.id('Amandeep'), test.id('Tara_Treasurer'), test.id('Pia_Player')]);
select public.save_expense(null, test.id('match_owed'), 60000, 'ground', null, test.id('Amandeep'), 'all', '[]');
select public.save_expense(null, test.id('match_owed'), 300000, 'balls', null, test.id('Tara_Treasurer'), 'all', '[]');
select public.save_expense(null, test.id('match_owed'), 300000, 'food', null, test.id('Pia_Player'), 'selected',
  format('[{"player_id":"%s"},{"player_id":"%s"}]', test.id('Amandeep'), test.id('Tara_Treasurer'))::jsonb);
select public.finalize_match(test.id('match_owed'));
reset role;
select test.eq((select title from public.notifications where player_id = test.id('Pia_Player') and kind = 'owed_back' and match_id = test.id('match_owed')),
               'The team owes you ₹1,800', 'owed back: how much');
select test.eq((select body from public.notifications where player_id = test.id('Pia_Player') and kind = 'owed_back' and match_id = test.id('match_owed')),
               'Bell XI vs Owed Rivals, ' || to_char(current_date - 1, 'FMDD Mon') || ': you paid ₹3,000 upfront and your share is ₹1,200. Tara collects the team''s money and will pay you back once the others have paid.',
               'owed back: who pays him back');
select test.eq((select count(*) from public.notifications where kind = 'owed_back' and match_id = test.id('match_owed')
                  and player_id in (test.id('Tara_Treasurer'), test.id('Amandeep'))), 0::bigint,
               'owed back: not the collector (he holds the money), not the captain who finalized');

-- 90 days, then gone. Deleting an account deletes its items.
update public.notifications set created_at = now() - interval '91 days' where player_id = test.id('Raj_Waived');
select test.eq(public.delete_old_notifications() >= 1, true, 'clean-up ran');
select test.eq((select count(*) from public.notifications where player_id = test.id('Raj_Waived')), 0::bigint, '90 days: gone');
select test.eq((select count(*) from public.notifications where player_id = test.id('Pia_Player')) > 0, true, 'newer ones stay');
update public.profiles set deleted_at = now() where id = test.id('Tara_Treasurer');
select test.eq((select count(*) from public.notifications where player_id = test.id('Tara_Treasurer')), 0::bigint,
               'deleted account: items gone');

\echo 'notifications_test.sql: all checks passed'
