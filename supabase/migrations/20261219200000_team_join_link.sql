-- =============================================================================
-- Team join link (owner, 19 Dec 2026; docs/NEXT-BUILDS.md W27).
--
--  * The captain makes a link and posts it in the team's WhatsApp group. It works for 7 days, or until he switches it
--    off. One live link per team; switching it off and sharing again makes a new one, and the old one stays dead.
--  * Anyone with the link sees the team's name and logo only: never players, dues or numbers. A dead link shows nothing.
--  * A logged-in player taps "Ask to join". Only the captain approves or declines (not the treasurer, not the admin).
--    Nobody joins by having the link alone. A number the captain already added is in the team once he logs in, as before.
--  * Holds and bans apply (asking and being approved), and so does the team's size limit (when approving).
--  * Limits: 5 requests a day per person, 50 waiting per team, and 7 days before asking a team again after a decline.
--  * The captain gets a bell for each request; the player gets a bell either way, with no reason after a decline.
--  * Approving doesn't use up the captain's "20 players an hour": that limit is there because adding a number sends a
--    WhatsApp invite, and someone who asks is already registered.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create table public.team_join_links (
  team_id    uuid primary key references public.teams (id) on delete cascade,
  token      text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.team_join_links enable row level security;
revoke all on public.team_join_links from anon, authenticated;

create table public.team_join_requests (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  asked_at   timestamptz not null default now(),
  decided_at timestamptz
);
create unique index team_join_requests_one_pending on public.team_join_requests (team_id, player_id) where status = 'pending';
create index on public.team_join_requests (team_id, player_id, decided_at);
create index on public.team_join_requests (player_id);
alter table public.team_join_requests enable row level security;
revoke all on public.team_join_requests from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values ('join_request', 5, interval '1 day')
on conflict (action) do nothing;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back', 'join_request', 'join_declined'));

-- -----------------------------------------------------------------------------
-- The captain: the link
-- -----------------------------------------------------------------------------
-- The live link, or nothing.
create function public.team_join_link(p_team uuid) returns table (token text, expires_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can share the join link'); end if;
  return query select l.token, l.expires_at from public.team_join_links l join public.teams t on t.id = l.team_id
                where l.team_id = p_team and l.expires_at > now() and t.closed_at is null;
end;
$$;

-- The live link if there is one, else a new one for 7 days.
create function public.share_join_link(p_team uuid) returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_closed timestamptz;
begin
  perform public.require_me();
  if not public.is_captain(p_team) then perform public.deny('Only the captain can share the join link'); end if;
  -- Locked, so a double tap makes one link.
  select t.closed_at into v_closed from public.teams t where t.id = p_team for update;
  if v_closed is not null then raise exception 'This team is closed. Reopen it to add players'; end if;
  if not exists (select 1 from public.team_join_links l where l.team_id = p_team and l.expires_at > now()) then
    delete from public.team_join_links l where l.team_id = p_team;
    insert into public.team_join_links (team_id, token, expires_at)
    values (p_team, translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'), now() + interval '7 days');
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (p_team, public.me(), 'join_link_on', 'teams', p_team, '{}');
  end if;
  return query select l.token, l.expires_at from public.team_join_links l where l.team_id = p_team;
end;
$$;

create function public.stop_join_link(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_me();
  if not public.is_captain(p_team) then perform public.deny('Only the captain can switch off the join link'); end if;
  delete from public.team_join_links where team_id = p_team;
  if found then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (p_team, public.me(), 'join_link_off', 'teams', p_team, '{}');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- The player: what the link shows, and asking
-- -----------------------------------------------------------------------------
-- Logged out: the team's name and logo. Logged in: also where he stands with this team.
create function public.join_link_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_team public.teams; v_me uuid := public.me(); v_out jsonb; v_again timestamptz;
begin
  select t.* into v_team from public.team_join_links l join public.teams t on t.id = l.team_id
   where length(coalesce(p_token, '')) between 20 and 40 and l.token = p_token and l.expires_at > now() and t.closed_at is null;
  if not found then return jsonb_build_object('found', false); end if;
  v_out := jsonb_build_object('found', true, 'team_name', v_team.name, 'logo_url', v_team.logo_url, 'state', 'open');
  if v_me is null then return v_out; end if;
  if exists (select 1 from public.team_members where team_id = v_team.id and player_id = v_me and status = 'active') then
    return v_out || jsonb_build_object('state', 'member', 'team_id', v_team.id);
  end if;
  if exists (select 1 from public.team_join_requests where team_id = v_team.id and player_id = v_me and status = 'pending') then
    return v_out || jsonb_build_object('state', 'pending');
  end if;
  select max(decided_at) + interval '7 days' into v_again from public.team_join_requests
   where team_id = v_team.id and player_id = v_me and status = 'declined';
  if v_again > now() then return v_out || jsonb_build_object('state', 'declined', 'again_at', v_again); end if;
  return v_out;
end;
$$;

-- Returns 'member' (already in the team) or 'pending' (asked, now or before).
create function public.ask_to_join(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v jsonb; v_team uuid; v_captain uuid; v_name text;
begin
  v := public.join_link_info(p_token);
  if not (v ->> 'found')::boolean then
    raise exception 'This link has expired or was switched off. Ask your captain for a new one';
  end if;
  if v ->> 'state' in ('member', 'pending') then return v ->> 'state'; end if;
  if v ->> 'state' = 'declined' then
    perform public.deny('Your captain didn''t accept your last request. You can ask again from '
      || to_char((v ->> 'again_at')::timestamptz at time zone 'Asia/Kolkata', 'FMDD Mon'));
  end if;
  if not exists (select 1 from public.profiles where id = v_me and phone is not null and history_consent_at is not null) then
    perform public.deny('Finish setting up your account first, then ask to join');
  end if;
  select l.team_id, t.captain_id, t.name into v_team, v_captain, v_name
    from public.team_join_links l join public.teams t on t.id = l.team_id where l.token = p_token;
  if (select count(*) from public.team_join_requests where team_id = v_team and status = 'pending') >= 50 then
    perform public.deny('This team has too many requests waiting. Ask your captain to add your number instead');
  end if;
  perform public.rate_limit('join_request');
  insert into public.team_join_requests (team_id, player_id) values (v_team, v_me)
  on conflict (team_id, player_id) where status = 'pending' do nothing;
  if found then
    perform public.notify(v_captain, 'join_request',
      (select coalesce(public.notif_text(full_name, 50), 'A player') from public.profiles where id = v_me) || ' wants to join ' || v_name,
      'Approve or decline on the team profile.', '/teams/' || v_team || '/players', v_team);
  end if;
  return 'pending';
end;
$$;

-- Requests I've sent that are still waiting (Home shows them).
create function public.my_join_requests() returns table (team_name text, logo_url text, asked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.name, t.logo_url, r.asked_at
    from public.team_join_requests r join public.teams t on t.id = r.team_id
   where r.player_id = public.me() and r.status = 'pending' and t.closed_at is null
   order by r.asked_at desc
$$;

-- -----------------------------------------------------------------------------
-- The captain: who's asking, approve, decline
-- -----------------------------------------------------------------------------
create function public.team_join_requests_list(p_team uuid)
returns table (id uuid, full_name text, avatar_url text, phone_masked text, asked_at timestamptz, played_before boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can see who wants to join'); end if;
  return query
    select r.id, p.full_name, p.avatar_url, public.mask_phone(p.phone), r.asked_at,
           exists (select 1 from public.team_members m where m.team_id = r.team_id and m.player_id = r.player_id)
      from public.team_join_requests r join public.profiles p on p.id = r.player_id
     where r.team_id = p_team and r.status = 'pending' and p.banned_at is null and p.deleted_at is null
     order by r.asked_at;
end;
$$;

-- Returns false if someone already answered it (a double tap, or he was added by number meanwhile).
create function public.answer_join_request(p_request uuid, p_approve boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.team_join_requests; t public.teams; v_max int;
begin
  perform public.require_me();
  select * into r from public.team_join_requests where id = p_request;
  if not found or not public.is_captain(r.team_id) then perform public.deny('Only the captain can answer this'); end if;
  -- The team first (as share_join_link does), so two approvals can't both take the last place.
  select * into t from public.teams where id = r.team_id for update;
  select * into r from public.team_join_requests where id = p_request for update;
  if not found or r.status <> 'pending' then return false; end if;

  if not coalesce(p_approve, false) then
    update public.team_join_requests set status = 'declined', decided_at = now() where id = r.id;
    perform public.notify(r.player_id, 'join_declined', 'Your request to join ' || t.name || ' wasn''t accepted', '', null, t.id);
    return true;
  end if;

  if t.closed_at is not null then raise exception 'This team is closed. Reopen it to add players'; end if;
  if not exists (select 1 from public.profiles where id = r.player_id and deleted_at is null
                  and coalesce(on_hold_until, '-infinity') <= now()) or public.standing_of(r.player_id) <> 'ok' then
    perform public.deny('This player can''t join a team right now');
  end if;
  v_max := coalesce(t.max_players, 50);
  if (select count(*) from public.team_members where team_id = t.id and status = 'active') >= v_max then
    perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
      'or email hello@cricsplit.com to raise the limit', v_max));
  end if;
  -- Marked approved first: the "Added to" bell then says the request was approved.
  update public.team_join_requests set status = 'approved', decided_at = now() where id = r.id;
  insert into public.team_members (team_id, player_id) values (t.id, r.player_id)
  on conflict (team_id, player_id) do update set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- Keeping requests in step
-- -----------------------------------------------------------------------------
-- As before, plus: "approved your request" when that's how he got in.
create or replace function public.notify_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_team text := (select name from public.teams where id = new.team_id); v_by text;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'removed') then
    v_by := (select public.notif_first_name(public.me()));
    if exists (select 1 from public.team_join_requests where team_id = new.team_id and player_id = new.player_id
                and status = 'approved' and decided_at = now()) then
      perform public.notify(new.player_id, 'team_added', 'You''re in ' || v_team,
        coalesce(v_by || ' approved your request to join.', 'Your request to join was approved.'),
        '/teams/' || new.team_id, new.team_id);
    else
      perform public.notify(new.player_id, 'team_added', 'Added to ' || v_team,
        coalesce(v_by || ' added you to the team.', 'You were added to the team.'),
        '/teams/' || new.team_id, new.team_id);
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'removed' then
    perform public.notify(new.player_id, 'team_removed', 'Removed from ' || v_team,
      'You''re no longer in this team. Anything you owe it still counts.', '/teams/' || new.team_id, new.team_id);
  end if;
  return null;
end;
$$;

-- Added by number while his request was waiting: nothing left to answer. (Runs after notify_member, by name.)
create function public.settle_join_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' then
    update public.team_join_requests set status = 'approved', decided_at = now()
     where team_id = new.team_id and player_id = new.player_id and status = 'pending';
  end if;
  return null;
end;
$$;
create trigger settle_join_request after insert or update of status on public.team_members
  for each row execute function public.settle_join_request();

-- A deleted account's requests go with it.
create function public.forget_join_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.team_join_requests where player_id = new.id;
  end if;
  return null;
end;
$$;
create trigger forget_join_requests after update of deleted_at on public.profiles
  for each row execute function public.forget_join_requests();

-- Nightly: dead links, requests nobody answered in 30 days, and answers older than 90 days.
create function public.cron_forget_join_requests() returns void
language sql security definer set search_path = public as $$
  delete from public.team_join_links where expires_at < now();
  delete from public.team_join_requests
   where (status = 'pending' and asked_at < now() - interval '30 days')
      or (status <> 'pending' and decided_at < now() - interval '90 days');
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
do $f$
declare f text;
begin
  foreach f in array array['settle_join_request()', 'forget_join_requests()', 'cron_forget_join_requests()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['team_join_link(uuid)', 'share_join_link(uuid)', 'stop_join_link(uuid)', 'ask_to_join(text)',
    'my_join_requests()', 'team_join_requests_list(uuid)', 'answer_join_request(uuid, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $f$;
-- The only one a logged-out visitor may call: a team's name and logo, for someone who has its link.
revoke execute on function public.join_link_info(text) from public;
grant execute on function public.join_link_info(text) to anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-join-requests';
  perform cron.schedule('cricsplit-join-requests', '35 22 * * *', 'select public.cron_forget_join_requests()');
exception when others then
  raise notice 'Join request clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
