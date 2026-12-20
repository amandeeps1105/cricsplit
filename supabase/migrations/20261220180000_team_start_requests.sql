-- =============================================================================
-- Team requests (owner, GO 20 Dec 2026; docs/NEXT-BUILDS.md W30).
--
--  * While "Anyone can start a team" (teams_open) is off, a logged-in person can ask to start one: team name, city,
--    roughly how many players, how he heard of CricSplit. Only the admin answers.
--  * Three answers: Approve, Not yet (the waiting list; approve or decline later) and Decline (always with a reason).
--    He hears by bell, and by WhatsApp and email (queued in account_notices, sent by our server).
--  * An approval starts ONE team. It gets him past the switch only: holds, the admin's per-player block and the
--    one-team rule still apply. It doesn't expire.
--  * One open request at a time, and at most 3 in 30 days.
--  * Not to be mixed up with team_join_requests (W27), which is a player asking a captain to join his team.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create table public.team_start_requests (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  team_name  text not null check (length(team_name) between 2 and 40),
  city       text not null check (length(city) between 2 and 40),
  players    int not null check (players between 2 and 200),
  heard      text not null check (heard in ('friend', 'captain', 'whatsapp', 'search', 'social', 'other')),
  status     text not null default 'pending' check (status in ('pending', 'waitlisted', 'approved', 'declined')),
  reason     text check (length(reason) <= 200),
  asked_at   timestamptz not null default now(),
  decided_at timestamptz,
  -- When the approval was used to start a team.
  used_at    timestamptz,
  check ((status = 'declined') = (reason is not null)),
  check (used_at is null or status = 'approved')
);
-- One at a time: waiting, on the list, or approved and not used yet.
create unique index team_start_requests_one_open on public.team_start_requests (player_id)
  where status in ('pending', 'waitlisted') or (status = 'approved' and used_at is null);
create index on public.team_start_requests (player_id, asked_at);
create index on public.team_start_requests (status, asked_at);
alter table public.team_start_requests enable row level security;   -- no policies: only through the functions below
revoke all on public.team_start_requests from anon, authenticated;

-- -----------------------------------------------------------------------------
-- New kinds: the bell, the message queue and the message log
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back', 'join_request', 'join_declined', 'availability_asked', 'availability_cancelled',
  'team_request', 'team_request_approved', 'team_request_waitlisted', 'team_request_declined'));

alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login',
                  'warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted',
                  'team_request_approved', 'team_request_waitlisted', 'team_request_declined'));

alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot',
                      'match_owed', 'team_request_approved', 'team_request_waitlisted', 'team_request_declined'));

-- As before, but a team request's messages are logged under their own name.
create or replace function public.log_account_notice(
  p_notice bigint, p_channel text, p_status text, p_detail text default null, p_key text default null,
  p_meta_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid; v_kind text;
begin
  select player_id, kind into v_player, v_kind from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or v_player = public.me()) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values (case when v_kind like 'team\_request\_%' then v_kind else 'account_changed' end, p_channel, v_player, p_status,
          left(p_detail, 300), case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;

-- -----------------------------------------------------------------------------
-- The person asking
-- -----------------------------------------------------------------------------
-- Why he can't send a request now, or null if he can. Internal.
create function public.team_start_problem(p_player uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare p public.profiles; v_third timestamptz;
begin
  select * into p from public.profiles where id = p_player and deleted_at is null;
  if not found or p.phone is null or p.history_consent_at is null then
    return 'Finish setting up your account first, then ask to start a team';
  end if;
  if p.suspended_until > now() then return public.hold_message(p.suspended_until); end if;
  if p.banned_at is not null or p.on_hold_until > now() then
    return 'Your account is on hold, so you can''t ask to start a team right now';
  end if;
  if not p.can_create_teams then return 'You can''t start new teams. Ask the admin if you need one'; end if;
  if public.app_open('one_team_only') and public.runs_open_team(p_player, null) then
    return 'You already run a team. For now, one person can be captain or treasurer of only one open team';
  end if;
  select asked_at into v_third from public.team_start_requests
   where player_id = p_player and asked_at > now() - interval '30 days' order by asked_at desc offset 2 limit 1;
  if v_third is not null then
    return 'You''ve sent 3 requests in 30 days, the most allowed. You can send another from '
      || to_char((v_third + interval '30 days') at time zone 'Asia/Kolkata', 'FMDD Mon');
  end if;
  return null;
end;
$$;

-- For the Start a team page: where his latest request stands, and whether he can send one.
create function public.my_team_start() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := public.me(); r public.team_start_requests;
begin
  if v_me is null then return jsonb_build_object('state', 'none', 'problem', null); end if;
  select * into r from public.team_start_requests where player_id = v_me order by asked_at desc, id limit 1;
  -- A used approval is finished: he may ask again once he no longer runs a team.
  if not found or r.used_at is not null then
    return jsonb_build_object('state', 'none', 'problem', public.team_start_problem(v_me));
  end if;
  return jsonb_build_object('state', r.status, 'team_name', r.team_name, 'reason', r.reason, 'asked_at', r.asked_at,
    'problem', case when r.status = 'declined' then public.team_start_problem(v_me) end);
end;
$$;

-- For the Start a team buttons: do I have an approval I haven't used?
create function public.team_start_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_start_requests
                  where player_id = public.me() and status = 'approved' and used_at is null)
$$;

-- Returns 'pending' (sent now or before), or 'waitlisted' / 'approved' when he already has one open.
create function public.ask_to_start_team(p_team_name text, p_city text, p_players int, p_heard text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_open text; v_problem text; v_name text; v_city text; v_who text; a record;
begin
  -- One at a time per person, so a double tap sends one.
  perform pg_advisory_xact_lock(hashtextextended('team_start:' || v_me::text, 0));
  select status into v_open from public.team_start_requests
   where player_id = v_me and (status in ('pending', 'waitlisted') or (status = 'approved' and used_at is null));
  if found then return v_open; end if;
  if public.app_open('teams_open') or public.is_admin_account() then
    raise exception 'You don''t need to ask: you can start your team now. Refresh the page';
  end if;
  v_problem := public.team_start_problem(v_me);
  if v_problem is not null then perform public.deny(v_problem); end if;

  v_name := public.clean_team_name(p_team_name);
  v_city := public.clean_free_text(p_city, 40);
  if v_city is null or length(v_city) < 2 or v_city !~ '[A-Za-z]' then raise exception 'Enter your city'; end if;
  if public.has_link(v_city) then perform public.deny('Web links aren''t allowed here'); end if;
  if p_players is null or p_players not between 2 and 200 then
    raise exception 'Enter roughly how many players you have, from 2 to 200';
  end if;
  if p_heard is null or p_heard not in ('friend', 'captain', 'whatsapp', 'search', 'social', 'other') then
    raise exception 'Choose how you heard about CricSplit';
  end if;
  insert into public.team_start_requests (player_id, team_name, city, players, heard)
  values (v_me, v_name, v_city, p_players, p_heard);

  select coalesce(public.notif_text(full_name, 50), 'A player') into v_who from public.profiles where id = v_me;
  for a in select id from public.profiles where is_admin and deleted_at is null loop
    perform public.notify(a.id, 'team_request', v_who || ' wants to start ' || v_name,
      v_city || ', about ' || p_players || ' players.', '/admin/team-requests');
  end loop;
  return 'pending';
end;
$$;

-- -----------------------------------------------------------------------------
-- The admin: the list and the three answers
-- -----------------------------------------------------------------------------
create function public.admin_team_requests(p_filter text default 'open')
returns table (id uuid, player_id uuid, full_name text, avatar_url text, phone_masked text, team_name text, city text,
               players int, heard text, status text, reason text, asked_at timestamptz, decided_at timestamptz,
               used_at timestamptz, asked_before int, runs_team boolean, same_name jsonb)
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select r.id, r.player_id, p.full_name, p.avatar_url, public.mask_phone(p.phone), r.team_name, r.city,
           r.players, r.heard, r.status, r.reason, r.asked_at, r.decided_at, r.used_at,
           (select count(*)::int from public.team_start_requests o where o.player_id = r.player_id and o.asked_at < r.asked_at),
           public.runs_open_team(r.player_id, null),
           -- Open teams with the same name, whatever the capitals, spaces and dots.
           coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name, 'captain', c.full_name) order by t.created_at)
                       from public.teams t join public.profiles c on c.id = t.captain_id
                      where t.closed_at is null and r.status in ('pending', 'waitlisted')
                        and regexp_replace(lower(t.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(r.team_name), '[^a-z0-9]', '', 'g')),
                    '[]'::jsonb)
      from public.team_start_requests r join public.profiles p on p.id = r.player_id
     where p.deleted_at is null and p.banned_at is null
       and case coalesce(p_filter, 'open') when 'open' then r.status = 'pending' when 'list' then r.status = 'waitlisted'
                else r.status in ('approved', 'declined') end
     -- Waiting: the oldest first. Answered: the newest first.
     order by case when r.status in ('pending', 'waitlisted') then r.asked_at end, r.decided_at desc
     limit 200;
end;
$$;

-- The ready-made reasons (the same words are in shared/team-requests.ts; a unit test compares them).
create function public.team_decline_text(p_key text) returns text
language sql immutable set search_path = public as $$
  select case p_key
    when 'exists' then 'Your team is already on CricSplit. Ask your captain to add you.'
    when 'details' then 'We couldn''t confirm your team''s details.'
    when 'test' then 'This looks like a duplicate or test request.'
  end
$$;

-- p_answer: approve, wait or decline. Returns false if it was already answered (a double tap).
create function public.admin_answer_team_request(p_request uuid, p_answer text, p_reason text default null, p_note text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.team_start_requests; p public.profiles; v_note text; v_text text; v_status text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_answer is null or p_answer not in ('approve', 'wait', 'decline') then raise exception 'Choose Approve, Not yet or Decline'; end if;
  select * into r from public.team_start_requests where id = p_request for update;
  if not found then raise exception 'Request not found'; end if;
  if r.status not in ('pending', 'waitlisted') or (p_answer = 'wait' and r.status = 'waitlisted') then return false; end if;
  select * into p from public.profiles where id = r.player_id;

  if p_answer = 'approve' then
    if p.deleted_at is not null or public.standing_of(p.id) <> 'ok' or p.on_hold_until > now() then
      raise exception 'This player''s account is on hold, banned or deleted, so he can''t start a team';
    end if;
    if not p.can_create_teams then
      raise exception 'You''ve stopped this player starting teams. Allow it again under Players first';
    end if;
    if public.app_open('one_team_only') and not p.is_admin and public.runs_open_team(p.id, null) then
      raise exception 'This player already runs a team, so he couldn''t use the approval';
    end if;
  elsif p_answer = 'decline' then
    -- One line each: WhatsApp refuses line breaks inside a value.
    v_note := public.clean_free_text(p_note, 120);
    if public.has_link(v_note) then
      perform public.deny('Web links, email addresses and UPI IDs aren''t allowed here: this text goes into WhatsApp messages');
    end if;
    if p_reason = 'other' then
      if v_note is null or length(v_note) < 5 then raise exception 'Write the reason in the note (at least 5 characters)'; end if;
      v_text := v_note;
    else
      v_text := public.team_decline_text(p_reason);
      if v_text is null then raise exception 'Choose a reason'; end if;
      v_text := v_text || coalesce(' ' || v_note, '');
    end if;
  end if;

  v_status := case p_answer when 'approve' then 'approved' when 'wait' then 'waitlisted' else 'declined' end;
  update public.team_start_requests set status = v_status, reason = v_text, decided_at = now() where id = r.id;

  perform public.notify(r.player_id, 'team_request_' || v_status,
    case v_status when 'approved' then 'You can start ' || r.team_name
                  when 'waitlisted' then r.team_name || ' is on our list'
                  else 'Your request to start ' || r.team_name || ' wasn''t approved' end,
    case v_status when 'approved' then 'Your request was approved. Tap to set up your team.'
                  when 'waitlisted' then 'We''re letting teams in a few at a time. We''ll tell you as soon as you can start.'
                  else v_text end,
    '/teams/new');
  -- WhatsApp and email. The team's name, then the reason on a second line (neither can hold a line break itself).
  insert into public.account_notices (player_id, kind, detail)
  values (r.player_id, 'team_request_' || v_status, r.team_name || coalesce(E'\n' || v_text, ''));
  perform public.admin_log(null, 'admin_answer_team_request', 'team_start_requests', r.id,
    jsonb_build_object('answer', v_status, 'team', r.team_name));
  return true;
end;
$$;

-- The bell for these is written above, so the account notices' own bell ("Your UPI ID was changed" …) skips them.
drop trigger notify_account on public.account_notices;
create trigger notify_account after insert on public.account_notices
  for each row when (new.kind not like 'team\_request\_%') execute function public.notify_account();

-- -----------------------------------------------------------------------------
-- Starting the team
-- -----------------------------------------------------------------------------
-- As before, plus: an approved request gets its owner past the "new teams are off" switch, once.
create or replace function public.guard_creation() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_used boolean := false;
begin
  if public.is_admin_account() then return new; end if;
  if tg_table_name = 'teams' then
    if not public.can_i_create_teams() then
      perform public.deny('You can''t start new teams. Ask the admin if you need one');
    end if;
    -- Two taps at once: the second waits here, then finds it used.
    update public.team_start_requests set used_at = now()
     where player_id = public.me() and status = 'approved' and used_at is null;
    v_used := found;
    if not public.app_open('teams_open') and not v_used then
      perform public.deny('New teams start by request for now. Open Start a team on cricsplit.com to send yours');
    end if;
    if not v_used then
      -- Teams are open to everyone and he started one: nothing left to answer.
      update public.team_start_requests set status = 'approved', decided_at = now(), used_at = now()
       where player_id = public.me() and status in ('pending', 'waitlisted');
    end if;
  end if;
  if tg_table_name = 'matches' and not public.app_open('matches_open') then
    perform public.deny('Adding new matches is paused while CricSplit is being tested. It opens soon');
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Keeping it tidy
-- -----------------------------------------------------------------------------
-- A deleted account's requests go with it.
create function public.forget_team_start_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.team_start_requests where player_id = new.id;
    delete from public.account_notices where player_id = new.id and kind like 'team\_request\_%';
  end if;
  return null;
end;
$$;
create trigger forget_team_start_requests after update of deleted_at on public.profiles
  for each row execute function public.forget_team_start_requests();

-- Nightly: finished requests (declined, or approved and used) and their sent messages go after 90 days.
create function public.cron_forget_team_start_requests() returns void
language sql security definer set search_path = public as $$
  delete from public.team_start_requests
   where (status = 'declined' and decided_at < now() - interval '90 days') or used_at < now() - interval '90 days';
  delete from public.account_notices where kind like 'team\_request\_%' and claimed_at < now() - interval '90 days';
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
do $f$
declare f text;
begin
  foreach f in array array['team_start_problem(uuid)', 'team_decline_text(text)', 'forget_team_start_requests()',
    'cron_forget_team_start_requests()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['my_team_start()', 'team_start_approved()', 'ask_to_start_team(text, text, int, text)',
    'admin_team_requests(text)', 'admin_answer_team_request(uuid, text, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $f$;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-team-start-requests';
  perform cron.schedule('cricsplit-team-start-requests', '40 22 * * *', 'select public.cron_forget_team_start_requests()');
exception when others then
  raise notice 'Team request clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
