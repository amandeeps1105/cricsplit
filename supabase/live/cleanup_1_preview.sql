-- CricSplit LIVE clean-out, step 1 of 2: LOOK ONLY (changes nothing).
-- Run this in the LIVE project's SQL Editor and read the result before step 2.

select 'You (kept)' as what, string_agg(p.full_name || ' (' || coalesce(u.phone, u.email, 'no login') || ')', ', ') as details
  from public.profiles p left join auth.users u on u.id = p.auth_user_id where p.is_admin
union all select 'Admins found (must be 1)', count(*)::text from public.profiles where is_admin
union all select 'Teams to delete', count(*)::text || ': ' || coalesce(string_agg(name, ', ' order by name), '') from public.teams
union all select 'Matches to delete', count(*)::text from public.matches
union all select 'Costs to delete', count(*)::text from public.expenses
union all select 'Payments to delete', count(*)::text from public.payments
union all select 'Hand-overs to delete', count(*)::text from public.money_transfers
union all select 'Other players to delete', count(*)::text from public.profiles where not is_admin
union all select 'Other logins to delete', count(*)::text from auth.users
  where id not in (select auth_user_id from public.profiles where is_admin and auth_user_id is not null)
union all select 'Activity log entries to clear', count(*)::text from public.audit_log;
