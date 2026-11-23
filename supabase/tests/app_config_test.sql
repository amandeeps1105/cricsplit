-- Mobile app versions (M1a.4): anyone reads app_config (even logged out), only the
-- admin changes it, and every change is logged. Runs after permissions_test.sql.
\set QUIET on
set client_min_messages = warning;

grant usage on schema test to anon;
grant execute on function test.eq(anyelement, anyelement, text), test.expect_error(text, text) to anon;

-- Logged out: the app can read both rows and ask whether it must update.
set role anon;
select test.eq((select count(*) from public.app_config), 2::bigint, 'app_config: anyone reads both platforms');
select test.eq((select min_supported_version from public.app_config where platform = 'android'), '0.0.0', 'app_config: starts at 0.0.0');
select test.eq(public.app_update_required('android', '1.0.0'), false, 'update: not needed at the start');
select test.eq(public.app_update_required('android', 'nonsense'), true, 'update: a garbled version must update');
select test.expect_error($q$update public.app_config set min_supported_version = '9.9.9'$q$, 'permission denied');
select test.expect_error($q$select public.admin_set_app_version('android', '1.0.0', '1.0.0', null, null)$q$, 'permission denied');
select test.expect_error($q$select updated_by from public.app_config$q$, 'permission denied');
reset role;

-- A player who isn't the admin can read but not change.
set role authenticated;
select test.login(test.id('auth_vikram'));
select test.eq((select count(*) from public.app_config), 2::bigint, 'app_config: players read it');
select test.expect_error($q$update public.app_config set min_supported_version = '9.9.9'$q$, 'permission denied');
select test.expect_error($q$select public.admin_set_app_version('android', '1.0.0', '1.0.0', null, null)$q$, 'Admins only');
reset role;

-- The admin (recently signed in) sets Android's versions.
update auth.users set last_sign_in_at = now() where id = test.id('auth_aman');
set role authenticated;
select test.login(test.id('auth_aman'));
select public.admin_set_app_version('android', '1.2.0', '1.10.0', '  A new   version is ready. ', 'https://expo.dev/artifacts/eas/abc.apk');
select test.expect_error($q$select public.admin_set_app_version('android', '2.0.0', '1.0.0', null, null)$q$, 'can''t be newer');
select test.expect_error($q$select public.admin_set_app_version('android', '1.0', '1.0.0', null, null)$q$, 'like 1.2.0');
select test.expect_error($q$select public.admin_set_app_version('android', '1.0.0', '1.0.0', null, 'http://x.example/app.apk')$q$, 'https://');
select test.expect_error($q$select public.admin_set_app_version('desktop', '1.0.0', '1.0.0', null, null)$q$, 'Android or iPhone');
reset role;

select test.eq((select update_message from public.app_config where platform = 'android'), 'A new version is ready.', 'message is cleaned');
select test.eq((select latest_version from public.app_config where platform = 'android'), '1.10.0', 'latest saved');
select test.eq((select min_supported_version from public.app_config where platform = 'ios'), '0.0.0', 'iPhone row untouched');
select test.eq(public.app_update_required('android', '1.1.9'), true, 'update: older than the minimum');
select test.eq(public.app_update_required('android', '1.2.0'), false, 'update: the minimum itself is fine');
select test.eq(public.app_update_required('android', '1.10.0'), false, 'update: compares numbers, not text (1.10 > 1.2)');
select test.eq(public.app_update_required('ios', '0.1.0'), false, 'update: per platform');
select test.eq((select count(*) from public.audit_log where action = 'admin_set_app_version'), 1::bigint, 'change logged in Activity');

-- Too long ago since the admin's last code: not allowed (same rule as every admin action).
update auth.users set last_sign_in_at = now() - interval '1 hour' where id = test.id('auth_aman');
set role authenticated;
select test.login(test.id('auth_aman'));
select test.expect_error($q$select public.admin_set_app_version('android', '1.0.0', '1.0.0', null, null)$q$, 'Admins only');
reset role;
update auth.users set last_sign_in_at = now() where id = test.id('auth_aman');

\echo 'app_config_test.sql: all checks passed'
