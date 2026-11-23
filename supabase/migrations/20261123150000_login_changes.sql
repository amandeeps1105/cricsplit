-- =============================================================================
-- G2-G4. Account safety: email and login number changes (owner agreed 23 Nov 2026)
--
-- A change is confirmed by the OTHER channel as well as the new one, so someone
-- holding only an unlocked phone (which also has its WhatsApp), or only an inbox,
-- can't take an account. The rules are in triggers on Supabase's own login table
-- (auth.users), so they hold even when Supabase is called directly.
--
-- G2 Email
--  * Adding or changing an email needs a fresh WhatsApp code (or login) in the
--    last 10 minutes. Changing one also needs the links to the old and new
--    addresses (Supabase's "secure email change", already on).
--  * An email verified by a link from now on is "trusted" (usable for a number
--    change) 7 days after it's verified. Google emails, and emails verified
--    before this, are trusted at once (decided).
--  * A pending email can be cancelled.
-- G3 Number change
--  * Needs a trusted, verified email: we email a link to it (only the server can
--    make one), then a WhatsApp code goes to the NEW number. The old number isn't
--    needed (a lost SIM is fine).
--  * No code is sent, and the change can't complete, unless the link for that
--    exact number was tapped in the last 15 minutes.
--  * Which new numbers are allowed: see check_new_number().
--  * The profile always follows the login number (fixes the old bug where it
--    stayed on the old number).
--  * Sign-ups (and number changes) onto a former number only bring the old
--    record back after a "Give up"; a clean delete's history is restored only by
--    the admin on request (decided 23 Nov; replaces A.3 for clean deletions).
-- G4 After any change
--  * Notices to the old and new number and email (WhatsApp + email).
--  * Every other login is signed out.
--  * One change of each kind per 7 days.
--  * The old number is held for 7 days: no sign-up and no change onto it.
--  * The admin can undo a change within 7 days (logged in Activity).
-- =============================================================================

-- Our own record of each login's email trust and last changes. -------------------
create table public.login_security (
  auth_user_id      uuid primary key references auth.users (id) on delete cascade,
  email_verified_at timestamptz,
  email_trusted_at  timestamptz,
  email_changed_at  timestamptz,
  phone_changed_at  timestamptz
);
alter table public.login_security enable row level security;  -- no policies: read through functions
revoke all on public.login_security from anon, authenticated;

-- Verified before this change (by Google or by link): trusted now (decided).
insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at)
select id, email_confirmed_at, now() from auth.users
where email_confirmed_at is not null and nullif(email, '') is not null
on conflict (auth_user_id) do nothing;

-- A number change waiting for its email link. Only a hash of the link's token is kept.
create table public.contact_change_requests (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('phone')),
  target       text not null,
  token_hash   text not null unique,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '1 hour',
  confirmed_at timestamptz,
  used_at      timestamptz,
  cancelled_at timestamptz
);
create index on public.contact_change_requests (auth_user_id, created_at desc);
alter table public.contact_change_requests enable row level security;
revoke all on public.contact_change_requests from anon, authenticated;

-- Numbers just moved off an account: held for 7 days (fingerprint only).
create table public.held_numbers (
  fingerprint text primary key,
  until       timestamptz not null
);
alter table public.held_numbers enable row level security;
revoke all on public.held_numbers from anon, authenticated;

-- Each completed change, for the admin's undo (7 days). The old and new values are
-- encrypted and wiped after 7 days.
create table public.contact_changes (
  id           bigserial primary key,
  auth_user_id uuid references auth.users (id) on delete cascade,
  profile_id   uuid references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('phone', 'email')),
  old_enc      bytea,
  new_enc      bytea,
  changed_at   timestamptz not null default now(),
  undone_at    timestamptz,
  undone_by    uuid references public.profiles (id) on delete set null
);
create index on public.contact_changes (changed_at desc);
alter table public.contact_changes enable row level security;
revoke all on public.contact_changes from anon, authenticated;

-- Notices for number and email changes go to more than one place.
alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added'));
alter table public.account_notices add column phones text[], add column emails text[];

-- CricSplit's own WhatsApp number can't be anyone's login.
create function public.cricsplit_number() returns text language sql immutable as $$ select '919205701105' $$;

-- Is this a number change being undone by the admin? (Skips the guards.)
create function public.admin_undoing() returns boolean language sql stable as $$
  select coalesce(current_setting('cricsplit.admin_undo', true), '') = 'on'
$$;

-- -----------------------------------------------------------------------------
-- Which new numbers are allowed (G3 table). Raises a friendly reason, or returns
-- the id of an empty captain-added placeholder to remove (null if none).
-- -----------------------------------------------------------------------------
create function public.check_new_number(p_auth uuid, p_phone text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_current text;
  p public.profiles;
begin
  select nullif(phone, '') into v_current from auth.users where id = p_auth;
  if v_phone = v_current then raise exception 'That''s already your number'; end if;
  if v_phone = public.cricsplit_number() then raise exception 'This number can''t be used'; end if;
  -- Another login (one that finished signing in, or is linked to a player).
  if exists (select 1 from auth.users u where u.phone = v_phone and u.id <> p_auth
             and (u.phone_confirmed_at is not null or u.email_confirmed_at is not null
                  or exists (select 1 from public.profiles where auth_user_id = u.id)))
     or exists (select 1 from public.held_numbers where fingerprint = public.phone_fingerprint(v_phone) and until > now()) then
    raise exception 'This number can''t be used';
  end if;
  select * into p from public.profiles where phone = v_phone;
  if not found then return null; end if;
  -- Another account (active, or waiting to be deleted). Never say whose.
  if p.auth_user_id is not null or p.deleted_at is not null then raise exception 'This number can''t be used'; end if;
  -- Captain-added, never logged in: fine if it's empty; otherwise the admin merges.
  if exists (select 1 from public.match_participants where player_id = p.id)
     or exists (select 1 from public.expense_shares where player_id = p.id)
     or exists (select 1 from public.expenses where paid_by = p.id)
     or exists (select 1 from public.payments where player_id = p.id)
     or exists (select 1 from public.money_transfers where p.id in (from_player, to_player))
     or exists (select 1 from public.match_adjustments where paid_by = p.id) then
    raise exception 'This number has team records. Contact us at hello@cricsplit.com and we''ll move them to your account';
  end if;
  return p.id;
end;
$$;

-- Email states for a login: none / unverified / verified (+ when it's trusted).
create function public.email_state(p_auth uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'state', case when u.email_confirmed_at is not null and nullif(u.email, '') is not null then 'verified'
                  when nullif(u.email_change, '') is not null or nullif(u.email, '') is not null then 'unverified'
                  else 'none' end,
    'email', case when u.email_confirmed_at is not null then public.mask_email(nullif(u.email, '')) end,
    'trusted_from', case when u.email_confirmed_at is not null and nullif(u.email, '') is not null
                         then coalesce(s.email_trusted_at, u.email_confirmed_at + interval '7 days') end
  )
  from auth.users u left join public.login_security s on s.auth_user_id = u.id
  where u.id = p_auth
$$;

-- -----------------------------------------------------------------------------
-- Guards on Supabase's login table
-- -----------------------------------------------------------------------------
create function public.guard_contact_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old_phone text := nullif(old.phone, '');
  v_new_phone text := nullif(new.phone, '');
  v_target text := nullif(regexp_replace(coalesce(new.phone_change, ''), '\D', '', 'g'), '');
  s public.login_security;
begin
  if public.admin_undoing() then return new; end if;
  select * into s from public.login_security where auth_user_id = new.id;

  -- G2: a new email (added or changed) needs a fresh WhatsApp code or login.
  if nullif(new.email_change, '') is not null and new.email_change is distinct from old.email_change then
    if new.last_sign_in_at is null or new.last_sign_in_at <= now() - interval '10 minutes' then
      raise exception 'Confirm it''s you first: enter the code we send on WhatsApp' using errcode = '42501';
    end if;
    if s.email_changed_at > now() - interval '7 days' then
      raise exception 'You can change your email again from %',
        to_char((s.email_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY') using errcode = '42501';
    end if;
  end if;

  -- G3: asking for a code to a new number, on a login that already has a confirmed
  -- one, needs the email link for that exact number tapped in the last 15 minutes.
  if v_target is not null and new.phone_change is distinct from old.phone_change
     and v_old_phone is not null and old.phone_confirmed_at is not null then
    if not exists (select 1 from public.contact_change_requests
                   where auth_user_id = new.id and kind = 'phone' and target = v_target
                     and confirmed_at > now() - interval '15 minutes' and used_at is null and cancelled_at is null) then
      raise exception 'Tap the link we emailed you first, then ask for the code' using errcode = '42501';
    end if;
  end if;

  -- G3: the number change itself (the code was entered).
  if v_new_phone is distinct from v_old_phone and v_old_phone is not null and old.phone_confirmed_at is not null then
    if v_new_phone is null then raise exception 'A login number can''t be removed' using errcode = '42501'; end if;
    update public.contact_change_requests set used_at = now()
     where id = (select id from public.contact_change_requests
                 where auth_user_id = new.id and kind = 'phone' and target = v_new_phone
                   and confirmed_at > now() - interval '30 minutes' and used_at is null and cancelled_at is null
                 order by confirmed_at desc limit 1);
    if not found then
      raise exception 'Tap the link we emailed you first, then ask for the code' using errcode = '42501';
    end if;
    if s.phone_changed_at > now() - interval '7 days' then
      raise exception 'You can change your number again from %',
        to_char((s.phone_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY') using errcode = '42501';
    end if;
    perform public.check_new_number(new.id, v_new_phone);   -- first to confirm wins; raises otherwise
  end if;
  return new;
end;
$$;
create trigger guard_contact_change before update of phone, phone_change, email_change on auth.users
  for each row execute function public.guard_contact_change();

-- -----------------------------------------------------------------------------
-- After a number change (called from handle_auth_user)
-- -----------------------------------------------------------------------------
create function public.after_number_change(p_auth uuid, p_old text, p_new text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
  v_placeholder uuid;
  v_email text;
begin
  select id into v_me from public.profiles where auth_user_id = p_auth;
  if v_me is null then return; end if;

  -- An empty captain-added placeholder for the new number is removed (he joins no teams).
  select id into v_placeholder from public.profiles
   where phone = p_new and auth_user_id is null and deleted_at is null and id <> v_me;
  if v_placeholder is not null then
    delete from public.team_members where player_id = v_placeholder;
    delete from public.profiles where id = v_placeholder;
  end if;
  -- The profile always follows the login number.
  update public.profiles set phone = p_new, verified_at = coalesce(verified_at, now()) where id = v_me;

  -- A former number that left a "Give up" brings that record (Form and hold) back.
  perform public.restore_former(v_me, p_new);

  -- G4: hold the old number for 7 days, sign out every login, notices, log.
  insert into public.held_numbers (fingerprint, until) values (public.phone_fingerprint(p_old), now() + interval '7 days')
  on conflict (fingerprint) do update set until = excluded.until;
  insert into public.login_security (auth_user_id, phone_changed_at) values (p_auth, now())
  on conflict (auth_user_id) do update set phone_changed_at = now();
  insert into public.contact_changes (auth_user_id, profile_id, kind, old_enc, new_enc)
  values (p_auth, v_me, 'phone', extensions.pgp_sym_encrypt(p_old, public.upi_key()), extensions.pgp_sym_encrypt(p_new, public.upi_key()));
  delete from auth.sessions where user_id = p_auth
    and created_at < now() - interval '5 seconds';   -- not the one the code just opened
  select nullif(email, '') into v_email from auth.users where id = p_auth and email_confirmed_at is not null;
  insert into public.account_notices (player_id, kind, phones, emails)
  values (v_me, 'phone_changed', array[p_old, p_new], case when v_email is null then '{}' else array[v_email] end);
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, 'phone_changed', 'profiles', v_me, null);
end;
$$;

-- Sign-ups, logins and number changes keep each profile on its login number.
create or replace function public.handle_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone     text := nullif(new.phone, '');
  v_confirmed boolean := new.phone_confirmed_at is not null or new.email_confirmed_at is not null;
  v_current   uuid;
  v_claimable uuid;
  v_name      text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    'Player');
begin
  if not v_confirmed then return new; end if;
  if new.phone_confirmed_at is null then v_phone := null; end if;

  -- G3: a confirmed login number changed to another one.
  if tg_op = 'UPDATE' and v_phone is not null and nullif(old.phone, '') is not null
     and old.phone_confirmed_at is not null and v_phone <> old.phone then
    if public.admin_undoing() then
      update public.profiles set phone = v_phone where auth_user_id = new.id;
    else
      perform public.after_number_change(new.id, old.phone, v_phone);
    end if;
    return new;
  end if;

  select id into v_current from public.profiles where auth_user_id = new.id;
  if v_phone is not null then
    select id into v_claimable from public.profiles
    where phone = v_phone and auth_user_id is null;
  end if;

  if v_current is null then
    if v_claimable is not null then
      -- Claim the profile a captain created for this number.
      update public.profiles
         set auth_user_id = new.id, verified_at = now()
       where id = v_claimable;
    else
      insert into public.profiles (auth_user_id, full_name, phone, verified_at)
      values (new.id, v_name, v_phone, now())
      on conflict (phone) do nothing;
    end if;
    select id into v_current from public.profiles where auth_user_id = new.id;
    perform public.restore_former(v_current, v_phone);
    return new;
  end if;

  -- Existing login (e.g. a Google user) has just verified its first phone number.
  if v_phone is not null then
    if v_claimable is not null then
      -- Move the login onto the captain-created profile if the current one is
      -- still empty (no teams, no money). Otherwise leave both alone; an admin
      -- can merge them.
      if not exists (select 1 from public.team_members where player_id = v_current)
         and not exists (select 1 from public.payments where player_id = v_current)
         and not exists (select 1 from public.expenses where paid_by = v_current) then
        delete from public.profiles where id = v_current;
        update public.profiles
           set auth_user_id = new.id, verified_at = now()
         where id = v_claimable;
        v_current := v_claimable;
      end if;
    else
      update public.profiles set phone = v_phone
       where id = v_current and (phone is null or phone <> v_phone)
         and not exists (select 1 from public.profiles where phone = v_phone);
    end if;
    perform public.restore_former(v_current, v_phone);
  end if;
  return new;
end;
$$;

-- Only a "Give up" brings a former number's record back automatically (decided 23 Nov).
create or replace function public.restore_former(p_profile uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v_former uuid;
begin
  if p_profile is null or p_phone is null then return; end if;
  select profile_id into v_former from public.former_numbers
   where fingerprint = public.phone_fingerprint(p_phone) and expires_at > now();
  if v_former is null or v_former = p_profile then return; end if;
  if not exists (select 1 from public.payments
                 where player_id = v_former and method = 'write_off' and direction = 'in'
                   and status = 'confirmed' and write_off_kind = 'give_up') then
    return;   -- a clean delete: the admin restores it if the player asks
  end if;
  begin
    perform public.merge_profiles(p_profile, v_former, 'restore_former_player');
    delete from public.former_numbers where profile_id = p_profile;
  exception when others then
    -- Never block a sign-up over this; the admin can merge by hand.
    raise warning 'Could not restore former player % into %: %', v_former, p_profile, sqlerrm;
  end;
end;
$$;

-- After an email is added or changed (its link tapped), or a Google login arrives.
create function public.after_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
  v_old text := case when tg_op = 'UPDATE' and old.email_confirmed_at is not null then nullif(old.email, '') end;
  v_new text := nullif(new.email, '');
  v_google boolean := coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
                      or coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google';
  v_phone text;
begin
  if new.email_confirmed_at is null or v_new is null then return new; end if;
  if tg_op = 'UPDATE' and v_new is not distinct from v_old then return new; end if;
  if public.admin_undoing() then
    insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at) values (new.id, now(), now())
    on conflict (auth_user_id) do update set email_verified_at = now(), email_trusted_at = now();
    return new;
  end if;

  -- Google vouches for its own emails; a link-verified one is trusted after 7 days.
  insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at, email_changed_at)
  values (new.id, now(), case when v_google and tg_op = 'INSERT' then now() else now() + interval '7 days' end,
          case when v_old is not null then now() end)   -- a first email isn't a change
  on conflict (auth_user_id) do update
    set email_verified_at = now(), email_trusted_at = excluded.email_trusted_at,
        email_changed_at = coalesce(excluded.email_changed_at, login_security.email_changed_at);
  if tg_op = 'INSERT' then return new; end if;

  -- G4: notices to the old and new email and the number, sign out every login, log.
  select id into v_me from public.profiles where auth_user_id = new.id;
  if v_me is null then return new; end if;
  v_phone := case when new.phone_confirmed_at is not null then nullif(new.phone, '') end;
  if v_old is not null then
    insert into public.contact_changes (auth_user_id, profile_id, kind, old_enc, new_enc)
    values (new.id, v_me, 'email', extensions.pgp_sym_encrypt(v_old, public.upi_key()), extensions.pgp_sym_encrypt(v_new, public.upi_key()));
  end if;
  delete from auth.sessions where user_id = new.id
    and created_at < now() - interval '5 seconds';   -- not the one the link just opened
  insert into public.account_notices (player_id, kind, phones, emails)
  values (v_me, case when v_old is null then 'email_added' else 'email_changed' end,
          case when v_phone is null then '{}' else array[v_phone] end,
          array_remove(array[v_old, v_new], null));
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, case when v_old is null then 'email_added' else 'email_changed' end, 'profiles', v_me, null);
  return new;
end;
$$;
create trigger after_email_change after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.after_email_change();

-- A held number can't sign up for 7 days (whatever the sign-ups switch says).
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
begin
  if v_phone is not null and exists (select 1 from public.held_numbers
                                     where fingerprint = public.phone_fingerprint(v_phone) and until > now()) then
    raise exception 'This number can''t be used yet' using errcode = '42501';
  end if;
  if public.app_open('signups_open') then return new; end if;
  if v_phone is not null and (
       exists (select 1 from public.profiles where phone = v_phone and deleted_at is null)
    or exists (select 1 from public.former_numbers
               where fingerprint = public.phone_fingerprint(v_phone) and expires_at > now())) then
    return new;
  end if;
  raise exception 'New sign-ups are paused' using errcode = '42501';
end;
$$;

-- -----------------------------------------------------------------------------
-- Number change, step by step (the app's /profile/number screen)
-- -----------------------------------------------------------------------------
-- Where the player stands: email state, a change in progress, when the next one is allowed.
create function public.my_number_change() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_auth uuid := auth.uid();
  v_me uuid := public.me();
  r public.contact_change_requests;
  s public.login_security;
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  select * into s from public.login_security where auth_user_id = v_auth;
  select * into r from public.contact_change_requests
   where auth_user_id = v_auth and kind = 'phone' and used_at is null and cancelled_at is null
     and (expires_at > now() or confirmed_at > now() - interval '15 minutes')
   order by created_at desc limit 1;
  return jsonb_build_object(
    'email', public.email_state(v_auth),
    'deletion_pending', (select deletion_requested_at is not null from public.profiles where id = v_me),
    'next_allowed', case when s.phone_changed_at > now() - interval '7 days' then s.phone_changed_at + interval '7 days' end,
    'request', case when r.id is null then null else jsonb_build_object(
      'target', r.target, 'confirmed', r.confirmed_at is not null,
      'code_until', r.confirmed_at + interval '15 minutes', 'link_until', r.expires_at) end
  );
end;
$$;

-- Starts a change: checks everything, then returns a one-time token for the
-- email link. Only the server can call it (it holds the key), so nobody can make
-- the link without receiving the email.
create function public.request_number_change(p_new_phone text, p_key text)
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
    select v_token, u.email, split_part(btrim(p.full_name), ' ', 1), v_phone
    from auth.users u join public.profiles p on p.auth_user_id = u.id where u.id = v_auth;
end;
$$;

-- The email link: anyone holding the token (from the email) can confirm it.
create function public.confirm_contact_change(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.contact_change_requests;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return 'invalid'; end if;
  select * into r from public.contact_change_requests
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or r.cancelled_at is not null then return 'invalid'; end if;
  if r.used_at is not null then return 'used'; end if;
  if r.confirmed_at is not null then return 'confirmed'; end if;
  if r.expires_at <= now() then return 'expired'; end if;
  update public.contact_change_requests set confirmed_at = now() where id = r.id;
  return 'confirmed';
end;
$$;

-- What the email link's page shows before the player presses Confirm (mail
-- scanners open links by themselves, so opening it confirms nothing).
create function public.preview_contact_change(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.contact_change_requests;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into r from public.contact_change_requests where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or r.cancelled_at is not null then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object(
    'status', case when r.used_at is not null then 'used' when r.confirmed_at is not null then 'confirmed'
                   when r.expires_at <= now() then 'expired' else 'waiting' end,
    'target', public.mask_phone(r.target));
end;
$$;

create function public.cancel_number_change() returns void
language sql security definer set search_path = public as $$
  update public.contact_change_requests set cancelled_at = now()
   where auth_user_id = auth.uid() and used_at is null and cancelled_at is null;
$$;

-- For the WhatsApp code sender: may a code go to this new number? A login's first
-- number (e.g. a Google account) is always fine; a change needs the tapped link.
create function public.phone_code_allowed(p_user uuid, p_new_phone text, p_key text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_target text := regexp_replace(coalesce(p_new_phone, ''), '\D', '', 'g');
begin
  if not public.cron_key_ok(p_key) then return false; end if;
  if not exists (select 1 from auth.users where id = p_user and nullif(phone, '') is not null and phone_confirmed_at is not null) then
    return true;
  end if;
  return exists (select 1 from public.contact_change_requests
                 where auth_user_id = p_user and kind = 'phone' and target = v_target
                   and confirmed_at > now() - interval '15 minutes' and used_at is null and cancelled_at is null);
end;
$$;

-- G2: cancel an email that's waiting for its link.
create function public.cancel_email_change() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then perform public.deny('Please sign in first'); end if;
  update auth.users
     set email_change = '', email_change_token_new = '', email_change_token_current = '', email_change_confirm_status = 0
   where id = auth.uid();
end;
$$;

-- Profile: the email's trust date (only for the player himself).
create function public.my_email_trust() returns jsonb
language sql stable security definer set search_path = public as $$
  select public.email_state(auth.uid()) || jsonb_build_object(
    'fresh', public.recently_signed_in(),
    'next_allowed', (select s.email_changed_at + interval '7 days' from public.login_security s
                     where s.auth_user_id = auth.uid() and s.email_changed_at > now() - interval '7 days'))
$$;

-- -----------------------------------------------------------------------------
-- Notices: number and email changes go to the old and new places.
-- -----------------------------------------------------------------------------
drop function public.claim_account_notices(text);
create function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phones text[], emails text[])
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key); n record;
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  for n in
    select a.id, a.player_id, a.kind, a.created_at, a.phones, a.emails,
           split_part(btrim(p.full_name), ' ', 1) as first_name, p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null) as email
    from public.account_notices a join public.profiles p on p.id = a.player_id
    where a.claimed_at is null and (v_all or a.player_id = v_me)
    order by a.id
    for update of a skip locked
  loop
    -- The addresses are kept only until the notice is sent.
    update public.account_notices set claimed_at = now(), phones = null, emails = null where account_notices.id = n.id;
    id := n.id; player_id := n.player_id; kind := n.kind; created_at := n.created_at; first_name := n.first_name;
    phones := coalesce(n.phones, case when n.phone is null then '{}' else array[n.phone] end);
    emails := coalesce(n.emails, case when n.email is null then '{}' else array[n.email] end);
    return next;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin: recent login changes, and undo within 7 days
-- -----------------------------------------------------------------------------
create function public.admin_contact_changes()
returns table (id bigint, changed_at timestamptz, player_id uuid, player_name text, kind text,
               old_masked text, new_masked text, undone_at timestamptz, can_undo boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select c.id, c.changed_at, c.profile_id, coalesce(p.full_name, 'Former player'), c.kind,
           case c.kind when 'phone' then public.mask_phone(public.decrypt_upi(c.old_enc)) else public.mask_email(public.decrypt_upi(c.old_enc)) end,
           case c.kind when 'phone' then public.mask_phone(public.decrypt_upi(c.new_enc)) else public.mask_email(public.decrypt_upi(c.new_enc)) end,
           c.undone_at,
           c.undone_at is null and c.old_enc is not null and c.changed_at > now() - interval '7 days'
             and c.id = (select max(c2.id) from public.contact_changes c2 where c2.auth_user_id = c.auth_user_id and c2.kind = c.kind)
    from public.contact_changes c left join public.profiles p on p.id = c.profile_id
    where c.changed_at > now() - interval '30 days'
    order by c.changed_at desc;
end;
$$;

create function public.admin_undo_contact_change(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.contact_changes; v_old text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into c from public.contact_changes where id = p_id for update;
  if not found or c.undone_at is not null or c.old_enc is null or c.changed_at <= now() - interval '7 days' then
    raise exception 'This change can''t be undone any more';
  end if;
  if c.id <> (select max(id) from public.contact_changes where auth_user_id = c.auth_user_id and kind = c.kind) then
    raise exception 'Undo the newer change first';
  end if;
  v_old := public.decrypt_upi(c.old_enc);
  perform set_config('cricsplit.admin_undo', 'on', true);
  if c.kind = 'phone' then
    if exists (select 1 from auth.users where phone = v_old and id <> c.auth_user_id) then
      raise exception 'The old number is in use by another login now';
    end if;
    update auth.users set phone = v_old, phone_change = '', phone_confirmed_at = now() where id = c.auth_user_id;
    delete from public.held_numbers where fingerprint = public.phone_fingerprint(v_old);
    update public.login_security set phone_changed_at = null where auth_user_id = c.auth_user_id;
  else
    update auth.users
       set email = v_old, email_confirmed_at = now(), email_change = '', email_change_token_new = '',
           email_change_token_current = '', email_change_confirm_status = 0
     where id = c.auth_user_id;
    update public.login_security set email_changed_at = null where auth_user_id = c.auth_user_id;
  end if;
  perform set_config('cricsplit.admin_undo', '', true);
  delete from auth.sessions where user_id = c.auth_user_id;
  update public.contact_changes set undone_at = now(), undone_by = public.me() where id = c.id;
  perform public.admin_log(null, 'admin_undo_contact_change', 'profile', c.profile_id, jsonb_build_object('kind', c.kind));
end;
$$;

-- Nightly: wipe the old/new values after 7 days, forget held numbers and old requests.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-login-changes';
  perform cron.schedule('cricsplit-login-changes', '25 22 * * *', $job$
    update public.contact_changes set old_enc = null, new_enc = null
     where changed_at < now() - interval '7 days' and old_enc is not null;
    delete from public.held_numbers where until < now();
    delete from public.contact_change_requests where created_at < now() - interval '30 days';
  $job$);
exception when others then
  raise notice 'Login change clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- Permissions --------------------------------------------------------------------
revoke execute on function public.cricsplit_number() from public, anon, authenticated;
revoke execute on function public.admin_undoing() from public, anon, authenticated;
revoke execute on function public.check_new_number(uuid, text) from public, anon, authenticated;
revoke execute on function public.email_state(uuid) from public, anon, authenticated;
revoke execute on function public.guard_contact_change() from public, anon, authenticated;
revoke execute on function public.after_number_change(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.after_email_change() from public, anon, authenticated;
revoke execute on function public.my_number_change() from public, anon;
revoke execute on function public.request_number_change(text, text) from public, anon;
revoke execute on function public.confirm_contact_change(text) from public;
revoke execute on function public.preview_contact_change(text) from public;
revoke execute on function public.cancel_number_change() from public, anon;
revoke execute on function public.phone_code_allowed(uuid, text, text) from public;
revoke execute on function public.cancel_email_change() from public, anon;
revoke execute on function public.my_email_trust() from public, anon;
revoke execute on function public.claim_account_notices(text) from public;
revoke execute on function public.admin_contact_changes() from public, anon;
revoke execute on function public.admin_undo_contact_change(bigint) from public, anon;
grant execute on function public.my_number_change() to authenticated;
grant execute on function public.request_number_change(text, text) to authenticated;
grant execute on function public.confirm_contact_change(text) to anon, authenticated;
grant execute on function public.preview_contact_change(text) to anon, authenticated;
grant execute on function public.cancel_number_change() to authenticated;
grant execute on function public.phone_code_allowed(uuid, text, text) to anon, authenticated;
grant execute on function public.cancel_email_change() to authenticated;
grant execute on function public.my_email_trust() to authenticated;
grant execute on function public.claim_account_notices(text) to anon, authenticated;
grant execute on function public.admin_contact_changes() to authenticated;
grant execute on function public.admin_undo_contact_change(bigint) to authenticated;
