-- The same payment used twice: warnings for the captain and treasurer (2 Jan 2027). Runs after payment_proof_test.sql's helpers.
\set QUIET on
set client_min_messages = warning;
reset role;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9d20000-0000-0000-0000-000000000001', '919300932001', now(), now(), '{"full_name":"Doubt Captain"}'),
  ('c9d20000-0000-0000-0000-000000000002', '919300932002', now(), now(), '{"full_name":"Doubt Ammy"}'),
  ('c9d20000-0000-0000-0000-000000000003', '919300932003', now(), now(), '{"full_name":"Doubt Five"}'),
  ('c9d20000-0000-0000-0000-000000000004', '919300932004', now(), now(), '{"full_name":"Doubt Rival"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9d20000-%';
create temp table t_d (name text primary key, path text);
grant all on t_d to authenticated, anon;

set role authenticated;
select test.login('c9d20000-0000-0000-0000-000000000001');
insert into test.ids select 'team_dbt', public.create_team('Doubt XI');
select public.add_player(test.id('team_dbt'), 'Doubt Ammy', '9300932002');
select public.add_player(test.id('team_dbt'), 'Doubt Five', '9300932003');
select test.login('c9d20000-0000-0000-0000-000000000004');
insert into test.ids select 'team_dbt_rival', public.create_team('Doubt Rivals');

-- Ammy pays: a screenshot with a fingerprint, his code and his UTR.
select test.login('c9d20000-0000-0000-0000-000000000002');
insert into t_d select 'ammy', test.upload(:'server_key', test.id('team_dbt'), test.hash('doubt 1'));
select test.expect_error(format($q$select * from public.proof_looks('wrong', %L)$q$, (select path from t_d where name = 'ammy')), 'not allowed');
select test.expect_error(format($q$select public.note_proof('wrong', %L, '\x01', null, null)$q$, (select path from t_d where name = 'ammy')), 'not allowed');
select test.eq((select count(*)::int from public.proof_looks(:'server_key', (select path from t_d where name = 'ammy'))), 0, 'doubts: nothing to compare with yet');
select public.note_proof(:'server_key', (select path from t_d where name = 'ammy'), '\x0102', null, 'not a code');
reset role;
select test.eq((select seen_ref is null and look = '\x0102'::bytea from public.payment_proof_files where path = (select path from t_d where name = 'ammy')), true,
  'doubts: the fingerprint is kept, a made-up code isn''t');
set role authenticated;
select test.login('c9d20000-0000-0000-0000-000000000002');
insert into test.ids select 'dbt_ammy', public.claim_payment(test.id('team_dbt'), 100, 'upi', 'gpay', '712345678901', (select path from t_d where name = 'ammy'));
select test.expect_error(format($q$select * from public.review_doubts(%L)$q$, test.id('team_dbt')), 'only the captain or treasurer');
select test.expect_error(format($q$select * from public.record_doubts(%L, %L)$q$, test.id('team_dbt'), test.id('Doubt_Five')), 'only the captain or treasurer');
select test.expect_error(format($q$select * from public.payment_doubts(%L, %L, null, '712345678901', null)$q$, test.id('team_dbt'), test.id('Doubt_Five')), 'permission denied');
-- Attached: nobody can rewrite what was found.
select public.note_proof(:'server_key', (select path from t_d where name = 'ammy'), '\xff', null, null);
reset role;
select test.eq((select look = '\x0102'::bytea from public.payment_proof_files where path = (select path from t_d where name = 'ammy')), true, 'doubts: fixed once submitted');
create temp table t_ref as select pay_ref from public.payments where id = test.id('dbt_ammy');
grant select on t_ref to authenticated;

-- The captain records Five with the same picture from another phone.
set role authenticated;
select test.login('c9d20000-0000-0000-0000-000000000001');
select test.eq((select count(*)::int from public.review_doubts(test.id('team_dbt'))), 0, 'doubts: none for a first payment');
insert into t_d select 'five', test.upload_for(:'server_key', test.id('team_dbt'), test.hash('doubt 1, other phone'), test.id('Doubt_Five'));
select test.eq((select payment_id from public.proof_looks(:'server_key', (select path from t_d where name = 'five'))), test.id('dbt_ammy'), 'doubts: this team''s fingerprints');
select test.eq((select count(*)::int from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), (select path from t_d where name = 'five'), 'Google Pay')), 0, 'doubts: nothing noticed yet');
select public.note_proof(:'server_key', (select path from t_d where name = 'five'), '\x0103', test.id('dbt_ammy'), null);
select test.eq((select kind || ':' || full_name || ':' || amount_paise from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), (select path from t_d where name = 'five'), null)),
  'picture:Doubt Ammy:100', 'doubts: the picture');
select test.eq((select kind from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), null, 'GPay 712345678901')), 'utr', 'doubts: the UTR he typed');
select test.eq((select count(*)::int from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), null, 'Ref 97123456789012')), 0, 'doubts: part of a longer number isn''t a UTR');
-- All three at once: one line per payment, the surest first.
select public.note_proof(:'server_key', (select path from t_d where name = 'five'), '\x0103', test.id('dbt_ammy'), (select pay_ref from t_ref));
select test.eq((select string_agg(kind, ',') from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), (select path from t_d where name = 'five'), 'UTR 712345678901')), 'utr', 'doubts: one line per payment');
select test.eq((select string_agg(kind, ',') from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), (select path from t_d where name = 'five'), null)), 'ref', 'doubts: the code');
-- Warned, and still his decision.
insert into test.ids select 'dbt_five', public.record_payment(test.id('team_dbt'), test.id('Doubt_Five'), 100, 'in', 'upi', now(), 'GPay 812345678901', (select path from t_d where name = 'five'));

-- A player who uses a UTR the captain recorded earlier, and a code from a teammate's QR code.
select test.login('c9d20000-0000-0000-0000-000000000003');
insert into t_d select 'five 2', test.upload(:'server_key', test.id('team_dbt'), test.hash('doubt 3'));
reset role;
select public.pay_ref_for(test.id('team_dbt'), test.id('Doubt_Ammy')) as ammy_next, public.pay_ref_for(test.id('team_dbt'), test.id('Doubt_Five')) as five_next \gset
set role authenticated;
select test.login('c9d20000-0000-0000-0000-000000000003');
select public.note_proof(:'server_key', (select path from t_d where name = 'five 2'), '\x09', null, :'ammy_next');
insert into test.ids select 'dbt_five2', public.claim_payment(test.id('team_dbt'), 200, 'upi', 'gpay', '812345678901', (select path from t_d where name = 'five 2'));
select test.login('c9d20000-0000-0000-0000-000000000001');
select test.eq((select string_agg(kind || ':' || full_name, ',' order by kind) from public.review_doubts(test.id('team_dbt')) where payment_id = test.id('dbt_five2')),
  'ref_other:Doubt Ammy,utr:Doubt Five', 'doubts: shown in review');
-- His own code is never a doubt; neither is a payment marked not received.
insert into t_d select 'own', test.upload_for(:'server_key', test.id('team_dbt'), test.hash('doubt 4'), test.id('Doubt_Ammy'));
select public.note_proof(:'server_key', (select path from t_d where name = 'own'), '\x08', null, :'ammy_next');
select test.eq((select count(*)::int from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Ammy'), (select path from t_d where name = 'own'), null)), 0, 'doubts: his own code is fine');
reset role;
update public.payments set status = 'rejected', rejected_at = now() where id = test.id('dbt_ammy');
set role authenticated;
select test.login('c9d20000-0000-0000-0000-000000000001');
select test.eq((select count(*)::int from public.record_doubts(test.id('team_dbt'), test.id('Doubt_Five'), null, '712345678901')), 0, 'doubts: a payment not received doesn''t count');
-- Another team: refused, and never compared.
select test.login('c9d20000-0000-0000-0000-000000000004');
select test.expect_error(format($q$select * from public.review_doubts(%L)$q$, test.id('team_dbt')), 'only the captain or treasurer');
select test.expect_error(format($q$select * from public.proof_looks(%L, %L)$q$, :'server_key', (select path from t_d where name = 'own')), 'not allowed');
select test.eq((select count(*)::int from public.record_doubts(test.id('team_dbt_rival'), test.id('Doubt_Rival'), null, '812345678901')), 0, 'doubts: only his own team');
select test.expect_error('select look from public.payment_proof_files', 'permission denied');
reset role;
\echo 'payment_doubts_test.sql: all checks passed'
