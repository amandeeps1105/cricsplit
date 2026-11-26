-- =============================================================================
-- Security round, group 2: account safety (owner, 26 Nov 2026; decisions in
-- docs/NEXT-BUILDS.md section S).
--
--  1. Phone numbers: Indian mobiles only (10 digits starting 6-9), no junk
--     (all one digit, 1234567890-style runs). Applies to adding players, editing
--     numbers, number changes and new sign-ups. Existing numbers are untouched.
--  2. "Not on WhatsApp": when WhatsApp says a number can't get messages (Meta
--     error 131026, straight away or later through the webhook), the player is
--     flagged; the captain sees it on Players, and team invites to that number
--     stop. Logging in (a WhatsApp code) clears it.
--  3. Adding players, per captain: 20 an hour, 30 a day; 50 current players per
--     team (the admin can raise it per team); 3 unreachable numbers in a day
--     pause adding for 24 hours.
--  4. Deleting an account: the number can't sign up again for 30 days, and a
--     number can be deleted at most twice in 12 months. Dues still have to be
--     settled first (as before), and a "Give up" still comes back.
--  5. Logins: one app login and one browser login at a time (the newest wins),
--     a bell + email alert for every new login on a new device, "Log out
--     everywhere", and a list of your logins.
--  6. A number unused for 6 months whose account has an email: the next login
--     also needs a code sent to that email before anything works (protects
--     players whose old SIM went to someone else).
--  7. The admin: an email code on every new login before admin powers work.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Which login this request comes from (Supabase puts session_id in every token).
-- -----------------------------------------------------------------------------
create function public.my_session_id() returns uuid
language sql stable set search_path = public as $$
  select nullif(coalesce(
    nullif(current_setting('request.jwt.claim.session_id', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::json ->> 'session_id'), '')::uuid
$$;
revoke execute on function public.my_session_id() from public, anon;
grant execute on function public.my_session_id() to authenticated;

-- A login that was ended (newer login, "Log out everywhere", number change) stops
-- working at once, not only when its token runs out.
create function public.session_live() returns boolean
language sql stable security definer set search_path = public as $$
  select case when s is null then true else exists (select 1 from auth.sessions where id = s) end
  from (select public.my_session_id() as s) x
$$;
revoke execute on function public.session_live() from public, anon, authenticated;

-- Emailed codes: "dormant" (number unused for 6 months; blocks the whole account
-- until passed) and "admin" (each admin login, per login).
create table public.email_checks (
  id              bigserial primary key,
  auth_user_id    uuid not null references auth.users (id) on delete cascade,
  session_id      uuid,
  reason          text not null check (reason in ('dormant', 'admin')),
  code_hash       text,
  code_expires_at timestamptz,
  attempts        int not null default 0,
  sends           int not null default 0,
  last_sent_at    timestamptz,
  created_at      timestamptz not null default now(),
  passed_at       timestamptz
);
create unique index email_checks_dormant_open on public.email_checks (auth_user_id) where reason = 'dormant' and passed_at is null;
create unique index email_checks_admin_session on public.email_checks (session_id) where reason = 'admin';
alter table public.email_checks enable row level security;   -- no policies: only through the functions below
revoke all on public.email_checks from anon, authenticated;

-- Everything a signed-in player does goes through me(): an ended login or an
-- unfinished email check means "not signed in".
create or replace function public.me() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.auth_user_id = auth.uid()
    and public.session_live()
    and not exists (select 1 from public.email_checks c
                    where c.auth_user_id = auth.uid() and c.reason = 'dormant' and c.passed_at is null)
$$;

-- Admin powers also need this login's email code. (Every Supabase login token
-- carries its session id; one without could only be made with the project's own
-- signing key, like the test copies' tokens, so those count as checked.)
create function public.admin_email_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_session_id() is null
      or exists (select 1 from public.email_checks
                 where reason = 'admin' and session_id = public.my_session_id()
                   and auth_user_id = auth.uid() and passed_at is not null)
$$;
revoke execute on function public.admin_email_ok() from public, anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_account()
     and public.session_live()
     and exists (select 1 from auth.users where id = auth.uid() and last_sign_in_at > now() - interval '30 minutes')
     and public.admin_email_ok()
$$;

-- Our record of each login: app or browser, and which device.
create table public.session_logins (
  session_id   uuid primary key,   -- auth.sessions.id (rows for ended logins are tidied up by claim_session)
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  kind         text check (kind in ('app', 'web')),
  label        text not null default 'a new device',
  created_at   timestamptz not null default now()
);
create index on public.session_logins (auth_user_id);
alter table public.session_logins enable row level security;
revoke all on public.session_logins from anon, authenticated;

alter table public.login_security add column last_active_at timestamptz;
insert into public.login_security (auth_user_id, last_active_at)
select u.id, greatest(u.last_sign_in_at,
         (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
            from auth.sessions s where s.user_id = u.id))
from auth.users u
on conflict (auth_user_id) do update set last_active_at = excluded.last_active_at;

-- "Chrome on Android", "the CricSplit app", ... from the login's browser details.
create function public.device_label(p_ua text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_ua is null or btrim(p_ua) = '' then 'a new device'
    when p_ua ~* 'okhttp|CFNetwork|Darwin|Expo|CricSplit' and p_ua !~* 'Mozilla' then 'the CricSplit app'
    else
      case when p_ua ~* 'Edg/' then 'Edge' when p_ua ~* 'OPR/|Opera' then 'Opera' when p_ua ~* 'SamsungBrowser' then 'Samsung Internet'
           when p_ua ~* 'Firefox|FxiOS' then 'Firefox' when p_ua ~* 'Chrome|CriOS' then 'Chrome' when p_ua ~* 'Safari' then 'Safari'
           else 'A browser' end
      || case when p_ua ~* 'Android' then ' on Android' when p_ua ~* 'iPhone|iPad' then ' on iPhone'
              when p_ua ~* 'Windows' then ' on Windows' when p_ua ~* 'Macintosh|Mac OS' then ' on Mac'
              when p_ua ~* 'Linux' then ' on Linux' else '' end
  end
$$;

-- India time, e.g. "26 Nov, 8:15 pm".
create function public.india_time(p timestamptz) returns text
language sql stable set search_path = public as $$
  select to_char(p at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI ') || lower(to_char(p at time zone 'Asia/Kolkata', 'AM'))
$$;

-- Login alerts can carry a short detail (the device).
alter table public.account_notices add column detail text check (length(detail) <= 120);
alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login'));

-- -----------------------------------------------------------------------------
-- Every new login (a row in auth.sessions). Never stops a login.
-- -----------------------------------------------------------------------------
create function public.after_new_session() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_label   text := public.device_label(new.user_agent);
  v_profile uuid;
  v_created timestamptz;
  v_email   text;
  v_prev    timestamptz;
  v_same    boolean;
begin
  begin
    insert into public.session_logins (session_id, auth_user_id, label) values (new.id, new.user_id, v_label)
    on conflict (session_id) do nothing;
    select id into v_profile from public.profiles where auth_user_id = new.user_id and deleted_at is null;
    select u.created_at, case when u.email_confirmed_at is not null then nullif(u.email, '') end
      into v_created, v_email from auth.users u where u.id = new.user_id;

    -- When this login (number) was last used, before now.
    select greatest(
             (select last_active_at from public.login_security where auth_user_id = new.user_id),
             (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
                from auth.sessions s where s.user_id = new.user_id and s.id <> new.id))
      into v_prev;
    -- The same browser or app (same details and network) used in the last day:
    -- a re-confirm, not a new device.
    v_same := new.user_agent is not null and exists (
      select 1 from auth.sessions s
      where s.user_id = new.user_id and s.id <> new.id
        and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip
        and greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC') > now() - interval '1 day');

    insert into public.login_security (auth_user_id, last_active_at) values (new.user_id, now())
    on conflict (auth_user_id) do update set last_active_at = now();
    -- A WhatsApp code got through: the number has WhatsApp after all.
    update public.profiles set whatsapp_unreachable_at = null
     where auth_user_id = new.user_id and whatsapp_unreachable_at is not null;

    if v_profile is null or v_created > now() - interval '10 minutes' then
      return new;   -- signing up just now: nothing to warn about
    end if;

    -- Unused for 6 months and there's an email: prove it's the same person.
    if v_prev < now() - interval '6 months' and v_email is not null then
      insert into public.email_checks (auth_user_id, session_id, reason) values (new.user_id, new.id, 'dormant')
      on conflict (auth_user_id) where reason = 'dormant' and passed_at is null do nothing;
    end if;

    -- The admin re-confirming on the same browser keeps this login's email check (12 hours).
    if v_same then
      insert into public.email_checks (auth_user_id, session_id, reason, passed_at)
      select new.user_id, new.id, 'admin', now()
      where exists (select 1 from public.email_checks c join auth.sessions s on s.id = c.session_id
                    where c.auth_user_id = new.user_id and c.reason = 'admin' and c.passed_at > now() - interval '12 hours'
                      and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip)
      on conflict (session_id) where reason = 'admin' do nothing;
    elsif coalesce(current_setting('cricsplit.quiet_logins', true), '') <> 'on' then
      perform public.notify(v_profile, 'account_changed', 'New login: ' || v_label,
        public.india_time(now()) || '. Not you? Tap here and log out everywhere.', '/profile/logins');
      insert into public.account_notices (player_id, kind, phones, emails, detail)
      values (v_profile, 'new_login', '{}', case when v_email is null then '{}' else array[v_email] end, v_label);
    end if;
  exception when others then
    raise warning 'Login bookkeeping failed for %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke execute on function public.after_new_session() from public, anon, authenticated;
create trigger after_new_session after insert on auth.sessions
  for each row execute function public.after_new_session();

-- -----------------------------------------------------------------------------
-- The website and the app say which kind of login this is, right after logging
-- in (and the website every few minutes). The newest login of each kind wins.
-- Also tells the screen whether an email code is needed first.
-- -----------------------------------------------------------------------------
create function public.email_check_needed() returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.email_checks
                 where auth_user_id = auth.uid() and reason = 'dormant' and passed_at is null) then 'dormant'
    when public.is_admin_account() and not public.admin_email_ok() then 'admin'
  end
$$;
revoke execute on function public.email_check_needed() from public, anon, authenticated;

create function public.claim_session(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid := public.my_session_id();
  v_created timestamptz;
begin
  if v_uid is null then perform public.deny('Please sign in first'); end if;
  if p_kind is null or p_kind not in ('app', 'web') then raise exception 'Say app or web'; end if;
  if v_sid is null then
    return jsonb_build_object('ended', false, 'check', public.email_check_needed());
  end if;
  select created_at into v_created from auth.sessions where id = v_sid and user_id = v_uid;
  if not found then return jsonb_build_object('ended', true); end if;

  delete from public.session_logins l
   where l.auth_user_id = v_uid and not exists (select 1 from auth.sessions s where s.id = l.session_id);
  insert into public.session_logins (session_id, auth_user_id, kind) values (v_sid, v_uid, p_kind)
  on conflict (session_id) do update set kind = excluded.kind;
  -- A newer login of the same kind: this one has been replaced.
  if exists (select 1 from public.session_logins l join auth.sessions s on s.id = l.session_id
             where l.auth_user_id = v_uid and l.kind = p_kind and l.session_id <> v_sid and s.created_at > v_created) then
    delete from auth.sessions where id = v_sid;
    return jsonb_build_object('ended', true);
  end if;
  delete from auth.sessions s using public.session_logins l
   where l.session_id = s.id and l.auth_user_id = v_uid and l.kind = p_kind and s.id <> v_sid;
  insert into public.login_security (auth_user_id, last_active_at) values (v_uid, now())
  on conflict (auth_user_id) do update set last_active_at = now();
  return jsonb_build_object('ended', false, 'check', public.email_check_needed());
end;
$$;
revoke execute on function public.claim_session(text) from public, anon;
grant execute on function public.claim_session(text) to authenticated;

-- Your logins (Profile, "Your logins").
create function public.my_logins()
returns table (kind text, label text, created_at timestamptz, last_active_at timestamptz, this_one boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.me() is null then perform public.deny('Please sign in first'); end if;
  return query
    select l.kind, coalesce(l.label, public.device_label(s.user_agent)), s.created_at,
           greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'),
           s.id = public.my_session_id()
    from auth.sessions s left join public.session_logins l on l.session_id = s.id
    where s.user_id = auth.uid()
    order by (s.id = public.my_session_id()) desc, s.created_at desc;
end;
$$;
revoke execute on function public.my_logins() from public, anon;
grant execute on function public.my_logins() to authenticated;

-- Ends every login of this account, this one included.
create function public.log_out_everywhere() returns int
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); n int;
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  delete from auth.sessions where user_id = auth.uid();
  get diagnostics n = row_count;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, 'logged_out_everywhere', 'profiles', v_me, jsonb_build_object('logins', n));
  return n;
end;
$$;
revoke execute on function public.log_out_everywhere() from public, anon;
grant execute on function public.log_out_everywhere() to authenticated;

-- -----------------------------------------------------------------------------
-- Email codes (dormant numbers and admin logins)
-- -----------------------------------------------------------------------------
create function public.my_email_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'needed', public.email_check_needed(),
    'email', (select public.mask_email(u.email::text) from auth.users u
              where u.id = auth.uid() and u.email_confirmed_at is not null and nullif(u.email, '') is not null),
    'code_until', (select c.code_expires_at from public.email_checks c
                   where c.auth_user_id = auth.uid() and c.passed_at is null and c.code_expires_at > now()
                     and (c.reason = 'dormant' or c.session_id = public.my_session_id())
                   order by c.id desc limit 1))
$$;
revoke execute on function public.my_email_check() from public, anon;
grant execute on function public.my_email_check() to authenticated;

-- Makes a new code. Only the server can call it (it holds the key), because
-- the code is returned so the server can email it.
create function public.start_email_check(p_key text)
returns table (email text, code text, first_name text, reason text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_reason text := public.email_check_needed();
  v_email text;
  c public.email_checks;
  v_code text;
begin
  if not public.cron_key_ok(p_key) or v_uid is null then perform public.deny('Not allowed'); end if;
  if v_reason is null then raise exception 'There''s nothing to confirm'; end if;
  select u.email::text into v_email from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null and nullif(u.email, '') is not null;
  if v_email is null then raise exception 'This account has no confirmed email. Email % for help', 'hello@cricsplit.com'; end if;

  if v_reason = 'admin' then
    if public.my_session_id() is null then perform public.deny('Not allowed'); end if;
    insert into public.email_checks (auth_user_id, session_id, reason) values (v_uid, public.my_session_id(), 'admin')
    on conflict (session_id) where reason = 'admin' do nothing;
    select * into c from public.email_checks where session_id = public.my_session_id() and reason = 'admin' for update;
  else
    select * into c from public.email_checks
     where auth_user_id = v_uid and reason = 'dormant' and passed_at is null for update;
  end if;

  if c.last_sent_at > now() - interval '60 seconds' then
    raise exception 'A code was sent a moment ago. Please wait a minute before asking again';
  end if;
  if c.last_sent_at > now() - interval '1 day' and c.sends >= 10 then
    raise exception 'Too many codes asked for today. Please try again tomorrow';
  end if;
  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  update public.email_checks
     set code_hash = encode(extensions.digest(v_code || ':' || c.id, 'sha256'), 'hex'),
         code_expires_at = now() + interval '10 minutes', attempts = 0,
         sends = case when last_sent_at > now() - interval '1 day' then sends + 1 else 1 end,
         last_sent_at = now()
   where id = c.id;
  return query select v_email, v_code,
    (select split_part(btrim(p.full_name), ' ', 1) from public.profiles p where p.auth_user_id = v_uid), v_reason;
end;
$$;
revoke execute on function public.start_email_check(text) from public, anon;
grant execute on function public.start_email_check(text) to authenticated;

-- 'ok', 'wrong', 'expired', 'too_many' or 'none' (no code asked for yet).
create function public.verify_email_check(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); c public.email_checks;
begin
  if v_uid is null then perform public.deny('Please sign in first'); end if;
  select * into c from public.email_checks
   where auth_user_id = v_uid and passed_at is null and code_hash is not null
     and (reason = 'dormant' or (reason = 'admin' and session_id = public.my_session_id()))
   order by (reason = 'dormant') desc, id desc limit 1 for update;
  if not found then return 'none'; end if;
  if c.code_expires_at <= now() then return 'expired'; end if;
  if c.attempts >= 5 then return 'too_many'; end if;
  if encode(extensions.digest(coalesce(p_code, '') || ':' || c.id, 'sha256'), 'hex') <> c.code_hash then
    update public.email_checks set attempts = attempts + 1 where id = c.id;
    return 'wrong';
  end if;
  update public.email_checks set passed_at = now(), code_hash = null where id = c.id;
  if c.reason = 'dormant' then
    insert into public.login_security (auth_user_id, last_active_at) values (v_uid, now())
    on conflict (auth_user_id) do update set last_active_at = now();
  end if;
  return 'ok';
end;
$$;
revoke execute on function public.verify_email_check(text) from public, anon;
grant execute on function public.verify_email_check(text) to authenticated;

-- The admin lets a player in who can't reach his old email (after checking by other means).
create function public.admin_clear_email_check(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  update public.email_checks set passed_at = now(), code_hash = null
   where reason = 'dormant' and passed_at is null
     and auth_user_id = (select auth_user_id from public.profiles where id = p_player);
  if not found then raise exception 'This player isn''t waiting for an email code'; end if;
  perform public.admin_log(null, 'admin_clear_email_check', 'profiles', p_player, null);
end;
$$;
revoke execute on function public.admin_clear_email_check(uuid) from public, anon;
grant execute on function public.admin_clear_email_check(uuid) to authenticated;

-- What the /admin page needs, now with the email step.
create or replace function public.admin_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin_account() then jsonb_build_object('admin', false)
  else jsonb_build_object(
    'admin', true,
    'fresh_until', (select u.last_sign_in_at + interval '30 minutes' from auth.users u
                    where u.id = auth.uid() and u.last_sign_in_at > now() - interval '30 minutes'),
    'login_phone', (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()),
    'email_ok', public.admin_email_ok(),
    'email', (select public.mask_email(u.email::text) from auth.users u
              where u.id = auth.uid() and u.email_confirmed_at is not null and nullif(u.email, '') is not null))
  end
$$;

-- Login alerts ("new_login") carry the device; the list now says so.
drop function public.claim_account_notices(text);
create function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phones text[], emails text[],
               detail text)
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key); n record;
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  for n in
    select a.id, a.player_id, a.kind, a.created_at, a.phones, a.emails, a.detail,
           split_part(btrim(p.full_name), ' ', 1) as first_name, p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null) as email
    from public.account_notices a join public.profiles p on p.id = a.player_id
    where a.claimed_at is null and (v_all or a.player_id = v_me)
    order by a.id
    for update of a skip locked
  loop
    update public.account_notices set claimed_at = now(), phones = null, emails = null where account_notices.id = n.id;
    id := n.id; player_id := n.player_id; kind := n.kind; created_at := n.created_at; first_name := n.first_name;
    phones := coalesce(n.phones, case when n.phone is null then '{}' else array[n.phone] end);
    emails := coalesce(n.emails, case when n.email is null then '{}' else array[n.email::text] end);
    detail := n.detail;
    return next;
  end loop;
end;
$$;
revoke execute on function public.claim_account_notices(text) from public;
grant execute on function public.claim_account_notices(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Indian mobile numbers only, no junk
-- -----------------------------------------------------------------------------
create function public.junk_mobile(p_ten text) returns boolean
language sql immutable set search_path = public as $$
  select p_ten ~ '^([0-9])\1{9}$'                         -- 9999999999
      or p_ten ~ '^[0-9]([0-9])\1{8}$'                    -- 9000000000
      or position(p_ten in '01234567890123456789') > 0    -- 6789012345
      or position(p_ten in '98765432109876543210') > 0    -- 9876543210
$$;

create or replace function public.normalize_phone(p_phone text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if length(v) = 11 and left(v, 1) = '0' then v := substr(v, 2); end if;
  if length(v) = 10 then v := '91' || v; end if;
  if v !~ '^91[6-9][0-9]{9}$' then
    raise exception 'Enter a valid mobile number: 10 digits starting with 6, 7, 8 or 9' using errcode = '22023';
  end if;
  if public.junk_mobile(substr(v, 3)) then
    raise exception 'That doesn''t look like a real mobile number' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- New sign-ups: Indian mobiles only. Held numbers (just changed away from, or
-- deleted in the last 30 days) can't sign up yet.
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
begin
  if v_phone is not null then
    begin
      perform public.normalize_phone(v_phone);
    exception when others then
      raise exception 'This number can''t be used' using errcode = '42501';
    end;
  end if;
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
-- 2. Not on WhatsApp
-- -----------------------------------------------------------------------------
alter table public.profiles add column whatsapp_unreachable_at timestamptz;

alter table public.message_log
  add column sent_by uuid references public.profiles (id) on delete set null,
  add column meta_id text check (length(meta_id) <= 200),
  add column unreachable_at timestamptz;
create index on public.message_log (meta_id) where meta_id is not null;
create index on public.message_log (sent_by, unreachable_at) where unreachable_at is not null;

-- Meta's "this number can't get WhatsApp messages".
create function public.undeliverable_code(p_detail text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_detail, '') ~ '\(131026[:)]'
$$;

drop function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text);
create function public.log_message(
  p_template text, p_player uuid, p_team uuid, p_status text, p_detail text default null,
  p_match uuid default null, p_stage int default null, p_amount_paise bigint default null, p_key text default null,
  p_meta_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_unreachable boolean := p_status = 'failed' and public.undeliverable_code(p_detail);
begin
  if not (public.cron_key_ok(p_key) or public.is_admin() or (p_team is not null and public.is_manager(p_team))) then
    perform public.deny('Not allowed');
  end if;
  -- The bell gets the reminder too, the first time this stage comes round.
  if p_template = 'dues_reminder' and not exists (
       select 1 from public.message_log l where l.template = 'dues_reminder' and l.player_id = p_player
          and l.team_id = p_team and l.match_id is not distinct from p_match and l.stage is not distinct from p_stage) then
    perform public.notify(p_player, 'dues_reminder', 'Reminder: you owe ' || public.notif_rupees(p_amount_paise),
      'To ' || (select name from public.teams where id = p_team) || '. Tap to pay.',
      '/teams/' || p_team || '/pay', p_team, p_match);
  end if;
  insert into public.message_log (template, player_id, team_id, match_id, stage, amount_paise, status, detail,
                                  sent_by, meta_id, unreachable_at)
  values (p_template, p_player, p_team, p_match, p_stage, p_amount_paise, p_status, left(p_detail, 300),
          case when p_key is null then public.me() end, left(p_meta_id, 200),
          case when v_unreachable and p_template = 'team_invite' then now() end);
  if v_unreachable then
    update public.profiles set whatsapp_unreachable_at = now() where id = p_player and auth_user_id is null;
  end if;
end;
$$;
revoke execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text, text) from public;
grant execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text, text) to anon, authenticated;

-- WhatsApp tells us later that a message never arrived (the webhook, with the server's key).
create function public.whatsapp_undeliverable(p_key text, p_meta_id text, p_code int) returns void
language plpgsql security definer set search_path = public as $$
declare l public.message_log;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  update public.message_log
     set status = 'failed', detail = left('WhatsApp couldn''t deliver it (' || coalesce(p_code::text, '?') || ')', 300),
         unreachable_at = case when p_code = 131026 and template = 'team_invite' then coalesce(unreachable_at, now()) end
   where meta_id = p_meta_id
   returning * into l;
  if l.id is not null and p_code = 131026 then
    update public.profiles set whatsapp_unreachable_at = coalesce(whatsapp_unreachable_at, now())
     where id = l.player_id and auth_user_id is null;
  end if;
end;
$$;
revoke execute on function public.whatsapp_undeliverable(text, text, int) from public;
grant execute on function public.whatsapp_undeliverable(text, text, int) to anon, authenticated;

-- No invites to a number WhatsApp has already refused.
create or replace function public.invite_message_data(p_team uuid, p_player uuid)
returns table (phone text, first_name text, captain_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can invite players'); end if;
  return query
    select p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select c.full_name from public.profiles c where c.id = t.captain_id)), ' ', 1), t.name
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team and tm.status = 'active'
    join public.teams t on t.id = p_team
    where p.id = p_player and p.auth_user_id is null and p.phone is not null and p.deleted_at is null
      and p.whatsapp_unreachable_at is null
      and not exists (select 1 from public.message_log l where l.template = 'team_invite'
                      and l.player_id = p_player and l.team_id = p_team and l.status = 'sent');
end;
$$;

-- The roster tells the captain and treasurer who can't get WhatsApp messages.
drop function public.team_roster(uuid);
create function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int, whatsapp_ok boolean
)
language plpgsql stable security definer set search_path = public as $$
declare v_manager boolean := public.is_manager(p_team);
begin
  if not (public.is_member(p_team) or public.is_admin()) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or public.is_admin() or p.id in (t.captain_id, t.treasurer_id) or p.id = public.me()
                then p.upi_id end,
           case when v_manager or p.id = public.me() then p.phone
                when public.is_admin() then public.mask_phone(p.phone) end,
           p.player_types, p.pay_grade, p.dues_count,
           case when v_manager or public.is_admin() then p.whatsapp_unreachable_at is null end
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;
revoke execute on function public.team_roster(uuid) from public, anon;
grant execute on function public.team_roster(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Adding players: per-captain limits, team size, unreachable pause
-- -----------------------------------------------------------------------------
update public.rate_limits set max_count = 20 where action = 'add_player';
insert into public.rate_limits (action, max_count, per) values ('add_player_day', 30, interval '1 day')
on conflict (action) do nothing;

alter table public.teams add column max_players int check (max_players between 2 and 500);

-- The rate is now checked inside add_player (re-adding a removed player counts too).
drop trigger if exists limit_actions on public.team_members;
drop function if exists public.limit_add_player();

-- 3 numbers he added couldn't get WhatsApp in the last 24 hours: paused until the
-- oldest of those three is a day old.
create function public.adding_paused_until(p_captain uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (array_agg(unreachable_at order by unreachable_at desc))[3] + interval '24 hours'
  from public.message_log
  where sent_by = p_captain and template = 'team_invite' and unreachable_at > now() - interval '24 hours'
  having count(*) >= 3
$$;
revoke execute on function public.adding_paused_until(uuid) from public, anon, authenticated;

create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me      uuid := public.require_me();
  v_phone   text := public.normalize_phone(p_phone);
  v_captain boolean := public.is_captain(p_team);
  v_admin   boolean := public.is_admin();
  v_player  uuid;
  v_was     public.member_status;
  v_max     int;
  v_until   timestamptz;
  v_hour    public.rate_limits;
  v_day     public.rate_limits;
begin
  if not (v_captain or v_admin) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is not null then
    select status into v_was from public.team_members where team_id = p_team and player_id = v_player;
  end if;

  -- Limits, only when this really adds someone (not the captain himself, not the admin).
  if v_was is distinct from 'active' and v_player is distinct from v_me and not v_admin then
    select coalesce(max_players, 50) into v_max from public.teams where id = p_team;
    if (select count(*) from public.team_members where team_id = p_team and status = 'active') >= v_max then
      perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
        'or email hello@cricsplit.com to raise the limit', v_max));
    end if;
    v_until := public.adding_paused_until(v_me);
    if v_until is not null then
      perform public.deny('Adding players is paused until ' || public.india_time(v_until)
        || ': 3 numbers you added today couldn''t get WhatsApp messages. Check the numbers with your players');
    end if;
    select * into v_hour from public.rate_limits where action = 'add_player';
    select * into v_day from public.rate_limits where action = 'add_player_day';
    if v_hour.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_hour.per) >= v_hour.max_count then
      perform public.deny(format('You can add up to %s players an hour. Please try again a little later', v_hour.max_count));
    end if;
    if v_day.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_day.per) >= v_day.max_count then
      perform public.deny(format('You can add up to %s players a day. Please try again tomorrow', v_day.max_count));
    end if;
    insert into public.rate_events (actor, action) values (v_me, 'add_player');
  end if;

  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';

  if not v_captain and v_was is distinct from 'active' then
    perform public.admin_log(p_team, 'admin_add_player', 'team_members', v_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = v_player)));
  end if;
  return v_player;
end;
$$;

-- What the Add player screen shows: how many places are left today and in the team.
create function public.add_player_allowance(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_max int;
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can add players'); end if;
  select coalesce(max_players, 50) into v_max from public.teams where id = p_team;
  return jsonb_build_object(
    'team_max', v_max,
    'team_count', (select count(*) from public.team_members where team_id = p_team and status = 'active'),
    'hour_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 hour')),
    'day_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player_day')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 day')),
    'paused_until', public.adding_paused_until(v_me));
end;
$$;
revoke execute on function public.add_player_allowance(uuid) from public, anon;
grant execute on function public.add_player_allowance(uuid) to authenticated;

-- The admin raises (or resets, with null) one team's player limit.
create function public.admin_set_team_max_players(p_team uuid, p_max int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_max is not null and (p_max < 2 or p_max > 500) then raise exception 'Pick a number from 2 to 500'; end if;
  update public.teams set max_players = p_max where id = p_team;
  if not found then raise exception 'Team not found'; end if;
  perform public.admin_log(p_team, 'admin_set_team_max_players', 'teams', p_team, jsonb_build_object('max', p_max));
end;
$$;
revoke execute on function public.admin_set_team_max_players(uuid, int) from public, anon;
grant execute on function public.admin_set_team_max_players(uuid, int) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Deleting an account: 30 days before the number can sign up again, at most
--    2 deletions in 12 months.
-- -----------------------------------------------------------------------------
create table public.number_deletions (
  fingerprint text not null,
  deleted_at  timestamptz not null default now()
);
create index on public.number_deletions (fingerprint, deleted_at);
alter table public.number_deletions enable row level security;
revoke all on public.number_deletions from anon, authenticated;

create or replace function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_auth uuid; v_phone text; r record; v_fp text;
begin
  select auth_user_id, phone into v_auth, v_phone from public.profiles
   where id = p_player and deletion_requested_at is not null and deleted_at is null;
  if not found then return false; end if;
  -- Still owes a team, or holds team money that has to be handed over first.
  if exists (select 1 from public.balances_for(null, p_player) where net_paise > 0) then
    return false;
  end if;

  -- Anything a team still owes him is given up, and recorded as such.
  for r in select team_id, net_paise from public.balances_for(null, p_player) where net_paise < 0 loop
    insert into public.payments
      (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
    values
      (r.team_id, p_player, -r.net_paise, 'out', 'write_off', 'Refund given up: account deleted', 'confirmed', now(),
       coalesce(public.me(), p_player), now(), coalesce(public.me(), p_player));
  end loop;

  -- Remember the number for 12 months, as a fingerprint only; hold it for 30 days.
  if v_phone is null and v_auth is not null then
    select nullif(phone, '') into v_phone from auth.users where id = v_auth;
  end if;
  if v_phone is not null then
    v_fp := public.phone_fingerprint(v_phone);
    insert into public.former_numbers (fingerprint, profile_id)
    values (v_fp, p_player)
    on conflict (fingerprint) do update
      set profile_id = excluded.profile_id, deleted_at = now(), expires_at = now() + interval '12 months';
    insert into public.number_deletions (fingerprint) values (v_fp);
    insert into public.held_numbers (fingerprint, until) values (v_fp, now() + interval '30 days')
    on conflict (fingerprint) do update set until = greatest(held_numbers.until, excluded.until);
  end if;

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, upi_enc = null, avatar_url = null,
         player_types = '{}', auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;

  if v_auth is not null then
    begin
      delete from auth.users where id = v_auth;
    exception when others then
      raise warning 'Could not delete login %: %', v_auth, sqlerrm;
    end;
  end if;
  return true;
end;
$$;
revoke execute on function public.try_complete_deletion(uuid) from public, anon, authenticated;

-- When this number may be deleted again (null: now).
create function public.deletion_allowed_from(p_phone text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (array_agg(deleted_at order by deleted_at desc))[2] + interval '12 months'
  from public.number_deletions
  where fingerprint = public.phone_fingerprint(p_phone) and deleted_at > now() - interval '12 months'
  having count(*) >= 2
$$;
revoke execute on function public.deletion_allowed_from(text) from public, anon, authenticated;

create or replace function public.request_account_deletion() returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_phone text; v_from timestamptz;
begin
  if exists (select 1 from public.teams where captain_id = v_me) then
    perform public.deny('Hand over captaincy of your teams before deleting your account');
  end if;
  select coalesce(p.phone, nullif(u.phone, '')) into v_phone
    from public.profiles p left join auth.users u on u.id = p.auth_user_id where p.id = v_me;
  v_from := case when v_phone is not null then public.deletion_allowed_from(v_phone) end;
  if v_from is not null then
    perform public.deny('This number has already been deleted from CricSplit twice in the last 12 months. You can delete it again from '
      || to_char(v_from at time zone 'Asia/Kolkata', 'FMDD Mon YYYY'));
  end if;
  if not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = v_me;
  return case when public.try_complete_deletion(v_me) then 'deleted' else 'pending' end;
end;
$$;

create or replace function public.forget_expired_numbers() returns int
language sql security definer set search_path = public as $$
  with d as (delete from public.former_numbers where expires_at <= now() returning 1),
       n as (delete from public.number_deletions where deleted_at <= now() - interval '12 months' returning 1)
  select ((select count(*) from d) + (select count(*) from n))::int
$$;
revoke execute on function public.forget_expired_numbers() from public, anon, authenticated;

revoke execute on function public.device_label(text) from public, anon, authenticated;
revoke execute on function public.india_time(timestamptz) from public, anon, authenticated;
revoke execute on function public.junk_mobile(text) from public, anon, authenticated;
revoke execute on function public.undeliverable_code(text) from public, anon, authenticated;
