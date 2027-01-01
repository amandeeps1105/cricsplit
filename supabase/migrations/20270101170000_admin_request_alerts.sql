-- =============================================================================
-- 1 Jan 2027 (owner, GO):
--  1. The admin hears about a new team request by email and WhatsApp, not only by the bell. A request still unanswered the
--     next day goes into one email from the daily run; so does one whose first email didn't get through.
--  2. One email, one account. The login system already refuses the very same address twice; this adds CricSplit's own rule in
--     the database: capitals don't matter, and the ways of writing one Gmail address (dots, +something) count as the same email.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. Telling the admin
-- -----------------------------------------------------------------------------
alter table public.team_start_requests
  add column admin_emailed_at timestamptz,    -- the first email got through
  add column admin_reminded_at timestamptz;   -- it was in a next-day email that got through

alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login',
                  'warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted',
                  'team_request_approved', 'team_request_waitlisted', 'team_request_declined',
                  'admin_team_request', 'admin_requests_waiting'));
-- The admin's notices carry the request (or a list of them) as JSON.
alter table public.account_notices drop constraint account_notices_detail_check;
alter table public.account_notices add constraint account_notices_detail_check
  check (length(detail) <= case when kind in ('admin_team_request', 'admin_requests_waiting') then 6000 else 300 end);

alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot',
                      'match_owed', 'team_request_approved', 'team_request_waitlisted', 'team_request_declined',
                      'admin_team_request', 'admin_requests_waiting'));

-- The bell for a request is written by ask_to_start_team(), so these don't ring it again.
drop trigger notify_account on public.account_notices;
create trigger notify_account after insert on public.account_notices
  for each row when (new.kind not like 'team\_request\_%' and new.kind not like 'admin\_%') execute function public.notify_account();

-- One request as the admin's message shows it. Never the number or the email.
create function public.team_request_line(r public.team_start_requests) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'who', coalesce(public.notif_text(p.full_name, 50), 'A player'), 'team', r.team_name,
                            'city', r.city, 'players', r.players, 'heard', r.heard, 'asked', r.asked_at)
  from public.profiles p where p.id = r.player_id
$$;

create function public.team_request_alerts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      insert into public.account_notices (player_id, kind, detail)
      select id, 'admin_team_request', public.team_request_line(new)::text
        from public.profiles where is_admin and deleted_at is null;
    end if;
  elsif new.status <> 'pending' then
    -- Answered before the message went out: nothing left to tell.
    delete from public.account_notices where kind = 'admin_team_request' and claimed_at is null and detail::jsonb ->> 'id' = new.id::text;
  end if;
  return null;
end;
$$;
create trigger team_request_alerts after insert or update of status on public.team_start_requests
  for each row execute function public.team_request_alerts();

-- As before, plus: the admin's messages are logged under their own name, and an email that got through is remembered.
create or replace function public.log_account_notice(p_notice bigint, p_channel text, p_status text, p_detail text default null,
  p_key text default null, p_meta_id text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid; v_kind text; v_data text;
begin
  select player_id, kind, detail into v_player, v_kind, v_data from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or coalesce(v_player = public.me(), false)) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values (case when v_kind like 'team\_request\_%' or v_kind like 'admin\_%' then v_kind else 'account_changed' end, p_channel, v_player, p_status,
          left(p_detail, 300), case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
  if p_channel = 'email' and p_status = 'sent' then
    if v_kind = 'admin_team_request' then
      update public.team_start_requests set admin_emailed_at = now() where id = (v_data::jsonb ->> 'id')::uuid;
    elsif v_kind = 'admin_requests_waiting' then
      update public.team_start_requests set admin_reminded_at = now()
       where id in (select (x ->> 'id')::uuid from jsonb_array_elements(v_data::jsonb -> 'list') x);
    end if;
  end if;
end;
$$;

-- As before, without the admin's messages: they have their own function below, so a website that doesn't know them yet
-- (between this file and the ship, or after going back a version) never picks one up.
create or replace function public.claim_account_notices(p_key text default null)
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
    where a.claimed_at is null and a.kind not like 'admin\_%' and (v_all or a.player_id = v_me)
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

-- The admin's waiting messages, for our server only (the key): right after a request, and in the daily run.
create function public.claim_admin_alerts(p_key text)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phones text[], emails text[],
               detail text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  return query
  with mine as (
    select a.id from public.account_notices a
     where a.claimed_at is null and a.kind in ('admin_team_request', 'admin_requests_waiting') order by a.id for update skip locked
  ), taken as (
    update public.account_notices a set claimed_at = now() from mine where a.id = mine.id returning a.*
  )
  select t.id, t.player_id, t.kind, t.created_at, split_part(btrim(p.full_name), ' ', 1),
         case when p.phone is null then '{}'::text[] else array[p.phone] end,
         coalesce((select array[u.email::text] from auth.users u
                    where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null), '{}'::text[]),
         t.detail
  from taken t join public.profiles p on p.id = t.player_id
  where p.is_admin and p.deleted_at is null
  order by t.id;
end;
$$;

-- The daily run (11 am): one email with every request that waited overnight, or whose first email didn't get through.
-- Each request is in one such email that gets through. "Not yet" counts as answered.
create function public.cron_remind_team_requests(p_key text) returns integer
language plpgsql security definer set search_path = public as $$
declare v_list jsonb; v_n int; v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  delete from public.account_notices where kind = 'admin_requests_waiting' and claimed_at is null;
  with due as (
    select r as req, r.asked_at, count(*) over () as n from public.team_start_requests r
     where r.status = 'pending' and r.admin_reminded_at is null
       and (r.asked_at < v_today or r.admin_emailed_at is null)
       -- Its first message is still waiting to go out: that goes now.
       and not exists (select 1 from public.account_notices a
                       where a.kind = 'admin_team_request' and a.claimed_at is null and a.detail::jsonb ->> 'id' = r.id::text)
     order by r.asked_at limit 15
  )
  select jsonb_agg(public.team_request_line(req) order by asked_at), coalesce(max(n), 0)::int into v_list, v_n from due;
  if v_list is null then return 0; end if;
  insert into public.account_notices (player_id, kind, detail)
  select id, 'admin_requests_waiting', jsonb_build_object('n', v_n, 'list', v_list)::text
    from public.profiles where is_admin and deleted_at is null;
  return v_n;
end;
$$;

-- As before, plus: a deleted person's name doesn't stay behind in the admin's messages.
create or replace function public.forget_team_start_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.account_notices a using public.team_start_requests r
     where r.player_id = new.id and a.kind in ('admin_team_request', 'admin_requests_waiting') and position(r.id::text in a.detail) > 0;
    delete from public.team_start_requests where player_id = new.id;
    delete from public.account_notices where player_id = new.id and kind like 'team\_request\_%';
  end if;
  return null;
end;
$$;
create or replace function public.cron_forget_team_start_requests() returns void
language sql security definer set search_path = public as $$
  delete from public.team_start_requests
   where (status = 'declined' and decided_at < now() - interval '90 days') or used_at < now() - interval '90 days';
  delete from public.account_notices
   where (kind like 'team\_request\_%' or kind like 'admin\_%') and claimed_at < now() - interval '90 days';
$$;

-- -----------------------------------------------------------------------------
-- 2. One email, one account
-- -----------------------------------------------------------------------------
-- The same inbox gives the same key: small letters; for Gmail no dots, nothing after a +, and googlemail.com is gmail.com.
create function public.email_key(p_email text) returns text
language sql immutable set search_path = public as $$
  select case
    when v = '' then null
    when split_part(v, '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(v, '@', 1), '+', 1), '.', '') || '@gmail.com'
    else v end
  from (select lower(btrim(coalesce(p_email, ''))) as v) x
$$;

create function public.email_on_other_account(p_email text, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users u
                 where nullif(u.email, '') is not null and u.id is distinct from p_user and public.email_key(u.email) = public.email_key(p_email))
$$;

-- Runs when an email is asked for, and again when its link is tapped (so of two people asking at once, the first to confirm gets it).
-- An email only asked for, never confirmed, doesn't block anyone.
create function public.guard_one_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if public.admin_undoing() then return new; end if;
  foreach v in array array[
    case when tg_op = 'INSERT' or new.email is distinct from old.email then nullif(new.email, '') end,
    case when tg_op = 'INSERT' or new.email_change is distinct from old.email_change then nullif(new.email_change, '') end]
  loop
    continue when v is null;
    perform pg_advisory_xact_lock(hashtextextended('email:' || public.email_key(v), 0));
    if public.email_on_other_account(v, new.id) then
      raise exception 'That email already belongs to another CricSplit account' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
create trigger guard_one_email before insert or update of email, email_change on auth.users
  for each row execute function public.guard_one_email();

-- Why an email was refused, in plain words (the login system only says "error"). Only for someone who has just confirmed
-- it's him with a WhatsApp code, as for adding an email, and at most 20 times an hour.
create function public.email_in_use(p_email text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if not public.recently_signed_in() then return false; end if;
  if (select count(*) from public.rate_events where actor = v_me and action = 'email_in_use' and at > now() - interval '1 hour') >= 20 then
    perform public.deny('Too many tries. Please wait a while and try again');
  end if;
  insert into public.rate_events (actor, action) values (v_me, 'email_in_use');
  return public.email_on_other_account(p_email, auth.uid());
end;
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
revoke execute on function public.team_request_line(public.team_start_requests), public.team_request_alerts(), public.forget_team_start_requests(),
  public.cron_forget_team_start_requests(), public.email_key(text), public.email_on_other_account(text, uuid), public.guard_one_email()
  from public, anon, authenticated;
revoke execute on function public.cron_remind_team_requests(text) from public;
revoke execute on function public.claim_admin_alerts(text) from public;
grant execute on function public.cron_remind_team_requests(text), public.claim_admin_alerts(text) to anon, authenticated;   -- both check the server key
revoke execute on function public.email_in_use(text) from public, anon;
grant execute on function public.email_in_use(text) to authenticated;

commit;
