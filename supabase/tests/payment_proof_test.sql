-- Section T: payment screenshots (5 Dec 2026). Runs after treasurer_upi_test.sql (uses the test helpers).
\set QUIET on
set client_min_messages = warning;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9d00000-0000-0000-0000-000000000001', '919300930001', now(), now(), '{"full_name":"Proof Captain"}'),
  ('c9d00000-0000-0000-0000-000000000002', '919300930002', now(), now(), '{"full_name":"Proof Player"}'),
  ('c9d00000-0000-0000-0000-000000000003', '919300930003', now(), now(), '{"full_name":"Proof Mate"}'),
  ('c9d00000-0000-0000-0000-000000000004', '919300930004', now(), now(), '{"full_name":"Proof Rival"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9d00000-%';

-- Pretend the server uploaded a file: a one-off name, then the upload itself (as the player, like Storage does).
create function test.upload(p_key text, p_team uuid, p_hash text) returns text language plpgsql as $$
declare v text;
begin
  v := public.start_payment_proof(p_key, p_team, p_hash);
  insert into storage.objects (bucket_id, name) values ('payment-proofs', v);
  return v;
end $$;
grant execute on function test.upload(text, uuid, text) to authenticated;
create function test.hash(p text) returns text language sql immutable security definer as $$ select encode(extensions.digest(p, 'sha256'), 'hex') $$;
grant execute on function test.hash(text) to authenticated, anon;
create function test.sees(p_path text) returns int language sql as $$
  select count(*)::int from storage.objects where bucket_id = 'payment-proofs' and name = p_path $$;
grant execute on function test.sees(text) to authenticated, anon;

set role authenticated;
select test.login('c9d00000-0000-0000-0000-000000000001');
select public.update_my_profile('Proof Captain', 'proofcap@okaxis');
insert into test.ids select 'team_pf', public.create_team('Proof XI');
select public.add_player(test.id('team_pf'), 'Proof Player', '9300930002');
select public.add_player(test.id('team_pf'), 'Proof Mate', '9300930003');
select test.login('c9d00000-0000-0000-0000-000000000004');
insert into test.ids select 'team_pf_rival', public.create_team('Other Proof XI');

-- Only the server (with the key) gets a file name; players can't upload anything else.
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.start_payment_proof('wrong', %L, %L)$q$, test.id('team_pf'), test.hash('a')), 'not allowed');
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, 'abc')$q$, :'server_key', test.id('team_pf')), 'PNG or JPG');
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L)$q$, :'server_key', test.id('team_pf_rival'), test.hash('a')),
  'not in this team');
select test.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('payment-proofs', %L)$q$,
  test.id('team_pf') || '/' || test.id('Proof_Player') || '/mine.jpg'), 'row-level security');
create temp table t_paths (name text primary key, path text);
grant all on t_paths to authenticated, anon;
insert into t_paths select 'p1', public.start_payment_proof(:'server_key', test.id('team_pf'), test.hash('shot 1'));
-- His teammate can't upload into his name.
select test.login('c9d00000-0000-0000-0000-000000000003');
select test.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('payment-proofs', %L)$q$,
  (select path from t_paths where name = 'p1')), 'row-level security');
-- Not uploaded yet: can't be attached.
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', null, %L)$q$, test.id('team_pf'),
  (select path from t_paths where name = 'p1')), 'didn''t finish uploading');
insert into storage.objects (bucket_id, name) values ('payment-proofs', (select path from t_paths where name = 'p1'));
select test.eq((select path from t_paths where name = 'p1') ~ ('^' || test.id('team_pf') || '/' || test.id('Proof_Player') || '/[0-9a-f]{32}\.jpg$'),
  true, 'proof: file name is team/player/random.jpg');

-- Rule 1: UPI needs a screenshot or a UTR; screenshot only is fine.
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', null, null)$q$, test.id('team_pf')),
  'Add your payment screenshot, or the UTR');
-- His teammate can't attach his file.
select test.login('c9d00000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', null, %L)$q$, test.id('team_pf'),
  (select path from t_paths where name = 'p1')), 'can''t be used');
select test.login('c9d00000-0000-0000-0000-000000000002');
insert into test.ids select 'pay_pf', public.claim_payment(test.id('team_pf'), 30000, 'upi', 'gpay', null, (select path from t_paths where name = 'p1'));
-- Not twice.
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', null, %L)$q$, test.id('team_pf'),
  (select path from t_paths where name = 'p1')), 'can''t be used');
-- The same picture again (same hash): refused at once.
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L)$q$, :'server_key', test.id('team_pf'), test.hash('shot 1')),
  'already used for another payment');
-- Cash ignores a screenshot.
insert into t_paths select 'cash', test.upload(:'server_key', test.id('team_pf'), test.hash('cash shot'));
insert into test.ids select 'pay_cash', public.claim_payment(test.id('team_pf'), 1000, 'cash', null, null, (select path from t_paths where name = 'cash'));
-- Both a screenshot and a UTR: fine.
insert into t_paths select 'both', test.upload(:'server_key', test.id('team_pf'), test.hash('both shot'));
insert into test.ids select 'pay_both', public.claim_payment(test.id('team_pf'), 2000, 'upi', 'phonepe', '612399990001', (select path from t_paths where name = 'both'));
reset role;
select test.eq((select proof_path = (select path from t_paths where name = 'p1') and proof_hash = test.hash('shot 1') and proof_added_at is not null
                  from public.payments where id = test.id('pay_pf')), true, 'proof: attached to the payment');
select test.eq((select payment_id from public.payment_proof_files where path = (select path from t_paths where name = 'p1')), test.id('pay_pf'),
  'proof: file knows its payment');
select test.eq((select proof_path from public.payments where id = test.id('pay_cash')), null::text, 'proof: cash ignores it');
select test.eq((select utr is not null and proof_path is not null from public.payments where id = test.id('pay_both')), true, 'proof: both');
select test.eq((select count(*)::int from public.notifications n join public.profiles pr on pr.id = n.player_id
                 where n.payment_id = test.id('pay_pf') and n.kind = 'payment_to_approve' and n.body like '%paid ₹300 to Proof XI (screenshot added)%'),
  1, 'proof: the collector''s bell says a screenshot was added');
set role authenticated;

-- Who sees it: the player and his captain; not a teammate, another team's captain, or anyone logged out.
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.eq(test.sees((select path from t_paths where name = 'p1')), 1, 'proof: the player sees his own');
select test.eq((select count(*)::int from public.payment_proof_paths(array[test.id('pay_pf')])), 1, 'proof: the player gets its name');
select test.login('c9d00000-0000-0000-0000-000000000001');
select test.eq(test.sees((select path from t_paths where name = 'p1')), 1, 'proof: the captain sees it');
select test.eq((select count(*)::int from public.payment_proof_paths(array[test.id('pay_pf')])), 1, 'proof: the captain gets its name');
select test.login('c9d00000-0000-0000-0000-000000000003');
select test.eq(test.sees((select path from t_paths where name = 'p1')), 0, 'proof: a teammate doesn''t');
select test.eq((select count(*)::int from public.payment_proof_paths(array[test.id('pay_pf')])), 0, 'proof: a teammate gets no name');
select test.login('c9d00000-0000-0000-0000-000000000004');
select test.eq(test.sees((select path from t_paths where name = 'p1')), 0, 'proof: another team''s captain doesn''t');
select test.login(test.id('auth_aman'));
select test.eq(test.sees((select path from t_paths where name = 'p1')), 0, 'proof: the admin doesn''t (no dispute)');
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.eq(test.sees((select path from t_paths where name = 'p1')), 0, 'proof: nobody logged out');
-- Logged out, nothing can be deleted that isn't marked.
delete from storage.objects where bucket_id = 'payment-proofs';
reset role;
select test.eq((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 3, 'proof: unmarked files can''t be deleted');
set role authenticated;

-- Changing it while In Review: his own only, the old file marked, at most 3 changes.
select test.login('c9d00000-0000-0000-0000-000000000003');
insert into t_paths select 'mate', test.upload(:'server_key', test.id('team_pf'), test.hash('mate shot'));
select test.expect_error(format($q$select public.replace_payment_proof(%L, %L)$q$, test.id('pay_pf'), (select path from t_paths where name = 'mate')),
  'your own payment');
select test.login('c9d00000-0000-0000-0000-000000000002');
insert into t_paths select 'p2', test.upload(:'server_key', test.id('team_pf'), test.hash('shot 2'));
select test.eq(public.replace_payment_proof(test.id('pay_pf'), (select path from t_paths where name = 'p2')),
  (select path from t_paths where name = 'p1'), 'replace: returns the old file');
select test.expect_error(format($q$select public.replace_payment_proof(%L, null)$q$, test.id('pay_pf')), 'Add your payment screenshot');
insert into t_paths select 'p3', test.upload(:'server_key', test.id('team_pf'), test.hash('shot 3'));
select public.replace_payment_proof(test.id('pay_pf'), (select path from t_paths where name = 'p3'));
insert into t_paths select 'p4', test.upload(:'server_key', test.id('team_pf'), test.hash('shot 4'));
select public.replace_payment_proof(test.id('pay_pf'), (select path from t_paths where name = 'p4'));
insert into t_paths select 'p5', test.upload(:'server_key', test.id('team_pf'), test.hash('shot 5'));
select test.expect_error(format($q$select public.replace_payment_proof(%L, %L)$q$, test.id('pay_pf'), (select path from t_paths where name = 'p5')),
  '3 times already');
-- The first picture can be used again now (its payment no longer has it)... but not a picture on another live payment.
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L)$q$, :'server_key', test.id('team_pf'), test.hash('shot 4')),
  'already used');
select test.eq(test.sees((select path from t_paths where name = 'p1')), 1, 'replace: the old file is only marked (deleted next)');
-- Removing an unattached upload on the Pay page: marked; now anyone may delete it, nothing else.
select public.discard_payment_proof((select path from t_paths where name = 'p5'));
delete from storage.objects where bucket_id = 'payment-proofs' and name in (select path from t_paths where name in ('p1', 'p5'));
select test.eq(test.sees((select path from t_paths where name = 'p5')), 0, 'remove: the file is gone');
reset role;
select test.eq((select proof_changes::text || ':' || (proof_path = (select path from t_paths where name = 'p4'))::text
                  from public.payments where id = test.id('pay_pf')), '3:true', 'replace: 3 changes, newest file');
select test.eq((select count(*)::int from storage.objects where name = (select path from t_paths where name = 'p1')), 0,
  'replace: old file deleted');
set role authenticated;

-- After approval: no more changes.
select test.login('c9d00000-0000-0000-0000-000000000001');
select public.confirm_payment(test.id('pay_pf'));
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.replace_payment_proof(%L, %L)$q$, test.id('pay_pf'),
  (select path from t_paths where name = 'p5')), 'In Review');

-- A dispute that lets the admin see it: logged, the player and captain told. Without the tick: no.
insert into test.ids select 'disp_pf', public.raise_report('payment', test.id('pay_pf'), 'paid_not_counted', null, true);
insert into test.ids select 'disp_both', public.raise_report('payment', test.id('pay_both'), 'wrong_amount', null, false);
select test.eq(public.payment_has_proof(test.id('pay_pf')), true, 'dispute: the form offers the tick box');
select test.eq(public.payment_has_proof(test.id('pay_cash')), false, 'dispute: no tick box without a screenshot');
select test.login(test.id('auth_aman'));
select test.eq((select proof_shared from public.admin_reports('open') where id = test.id('disp_pf')), true, 'dispute: shared');
select test.eq((select proof_shared from public.admin_reports('open') where id = test.id('disp_both')), false, 'dispute: not shared');
select test.expect_error(format($q$select public.admin_view_payment_proof(%L)$q$, test.id('disp_both')), 'wasn''t shared');
select test.eq(test.sees((select path from t_paths where name = 'p4')), 0, 'dispute: admin can''t open it before the logged view');
select test.eq(public.admin_view_payment_proof(test.id('disp_pf')), (select path from t_paths where name = 'p4'), 'dispute: admin view');
select test.eq(test.sees((select path from t_paths where name = 'p4')), 1, 'dispute: admin sees it for 5 minutes');
select test.eq((select proof_views from public.admin_reports('open') where id = test.id('disp_pf')), 1, 'dispute: the view is counted');
reset role;
select test.eq((select count(*)::int from public.notifications where kind = 'proof_viewed' and payment_id = test.id('pay_pf')
                 and player_id in (test.id('Proof_Player'), test.id('Proof_Captain'))), 2, 'dispute: player and captain told');
select test.eq((select count(*)::int from public.payment_proof_views where report_id = test.id('disp_pf')), 1, 'dispute: view logged');
select test.eq((select count(*)::int from public.audit_log where action = 'admin_view_proof' and entity_id = test.id('pay_pf')), 1,
  'dispute: in the admin log');
set role authenticated;
-- Only the admin.
select test.login('c9d00000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.admin_view_payment_proof(%L)$q$, test.id('disp_pf')), 'admins only');

-- Clean-up: 30 days after approval, never while a dispute is open; marked and unattached files too.
reset role;
update public.payments set confirmed_at = now() - interval '31 days' where id = test.id('pay_pf');
update public.payment_proof_files set created_at = now() - interval '2 days' where path = (select path from t_paths where name = 'mate');
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.expect_error($q$select public.cron_payment_proofs_due('wrong')$q$, 'not allowed');
create temp table t_due as select public.cron_payment_proofs_due(:'server_key') as path;
select test.eq((select count(*)::int from t_due where path = (select path from t_paths where name = 'p4')), 0, 'clean-up: not while disputed');
select test.eq((select count(*)::int from t_due where path in (select path from t_paths where name in ('p2', 'p3', 'mate', 'cash'))), 3,
  'clean-up: changed and never-attached files (not today''s)');
reset role;
set role authenticated;
select test.login(test.id('auth_aman'));
select public.admin_set_report(test.id('disp_pf'), 'resolved', 'Checked with the captain');
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
insert into t_due select public.cron_payment_proofs_due(:'server_key');
select test.eq((select count(*)::int from t_due where path = (select path from t_paths where name = 'p4')), 1, 'clean-up: due once closed');
-- The Storage API deletes them (allowed because they're marked), then the run records it.
delete from storage.objects where bucket_id = 'payment-proofs' and name in (select path from t_due);
select public.cron_payment_proofs_deleted(:'server_key', (select array_agg(path) from t_due));
reset role;
select test.eq((select proof_deleted_at is not null from public.payments where id = test.id('pay_pf')), true, 'clean-up: payment says deleted');
select test.eq((select count(*)::int from public.payment_proof_files where path in (select path from t_due)), 0, 'clean-up: files forgotten');
select test.eq((select count(*)::int from storage.objects where bucket_id = 'payment-proofs' and name in (select path from t_paths where name in ('both', 'cash'))),
  2, 'clean-up: others kept');
set role authenticated;
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.eq((select count(*)::int from public.payment_proof_paths(array[test.id('pay_pf')])), 0, 'clean-up: no name after deletion');
reset role;

-- Section T2 (5 Dec): the captain/treasurer records a payment with the player's screenshot.
set role authenticated;
select test.login('c9d00000-0000-0000-0000-000000000003');   -- a player can't upload for a teammate
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L, %L)$q$, :'server_key', test.id('team_pf'),
  test.hash('rec 0'), test.id('Proof_Player')), 'only the captain or treasurer');
select test.login('c9d00000-0000-0000-0000-000000000004');   -- nor another team's captain
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L, %L)$q$, :'server_key', test.id('team_pf'),
  test.hash('rec 0'), test.id('Proof_Player')), 'only the captain or treasurer');
select test.login('c9d00000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L, %L)$q$, :'server_key', test.id('team_pf'),
  test.hash('rec 0'), test.id('Proof_Rival')), 'not in this team');
reset role;
create function test.upload_for(p_key text, p_team uuid, p_hash text, p_player uuid) returns text language plpgsql as $$
declare v text;
begin
  v := public.start_payment_proof(p_key, p_team, p_hash, p_player);
  insert into storage.objects (bucket_id, name) values ('payment-proofs', v);
  return v;
end $$;
grant execute on function test.upload_for(text, uuid, text, uuid) to authenticated;
set role authenticated;
select test.login('c9d00000-0000-0000-0000-000000000001');
insert into t_paths select 'rec', test.upload_for(:'server_key', test.id('team_pf'), test.hash('rec 1'), test.id('Proof_Mate'));
select test.eq((select path from t_paths where name = 'rec') like (test.id('team_pf') || '/' || test.id('Proof_Mate') || '/%'), true,
  'record: the file is filed under the player');
-- The player can't attach the captain's upload as his own claim.
select test.login('c9d00000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select public.claim_payment(%L, 30000, 'upi', 'gpay', null, %L)$q$, test.id('team_pf'),
  (select path from t_paths where name = 'rec')), 'can''t be used');
select test.eq(test.sees((select path from t_paths where name = 'rec')), 0, 'record: the player doesn''t see it before it''s recorded');
select test.login('c9d00000-0000-0000-0000-000000000001');
select test.eq(test.sees((select path from t_paths where name = 'rec')), 1, 'record: the uploader sees his fresh upload');
-- Cash ignores it; UPI attaches it, approved at once.
insert into test.ids select 'rec_pay', public.record_payment(test.id('team_pf'), test.id('Proof_Mate'), 30000, 'in', 'upi', now(), null,
  (select path from t_paths where name = 'rec'));
select test.expect_error(format($q$select public.record_payment(%L, %L, 30000, 'in', 'upi', now(), null, %L)$q$, test.id('team_pf'),
  test.id('Proof_Mate'), (select path from t_paths where name = 'rec')), 'can''t be used');
-- The same picture again (the player submitting what he sent on WhatsApp): refused.
select test.expect_error(format($q$select public.start_payment_proof(%L, %L, %L, %L)$q$, :'server_key', test.id('team_pf'),
  test.hash('rec 1'), test.id('Proof_Mate')), 'already used');
-- Pay players back (money out) can carry one too.
insert into t_paths select 'back', test.upload_for(:'server_key', test.id('team_pf'), test.hash('back 1'), test.id('Proof_Player'));
insert into test.ids select 'back_pay', public.record_payment(test.id('team_pf'), test.id('Proof_Player'), 5000, 'out', 'upi', now(), null,
  (select path from t_paths where name = 'back'));
insert into t_paths select 'rec_cash', test.upload_for(:'server_key', test.id('team_pf'), test.hash('rec cash'), test.id('Proof_Mate'));
insert into test.ids select 'rec_cash_pay', public.record_payment(test.id('team_pf'), test.id('Proof_Mate'), 1000, 'in', 'cash', now(), null,
  (select path from t_paths where name = 'rec_cash'));
reset role;
select test.eq((select status::text || ':' || (proof_path = (select path from t_paths where name = 'rec'))::text || ':' || (confirmed_at is not null)::text
                  from public.payments where id = test.id('rec_pay')), 'confirmed:true:true', 'record: attached and approved');
select test.eq((select proof_path is not null from public.payments where id = test.id('back_pay')), true, 'record: pay back has it');
select test.eq((select proof_path from public.payments where id = test.id('rec_cash_pay')), null::text, 'record: cash ignores it');
select test.eq((select uploaded_by from public.payment_proof_files where path = (select path from t_paths where name = 'rec')),
  test.id('Proof_Captain'), 'record: the file knows who uploaded it');
set role authenticated;
-- Seen by that player and the captain; not by a teammate.
select test.login('c9d00000-0000-0000-0000-000000000003');
select test.eq(test.sees((select path from t_paths where name = 'rec')), 1, 'record: the player sees it once recorded');
select test.eq(test.sees((select path from t_paths where name = 'back')), 0, 'record: not another player''s pay back');
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.eq(test.sees((select path from t_paths where name = 'back')), 1, 'record: the player sees his pay back screenshot');
select test.eq(test.sees((select path from t_paths where name = 'rec')), 0, 'record: a teammate doesn''t');
reset role;

-- Match screen: the screenshots of the approved payments that paid a match.
set role authenticated;
select test.login('c9d00000-0000-0000-0000-000000000001');
insert into test.ids select 'pf_match', public.create_match(test.id('team_pf'), current_date, 'Proof FC', 'Proof Ground',
  array[test.id('Proof_Captain'), test.id('Proof_Mate'), test.id('Proof_Player')]);
select public.save_expense(null, test.id('pf_match'), 90000, 'ground', null, test.id('Proof_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('pf_match'));
select test.eq((select count(*)::int from public.match_proofs(test.id('pf_match')) where player_id = test.id('Proof_Mate') and payment_id = test.id('rec_pay')),
  1, 'match: the captain sees the screenshot behind Mate''s payment');
select test.login('c9d00000-0000-0000-0000-000000000003');
select test.eq((select count(*)::int from public.match_proofs(test.id('pf_match')) where payment_id = test.id('rec_pay')), 1, 'match: the player sees his own');
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.eq((select count(*)::int from public.match_proofs(test.id('pf_match')) where player_id = test.id('Proof_Mate')), 0,
  'match: a teammate doesn''t see Mate''s');
reset role;

-- Section T3: what each player still owes per match (Record a payment → For which match?).
set role authenticated;
select test.login('c9d00000-0000-0000-0000-000000000001');
-- (Player's earlier payments and the pay back leave him ₹50 short on this match.)
select test.eq((select left_paise::text || ':' || ord || ':' || amt from public.team_open_dues(test.id('team_pf'))
                 where player_id = test.id('Proof_Player') and match_id = test.id('pf_match')), '5000:1:30000', 'open dues: what Player still owes for the match');
select test.eq((select count(*)::int from public.team_open_dues(test.id('team_pf')) where player_id = test.id('Proof_Mate')), 0,
  'open dues: Mate has paid for it');
select test.eq((select count(*)::int from public.team_open_dues(test.id('team_pf')) where player_id = test.id('Proof_Captain')), 0,
  'open dues: never the collector');
select test.login('c9d00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select * from public.team_open_dues(%L)$q$, test.id('team_pf')), 'only the captain or treasurer');
reset role;

\echo 'payment_proof_test.sql: all checks passed'
