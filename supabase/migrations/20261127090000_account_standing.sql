-- =============================================================================
-- Security round, group 3a: account standing (owner, 26 Nov 2026; decisions in
-- docs/NEXT-BUILDS.md section S, group 3).
--
--  1. Only the admin warns, holds, bans or lifts. Every step has a reason, is
--     logged, and the player gets an email (and a bell item, except a ban).
--  2. Warning: nothing else changes; on his record for 12 months.
--  3. 14-day hold: he can log in, see everything and pay what he owes, but can't
--     create or change anything else. Captain/treasurer powers stop while it lasts.
--     Ends by itself.
--  4. Ban: every login ends, he can't log in again (the code sender refuses his
--     number with the usual "can't send a code" wording), and his number can't
--     sign up or be moved onto another account. His dues stay on the team's books.
--  5. A held or banned captain: the team's treasurer takes over as captain; with
--     no treasurer the team shows "Needs a captain" in Admin.
--  6. Automatic signals (adding paused, unreachable numbers, login-code floods)
--     only show as flags in Admin; nothing happens by itself.
--  7. Records are deleted after 12 months, except while a ban lasts.
-- =============================================================================

alter table public.profiles
  add column suspended_until timestamptz,
  add column banned_at timestamptz;

create table public.account_actions (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted')),
  reason text not null check (length(reason) between 5 and 200),
  until timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index account_actions_player_idx on public.account_actions (player_id, created_at desc);
alter table public.account_actions enable row level security;
revoke all on public.account_actions from anon, authenticated;

-- Notices for the player (email; bell for all but a ban).
alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login',
                  'warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted'));
alter table public.account_notices drop constraint account_notices_detail_check;
alter table public.account_notices add constraint account_notices_detail_check check (length(detail) <= 300);

-- -----------------------------------------------------------------------------
-- Where a player stands: 'banned', 'held' or 'ok'.
-- -----------------------------------------------------------------------------
create function public.standing_of(p_player uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.banned_at is not null then 'banned'
              when p.suspended_until > now() then 'held'
              else 'ok' end
  from public.profiles p where p.id = p_player
$$;
revoke execute on function public.standing_of(uuid) from public, anon, authenticated;

create function public.hold_message(p_until timestamptz) returns text
language sql stable set search_path = public as $$
  select 'Your account is on hold until ' || to_char(p_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      || ', so you can''t do this. You can still see your teams and pay what you owe. To appeal, email hello@cricsplit.com'
$$;
revoke execute on function public.hold_message(timestamptz) from public, anon, authenticated;

-- Banned accounts are nobody: every check that starts from me() sees no one.
create or replace function public.me() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.auth_user_id = auth.uid()
    and p.banned_at is null
    and public.session_live()
    and not exists (select 1 from public.email_checks c
                    where c.auth_user_id = auth.uid() and c.reason = 'dormant' and c.passed_at is null)
$$;

-- me(), but nobody while on hold (captain/treasurer powers stop).
create function public.me_active() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.id = public.me() and (p.suspended_until is null or p.suspended_until <= now())
$$;
revoke execute on function public.me_active() from public, anon;
grant execute on function public.me_active() to authenticated;

create or replace function public.is_manager(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.teams
    where id = p_team and public.me_active() in (captain_id, treasurer_id)
  )
$$;

create or replace function public.is_captain(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teams where id = p_team and captain_id = public.me_active())
$$;

-- The old require_me (signed in, not held by a "Give up"): paying and reading
-- notifications still work on a 14-day hold.
create function public.require_me_to_pay() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.me(); v_until timestamptz;
begin
  if v is null then raise exception 'Please sign in first' using errcode = '42501'; end if;
  select on_hold_until into v_until from public.profiles where id = v;
  if v_until > now() then
    perform public.deny('Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      || ' because of an unpaid debt a team wrote off. Settle it with the captain to lift the hold sooner');
  end if;
  return v;
end;
$$;
revoke execute on function public.require_me_to_pay() from public, anon;
grant execute on function public.require_me_to_pay() to authenticated;

-- Everything else that changes something stops on a 14-day hold.
create or replace function public.require_me() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.require_me_to_pay(); v_until timestamptz;
begin
  select suspended_until into v_until from public.profiles where id = v;
  if v_until > now() then perform public.deny(public.hold_message(v_until)); end if;
  return v;
end;
$$;

-- A held captain who tries a captain's job hears why, not "Only the captain can".
create function public.my_hold_message() returns text
language sql stable security definer set search_path = public as $$
  select public.hold_message(p.suspended_until) from public.profiles p
  where p.id = public.me() and p.suspended_until > now()
$$;
revoke execute on function public.my_hold_message() from public;
grant execute on function public.my_hold_message() to anon, authenticated;

create or replace function public.deny(p_message text) returns void
language plpgsql set search_path = public as $$
declare v text;
begin
  -- Captain/treasurer refusals ("Only the captain or treasurer can…") become the
  -- hold message for someone on hold; every other refusal keeps its own words.
  if p_message ~ '^Only (the|a) captain' then v := public.my_hold_message(); end if;
  raise exception '%', coalesce(v, p_message) using errcode = '42501';
end;
$$;

-- The one captain check that didn't go through is_captain().
create or replace function public.fix_unverified_player(p_player uuid, p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.team_members tm join public.teams t on t.id = tm.team_id
    where tm.player_id = p_player and t.captain_id = public.me_active()
  ) then
    perform public.deny('Only a captain of this player''s team can edit them');
  end if;
  if exists (select 1 from public.profiles where id = p_player and verified_at is not null) then
    perform public.deny('This player has verified their account; only they can change their details');
  end if;
  update public.profiles
     set full_name = btrim(p_full_name), phone = public.normalize_phone(p_phone)
   where id = p_player;
end;
$$;

-- A held or banned player can't be made captain or treasurer.
create function public.guard_team_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.captain_id is distinct from old.captain_id and public.standing_of(new.captain_id) <> 'ok' then
    raise exception 'This player''s account is on hold or banned, so he can''t be captain' using errcode = '42501';
  end if;
  if new.treasurer_id is not null and new.treasurer_id is distinct from old.treasurer_id
     and public.standing_of(new.treasurer_id) <> 'ok' then
    raise exception 'This player''s account is on hold or banned, so he can''t be treasurer' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger guard_roles before update of captain_id, treasurer_id on public.teams
  for each row execute function public.guard_team_roles();

-- -----------------------------------------------------------------------------
-- Paying, notifications and announcements keep working on a hold.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_payment(p_team uuid, p_amount_paise bigint, p_method payment_method, p_app text, p_utr text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team))
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$function$

;
CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[], p_all boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := public.require_me_to_pay(); n int;
begin
  update public.notifications set read_at = now()
   where player_id = v_me and read_at is null
     and (coalesce(p_all, false) or id = any(coalesce(p_ids, '{}')));
  get diagnostics n = row_count;
  return n;
end;
$function$

;
CREATE OR REPLACE FUNCTION public.open_notification(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := public.require_me_to_pay(); v_link text; v_found boolean;
begin
  update public.notifications set read_at = coalesce(read_at, now())
   where id = p_id and player_id = v_me
  returning link, true into v_link, v_found;
  if not coalesce(v_found, false) then return null; end if;
  return coalesce(v_link, '/notifications');
end;
$function$

;
CREATE OR REPLACE FUNCTION public.mark_announcements_seen(p_upto timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := public.require_me_to_pay();
begin
  update public.profiles
     set announcements_seen_at = greatest(coalesce(announcements_seen_at, '-infinity'), least(p_upto, now()))
   where id = v_me;
end;
$function$

;
CREATE OR REPLACE FUNCTION public.accept_history_visibility()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.profiles set history_consent_at = coalesce(history_consent_at, now())
  where id = public.require_me_to_pay();
$function$

;

-- -----------------------------------------------------------------------------
-- Logins: a banned account's logins end at once, and no new code goes to it.
-- -----------------------------------------------------------------------------
create or replace function public.claim_session(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid := public.my_session_id();
  v_created timestamptz;
begin
  if v_uid is null then perform public.deny('Please sign in first'); end if;
  if p_kind is null or p_kind not in ('app', 'web') then raise exception 'Say app or web'; end if;
  if exists (select 1 from public.profiles where auth_user_id = v_uid and banned_at is not null) then
    delete from auth.sessions where user_id = v_uid;
    return jsonb_build_object('ended', true, 'banned', true);
  end if;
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

create or replace function public.login_code_allowed(p_phone text, p_key text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_hash text := encode(extensions.digest('cricsplit-code:' || v_digits, 'sha256'), 'hex');
  r public.rate_limits;
begin
  if not public.cron_key_ok(p_key) then return 'denied'; end if;
  -- A banned account gets no code (the screen shows the usual "can't send a code" words).
  if exists (select 1 from public.profiles where phone = v_digits and banned_at is not null) then
    return 'banned';
  end if;
  delete from public.code_sends where at < now() - interval '1 day';
  -- One check at a time, so two quick requests can't both slip under a limit.
  perform pg_advisory_xact_lock(hashtext('cricsplit_login_codes'));

  select * into r from public.rate_limits where action = 'login_code_number_hour';
  if found and (select count(*) from public.code_sends where phone_hash = v_hash and at > now() - r.per) >= r.max_count then
    return 'number';
  end if;
  select * into r from public.rate_limits where action = 'login_code_number_day';
  if found and (select count(*) from public.code_sends where phone_hash = v_hash and at > now() - r.per) >= r.max_count then
    return 'number';
  end if;
  select * into r from public.rate_limits where action = 'login_code_all_hour';
  if found and (select count(*) from public.code_sends where at > now() - r.per) >= r.max_count then
    return 'busy';
  end if;

  insert into public.code_sends (phone_hash) values (v_hash);
  return 'ok';
end;
$$;

-- -----------------------------------------------------------------------------
-- The admin's buttons: Warn, Hold (14 days), Ban, Lift.
-- -----------------------------------------------------------------------------

-- The checks every button shares; returns the cleaned reason.
create function public.standing_target(p_player uuid, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare v_reason text; p public.profiles;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into p from public.profiles where id = p_player;
  if not found or p.deleted_at is not null then raise exception 'Player not found'; end if;
  if p.is_admin then raise exception 'An admin account can''t be warned, held or banned'; end if;
  v_reason := public.clean_free_text(p_reason, 200);
  if v_reason is null or length(v_reason) < 5 then raise exception 'Give a reason (at least 5 characters)'; end if;
  return v_reason;
end;
$$;
revoke execute on function public.standing_target(uuid, text) from public, anon, authenticated;

-- The player hears about it by email (the bell too, except for a ban).
create function public.standing_notice(p_player uuid, p_kind text, p_reason text) returns void
language sql security definer set search_path = public as $$
  insert into public.account_notices (player_id, kind, phones, emails, detail)
  values (p_player, p_kind, '{}', null, p_reason);
$$;
revoke execute on function public.standing_notice(uuid, text, text) from public, anon, authenticated;

-- A held or banned captain: the treasurer takes over (if he's in good standing).
-- With no treasurer, the team shows "Needs a captain" in Admin.
create function public.hand_over_teams(p_player uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.teams t
     set captain_id = t.treasurer_id, treasurer_id = null
   where t.captain_id = p_player and t.closed_at is null and t.treasurer_id is not null
     and public.standing_of(t.treasurer_id) = 'ok';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.hand_over_teams(uuid) from public, anon, authenticated;

create function public.admin_warn(p_player uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.standing_target(p_player, p_reason);
begin
  if public.standing_of(p_player) = 'banned' then raise exception 'This player is already banned'; end if;
  insert into public.account_actions (player_id, kind, reason, created_by) values (p_player, 'warning', v_reason, public.me());
  perform public.standing_notice(p_player, 'warning', v_reason);
  perform public.admin_log(null, 'admin_warn', 'profiles', p_player, jsonb_build_object('reason', v_reason));
end;
$$;

create function public.admin_hold(p_player uuid, p_reason text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.standing_target(p_player, p_reason); v_until timestamptz := now() + interval '14 days';
  v_now timestamptz;
begin
  case public.standing_of(p_player)
    when 'banned' then raise exception 'This player is already banned';
    when 'held' then
      select suspended_until into v_now from public.profiles where id = p_player;
      raise exception 'This player is already on hold until %', to_char(v_now at time zone 'Asia/Kolkata', 'DD Mon YYYY');
    else null;
  end case;
  update public.profiles set suspended_until = v_until where id = p_player;
  insert into public.account_actions (player_id, kind, reason, until, created_by)
  values (p_player, 'hold', v_reason, v_until, public.me());
  perform public.hand_over_teams(p_player);
  perform public.standing_notice(p_player, 'hold', v_reason);
  perform public.admin_log(null, 'admin_hold', 'profiles', p_player, jsonb_build_object('reason', v_reason, 'until', v_until));
  return v_until;
end;
$$;

create function public.admin_ban(p_player uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.standing_target(p_player, p_reason); p public.profiles;
begin
  if public.standing_of(p_player) = 'banned' then raise exception 'This player is already banned'; end if;
  update public.profiles set banned_at = now(), suspended_until = null where id = p_player returning * into p;
  insert into public.account_actions (player_id, kind, reason, created_by) values (p_player, 'ban', v_reason, public.me());
  -- Every login ends now.
  if p.auth_user_id is not null then delete from auth.sessions where user_id = p.auth_user_id; end if;
  -- His number stays held while the ban lasts (even if the account is later deleted).
  if p.phone is not null then
    insert into public.held_numbers (fingerprint, until) values (public.phone_fingerprint(p.phone), 'infinity');
  end if;
  perform public.hand_over_teams(p_player);
  perform public.standing_notice(p_player, 'ban', v_reason);
  perform public.admin_log(null, 'admin_ban', 'profiles', p_player, jsonb_build_object('reason', v_reason));
end;
$$;

-- Ends a hold or a ban early (an appeal by email, or a mistake). The note is the reason.
create function public.admin_lift(p_player uuid, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare v_note text := public.standing_target(p_player, p_note); v_state text := public.standing_of(p_player);
  p public.profiles;
begin
  if v_state = 'banned' then
    update public.profiles set banned_at = null where id = p_player returning * into p;
    if p.phone is not null then
      delete from public.held_numbers where fingerprint = public.phone_fingerprint(p.phone) and until = 'infinity';
    end if;
  elsif v_state = 'held' then
    update public.profiles set suspended_until = null where id = p_player;
  else
    raise exception 'This player isn''t on hold or banned';
  end if;
  insert into public.account_actions (player_id, kind, reason, created_by)
  values (p_player, case v_state when 'banned' then 'ban_lifted' else 'hold_lifted' end, v_note, public.me());
  perform public.standing_notice(p_player, case v_state when 'banned' then 'ban_lifted' else 'hold_lifted' end, v_note);
  perform public.admin_log(null, 'admin_lift', 'profiles', p_player, jsonb_build_object('was', v_state, 'note', v_note));
  return v_state;
end;
$$;

revoke execute on function public.admin_warn(uuid, text), public.admin_hold(uuid, text), public.admin_ban(uuid, text),
  public.admin_lift(uuid, text) from public, anon;
grant execute on function public.admin_warn(uuid, text), public.admin_hold(uuid, text), public.admin_ban(uuid, text),
  public.admin_lift(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- What the admin sees: everyone with a record or a flag, and one player's history.
-- -----------------------------------------------------------------------------
create function public.standing_flags(p_player uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when public.adding_paused_until(p.id) > now() then 'Adding players paused' end,
    case when (select count(*) from public.profiles x
               where x.created_by = p.id and x.whatsapp_unreachable_at > now() - interval '7 days') >= 3
         then 'Added 3+ numbers not on WhatsApp (7 days)' end,
    case when p.phone is not null and (select count(*) from public.code_sends c
               where c.phone_hash = encode(extensions.digest('cricsplit-code:' || p.phone, 'sha256'), 'hex')) >= 10
         then 'Asked for 10+ login codes today' end
  ], null)
  from public.profiles p where p.id = p_player
$$;
revoke execute on function public.standing_flags(uuid) from public, anon, authenticated;

create function public.admin_standings()
returns table (player_id uuid, full_name text, avatar_url text, state text, until timestamptz,
               warnings integer, flags text[], last_kind text, last_reason text, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select p.id, p.full_name, p.avatar_url, public.standing_of(p.id), p.suspended_until,
           (select count(*)::int from public.account_actions a
             where a.player_id = p.id and a.kind = 'warning' and a.created_at > now() - interval '12 months'),
           public.standing_flags(p.id), l.kind, l.reason, l.created_at
    from public.profiles p
    left join lateral (select a.kind, a.reason, a.created_at from public.account_actions a
                       where a.player_id = p.id order by a.created_at desc limit 1) l on true
    where p.deleted_at is null and not p.is_admin
      and (p.banned_at is not null or p.suspended_until > now() or l.kind is not null
           or cardinality(public.standing_flags(p.id)) > 0)
    order by (p.banned_at is not null or p.suspended_until > now()) desc, coalesce(l.created_at, p.created_at) desc
    limit 200;
end;
$$;

create function public.admin_player_standing(p_player uuid)
returns table (kind text, reason text, until timestamptz, created_at timestamptz, by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select a.kind, a.reason, a.until, a.created_at, b.full_name
    from public.account_actions a left join public.profiles b on b.id = a.created_by
    where a.player_id = p_player
    order by a.created_at desc;
end;
$$;
revoke execute on function public.admin_standings(), public.admin_player_standing(uuid) from public, anon;
grant execute on function public.admin_standings(), public.admin_player_standing(uuid) to authenticated;

-- The player's own hold, for the strip on every page.
create function public.my_standing() returns table (state text, until timestamptz)
language sql stable security definer set search_path = public as $$
  select 'held', p.suspended_until from public.profiles p
  where p.id = public.me() and p.suspended_until > now()
$$;
revoke execute on function public.my_standing() from public, anon;
grant execute on function public.my_standing() to authenticated;

-- Records go after 12 months, except while a ban lasts (the daily run, with its key).
create function public.cron_forget_account_actions(p_key text) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  delete from public.account_actions a
   where a.created_at < now() - interval '12 months'
     and not exists (select 1 from public.profiles p where p.id = a.player_id and p.banned_at is not null);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cron_forget_account_actions(text) from public;
grant execute on function public.cron_forget_account_actions(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- The bell for standing notices (not for a ban: he can't log in to see it).
-- -----------------------------------------------------------------------------
create or replace function public.notify_account() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  if new.kind = 'ban' then return null; end if;
  if new.kind = 'hold' then
    select suspended_until into v_until from public.profiles where id = new.player_id;
  end if;
  perform public.notify(new.player_id, 'account_changed',
    case new.kind
      when 'upi_changed' then 'Your UPI ID was changed'
      when 'upi_removed' then 'Your UPI ID was removed'
      when 'phone_changed' then 'Your login number was changed'
      when 'email_changed' then 'Your email was changed'
      when 'warning' then 'A warning on your account'
      when 'hold' then 'Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      when 'hold_lifted' then 'The hold on your account was lifted'
      when 'ban_lifted' then 'The ban on your account was lifted'
      else 'An email was added to your account' end,
    case when new.kind in ('warning', 'hold', 'hold_lifted', 'ban_lifted')
      then coalesce(new.detail, '') || case when new.kind in ('warning', 'hold') then ' To appeal, email hello@cricsplit.com.' else '' end
      else 'If this wasn''t you, contact CricSplit straight away (Help, Contact us).' end,
    '/profile');
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin: teams whose captain is held or banned.
-- -----------------------------------------------------------------------------
create or replace function public.admin_attention()
returns table (kind text, title text, detail text, team_id uuid, ref_id uuid, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select 'review'::text, 'Payment In Review for over 3 days', t.name || ': ' || p.full_name || ', ₹' || (pm.amount_paise / 100)::text,
           pm.team_id, pm.id, pm.created_at
    from public.payments pm join public.teams t on t.id = pm.team_id join public.profiles p on p.id = pm.player_id
    where pm.status = 'claimed' and pm.created_at < now() - interval '3 days'
    union all
    select 'captain', 'Captain can''t log in', t.name || ': ' || c.full_name || case when c.deleted_at is not null then ' (deleted)' else ' (not registered)' end,
           t.id, t.id, t.created_at
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and (c.auth_user_id is null or c.deleted_at is not null)
    union all
    select 'captain', 'Team needs a captain',
           t.name || ': ' || c.full_name || case when c.banned_at is not null then ' is banned' else ' is on hold' end,
           t.id, t.id, coalesce(c.banned_at, c.suspended_until - interval '14 days')
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and c.deleted_at is null and (c.banned_at is not null or c.suspended_until > now())
    union all
    select 'draft', 'Draft match not finalized for over 7 days', t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
           m.team_id, m.id, m.created_at
    from public.matches m join public.teams t on t.id = m.team_id
    where m.status = 'draft' and m.created_at < now() - interval '7 days'
    union all
    select 'deletion', 'Waiting to be deleted (still owes)', p.full_name, null::uuid, p.id, p.deletion_requested_at
    from public.profiles p
    where p.deletion_requested_at is not null and p.deleted_at is null
    union all
    select 'question', 'Extra cost questioned, still open', t.name || ': ' || a.reason || ', ₹' || (a.amount_paise / 100)::text,
           a.team_id, a.match_id, a.created_at
    from public.match_adjustments a join public.teams t on t.id = a.team_id
    where a.status = 'questioned' and a.counts_from <= now()
    order by 6;
end;
$$;

drop function public.admin_team_list(text, text);
create function public.admin_team_list(p_filter text default 'active', p_query text default null)
returns table (team_id uuid, name text, logo_url text, created_at timestamptz, closed_at timestamptz, captain_id uuid,
               captain_name text, captain_can_login boolean, treasurer_name text, players integer, unregistered integer,
               matches integer, finalized integer, drafts integer, costs_paise bigint, outstanding_paise bigint,
               in_review integer, last_activity timestamptz, captain_standing text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at, t.closed_at,
           t.captain_id, c.full_name, c.auth_user_id is not null and c.deleted_at is null, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'draft'),
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
                     where e.team_id = t.id), 0),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed'),
           greatest(t.created_at, (select max(a.created_at) from public.audit_log a where a.team_id = t.id)),
           nullif(public.standing_of(t.captain_id), 'ok')
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    where (p_filter = 'all' or (p_filter = 'closed') = (t.closed_at is not null))
      and (nullif(btrim(coalesce(p_query, '')), '') is null or t.name ilike '%' || btrim(p_query) || '%')
    order by 18 desc nulls last, t.name;
end;
$$;
revoke execute on function public.admin_team_list(text, text) from public, anon;
grant execute on function public.admin_team_list(text, text) to authenticated;
