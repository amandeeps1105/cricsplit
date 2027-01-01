-- Admin: free a deleted number before its 30 days are up (owner, 1 Jan 2027; needed for testing sign-ups).
-- The 30-day rule itself stays as it is for everyone. Only the admin can free a number, one at a time, and each is logged.
-- Never freed here: a banned number (lift the ban instead) and a number somebody just changed away from (held 7 days so
-- that change can be undone). The number's old record stays remembered, so its history comes back at the next sign-up.
begin;

create function public.admin_free_number(p_phone text) returns text
language plpgsql security definer set search_path = public as $$
declare v_phone text; v_fp text; v_until timestamptz;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  v_phone := public.normalize_phone(p_phone);
  v_fp := public.phone_fingerprint(v_phone);
  select until into v_until from public.held_numbers where fingerprint = v_fp for update;
  if v_until is null or v_until <= now() then return 'not_held'; end if;
  if v_until = 'infinity' then return 'banned'; end if;
  -- Only a hold that came from deleting an account ends exactly 30 days after that deletion.
  if not exists (select 1 from public.number_deletions
                 where fingerprint = v_fp and deleted_at + interval '30 days' = v_until) then
    return 'changed';
  end if;
  delete from public.held_numbers where fingerprint = v_fp;
  -- The log says it happened, never which number.
  perform public.admin_log(null, 'admin_free_number', 'profile',
    (select profile_id from public.former_numbers where fingerprint = v_fp), '{}'::jsonb);
  return 'freed';
end;
$$;
revoke execute on function public.admin_free_number(text) from public, anon;
grant execute on function public.admin_free_number(text) to authenticated;

commit;
