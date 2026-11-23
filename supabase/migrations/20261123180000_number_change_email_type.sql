-- =============================================================================
-- Fix (seen on Beta, 23 Nov): "Email me the link" failed with "Structure of
-- query does not match function result type". Supabase keeps emails as
-- varchar(255), and request_number_change promised text: cast it.
-- =============================================================================

create or replace function public.request_number_change(p_new_phone text, p_key text)
returns table (token text, email text, first_name text, target text)
language plpgsql security definer set search_path = public as $$
declare
  v_auth uuid := auth.uid();
  v_me uuid := public.me();
  v_phone text;
  v_email jsonb;
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  s public.login_security;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if v_me is null then perform public.deny('Please sign in first'); end if;
  if (select deletion_requested_at is not null from public.profiles where id = v_me) then
    raise exception 'Your account is waiting to be deleted. Cancel that first, then change your number';
  end if;
  v_email := public.email_state(v_auth);
  if v_email ->> 'state' = 'none' then raise exception 'Add & verify your email first'; end if;
  if v_email ->> 'state' = 'unverified' then raise exception 'Confirm your email first: tap the link we sent you'; end if;
  if (v_email ->> 'trusted_from')::timestamptz > now() then
    raise exception 'Your email can be used for this from %',
      to_char((v_email ->> 'trusted_from')::timestamptz at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI am');
  end if;
  select * into s from public.login_security where auth_user_id = v_auth;
  if s.phone_changed_at > now() - interval '7 days' then
    raise exception 'You can change your number again from %',
      to_char((s.phone_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY');
  end if;
  if (select count(*) from public.contact_change_requests where auth_user_id = v_auth and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many tries today. Please try again tomorrow';
  end if;
  v_phone := public.normalize_phone(p_new_phone);
  perform public.check_new_number(v_auth, v_phone);
  -- A login that asked for a code for this number but never finished signing in
  -- would block the change in Supabase: clear it.
  delete from auth.users u where u.phone = v_phone and u.id <> v_auth
     and u.phone_confirmed_at is null and u.email_confirmed_at is null
     and not exists (select 1 from public.profiles where auth_user_id = u.id);

  update public.contact_change_requests set cancelled_at = now()
   where auth_user_id = v_auth and used_at is null and cancelled_at is null;
  insert into public.contact_change_requests (auth_user_id, kind, target, token_hash)
  values (v_auth, 'phone', v_phone, encode(extensions.digest(v_token, 'sha256'), 'hex'));
  return query
    select v_token, u.email::text, split_part(btrim(p.full_name), ' ', 1), v_phone
    from auth.users u join public.profiles p on p.auth_user_id = u.id where u.id = v_auth;
end;
$$;
