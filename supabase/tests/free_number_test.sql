-- Admin frees a deleted number before its 30 days are up (owner, 1 Jan 2027).
\set QUIET on
set client_min_messages = warning;
reset role;
insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('c9000000-0000-0000-0000-000000000001', '919306600001', now(), '{"full_name":"Try Again"}');
insert into test.ids select 'Try_Again', id from public.profiles where auth_user_id = 'c9000000-0000-0000-0000-000000000001';

set role authenticated;
-- Nobody but the admin, and never a visitor.
select test.login('c9000000-0000-0000-0000-000000000001');
select test.expect_error($q$select public.admin_free_number('9306600001')$q$, 'admins only');
reset role;
select test.eq(has_function_privilege('anon', 'public.admin_free_number(text)', 'execute'), false, 'visitors can''t call it');

set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq(public.admin_free_number('9306600001'), 'not_held', 'nothing to free yet');
select test.expect_error($q$select public.admin_free_number('12345')$q$, 'valid mobile number');

-- Deleted, refused, freed, signs up, deleted again, freed again: as often as testing needs.
do $$
declare v_id uuid := test.id('Try_Again');
begin
  for i in 1..3 loop
    perform test.eq(public.admin_request_deletion(v_id), 'deleted', 'deleted by the admin, round ' || i);
    reset role;
    perform test.expect_error($q$insert into auth.users (phone) values ('919306600001')$q$, 'can''t be used yet');
    set role authenticated;
    perform test.eq(public.admin_free_number(case i when 1 then '93066 00001' when 2 then '+91 9306600001' else '9306600001' end), 'freed', 'freed, round ' || i);
    perform test.eq(public.admin_free_number('9306600001'), 'not_held', 'only once');
    reset role;
    insert into auth.users (phone, phone_confirmed_at) values ('919306600001', now());
    select id into v_id from public.profiles where phone = '919306600001' and deleted_at is null;
    -- now() stands still inside one transaction: move this round's deletion back, as time would.
    update public.number_deletions set deleted_at = deleted_at - interval '1 hour' where fingerprint = public.phone_fingerprint('919306600001');
    set role authenticated;
  end loop;
end $$;
reset role;
select test.eq((select count(*) from public.audit_log where action = 'admin_free_number'), 3::bigint, 'each one is logged');
select test.eq((select count(*) from public.audit_log where action = 'admin_free_number' and details::text like '%9306600001%'), 0::bigint, 'without the number');

-- A number someone changed away from stays held (its 7 days protect the undo), even if it was also deleted lately.
insert into public.held_numbers (fingerprint, until) values (public.phone_fingerprint('919306600001'), now() + interval '7 days');
set role authenticated;
select test.eq(public.admin_free_number('9306600001'), 'changed', 'a changed number is not freed');
reset role;
-- A banned number stays banned.
update public.held_numbers set until = 'infinity' where fingerprint = public.phone_fingerprint('919306600001');
set role authenticated;
select test.eq(public.admin_free_number('9306600001'), 'banned', 'a banned number is not freed');
reset role;
select test.eq((select until from public.held_numbers where fingerprint = public.phone_fingerprint('919306600001')), 'infinity'::timestamptz, 'still held');
