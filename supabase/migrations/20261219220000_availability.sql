-- =============================================================================
-- Who's playing (owner, 19 Dec 2026; docs/NEXT-BUILDS.md W28, part 1).
--
--  * Before a match the captain asks who's playing. Players answer In, Out or Maybe until the reply-by time; after it
--    only the captain can change answers. He can answer for a player at any time (the answer then says so).
--  * Admin switch "Captains can ask who's playing" (availability_open), OFF by default. While off, the database refuses
--    asking, changing, cancelling and answering, and shows nothing. Nothing is deleted; it all comes back when switched on.
--  * Only current players of the team see a question, its names and counts. No phone numbers, dues or Form anywhere.
--  * An answer makes nobody owe money. Answers live in their own table, never in match_participants (that list decides
--    who shares the costs). The captain or treasurer makes the match, with the players he ticks, through create_match.
--  * Limits: 3 open questions per team; 10 questions a day per captain; 200 answers an hour per person.
--  * Bells: asked and cancelled. No WhatsApp.
--  * Questions and their answers are deleted 30 days after the match date.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open', 'reverse_open',
                 'availability_open'));
insert into public.app_settings (key, on_value) values ('availability_open', false) on conflict (key) do nothing;

create table public.availability_questions (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  opponent     text not null,
  venue        text not null,
  match_date   date not null,
  start_time   time not null,
  needed       int  not null default 11 check (needed between 2 and 30),
  reply_by     timestamptz not null,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  -- The match made from it. A deleted draft opens the question again.
  match_id     uuid unique references public.matches (id) on delete set null
);
create index on public.availability_questions (team_id, match_date);
create index on public.availability_questions (match_date);
create index on public.availability_questions (created_by);
alter table public.availability_questions enable row level security;
revoke all on public.availability_questions from anon, authenticated;

create table public.availability_answers (
  question_id uuid not null references public.availability_questions (id) on delete cascade,
  player_id   uuid not null references public.profiles (id) on delete cascade,
  answer      text not null check (answer in ('in', 'out', 'maybe')),
  by_captain  boolean not null default false,
  -- When this answer was first given: saying the same thing again keeps it.
  answered_at timestamptz not null default now(),
  primary key (question_id, player_id)
);
create index on public.availability_answers (player_id);
alter table public.availability_answers enable row level security;
revoke all on public.availability_answers from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values
  ('ask_availability', 10, interval '1 day'), ('answer_availability', 200, interval '1 hour')
on conflict (action) do nothing;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back', 'join_request', 'join_declined', 'availability_asked', 'availability_cancelled'));

-- -----------------------------------------------------------------------------
-- Helpers (database only)
-- -----------------------------------------------------------------------------
-- Is the feature on? (A missing row counts as off.)
create function public.availability_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'availability_open'), false)
$$;

create function public.require_availability() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.availability_allowed() then perform public.deny('Who''s playing is switched off right now'); end if;
end;
$$;

-- "Sat 26 Dec, 7:30 am".
create function public.availability_when(p_date date, p_time time) returns text
language sql immutable set search_path = public as $$
  select to_char(p_date + p_time, 'Dy FMDD Mon, FMHH12:MI ') || lower(to_char(p_date + p_time, 'AM'))
$$;

-- The same checks for asking and changing. p_old: the reply-by time already saved (may stay, even once passed).
create function public.check_availability(p_date date, p_time time, p_needed int, p_reply_by timestamptz, p_old timestamptz)
returns void
language plpgsql stable security definer set search_path = public as $$
declare v_start timestamptz := (p_date + p_time) at time zone 'Asia/Kolkata';
begin
  if p_date is null or p_time is null then raise exception 'Pick the match date and start time'; end if;
  if v_start <= now() then raise exception 'Pick a match that hasn''t started yet'; end if;
  if p_date > (now() at time zone 'Asia/Kolkata')::date + 180 then raise exception 'Pick a date in the next 6 months'; end if;
  if p_needed is null or p_needed not between 2 and 30 then raise exception 'Players needed must be between 2 and 30'; end if;
  if p_reply_by is null then raise exception 'Pick when players should reply by'; end if;
  if p_reply_by > v_start then raise exception 'The reply-by time must be before the match starts'; end if;
  if p_reply_by <= now() and p_reply_by is distinct from p_old then
    raise exception 'Pick a reply-by time that hasn''t passed';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- The captain: ask, change, cancel
-- -----------------------------------------------------------------------------
create function public.ask_availability(
  p_team uuid, p_opponent text, p_venue text, p_match_date date, p_start_time time, p_needed int, p_reply_by timestamptz
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me(); t public.teams; v_id uuid; v_opponent text; v_venue text; p uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can ask who''s playing'); end if;
  perform public.require_availability();
  -- Locked, so a double tap can't ask twice or pass the limit.
  select * into t from public.teams where id = p_team for update;
  if t.closed_at is not null then raise exception 'This team is closed. Reopen it to ask who''s playing'; end if;
  v_opponent := public.clean_team_name(p_opponent, 'The opponent''s name');
  v_venue := public.clean_ground(p_venue);
  perform public.check_availability(p_match_date, p_start_time, p_needed, p_reply_by, null);
  if exists (select 1 from public.availability_questions where team_id = p_team and cancelled_at is null and match_id is null
              and match_date = p_match_date and start_time = p_start_time and lower(opponent) = lower(v_opponent)) then
    raise exception 'You''ve already asked about this match';
  end if;
  if (select count(*) from public.availability_questions where team_id = p_team and cancelled_at is null
        and match_id is null and match_date >= v_today) >= 3 then
    raise exception 'You can ask about 3 matches at a time. Call one off first';
  end if;
  perform public.rate_limit('ask_availability');
  insert into public.availability_questions (team_id, opponent, venue, match_date, start_time, needed, reply_by, created_by)
  values (p_team, v_opponent, v_venue, p_match_date, p_start_time, p_needed, p_reply_by, v_me) returning id into v_id;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (p_team, v_me, 'availability_asked', 'availability_questions', v_id, '{}');
  for p in select player_id from public.team_members where team_id = p_team and status = 'active' loop
    perform public.notify(p, 'availability_asked', 'Are you playing? ' || t.name || ' vs ' || v_opponent,
      public.availability_when(p_match_date, p_start_time) || ' at ' || v_venue || '. Reply by '
        || public.india_time(p_reply_by) || '.', '/playing/' || v_id, p_team);
  end loop;
  return v_id;
end;
$$;

create function public.change_availability(
  p_question uuid, p_opponent text, p_venue text, p_match_date date, p_start_time time, p_needed int, p_reply_by timestamptz
) returns void
language plpgsql security definer set search_path = public as $$
declare q public.availability_questions;
begin
  perform public.require_me();
  select * into q from public.availability_questions where id = p_question for update;
  if not found or not public.is_captain(q.team_id) then perform public.deny('Only the captain can change this'); end if;
  perform public.require_availability();
  if q.cancelled_at is not null then raise exception 'You called this match off. Ask again instead'; end if;
  if q.match_id is not null then raise exception 'The match is already made. Change it there'; end if;
  if exists (select 1 from public.teams where id = q.team_id and closed_at is not null) then raise exception 'This team is closed'; end if;
  perform public.check_availability(p_match_date, p_start_time, p_needed, p_reply_by, q.reply_by);
  update public.availability_questions
     set opponent = public.clean_team_name(p_opponent, 'The opponent''s name'), venue = public.clean_ground(p_venue),
         match_date = p_match_date, start_time = p_start_time, needed = p_needed, reply_by = p_reply_by
   where id = q.id;
end;
$$;

-- A second tap does nothing.
create function public.cancel_availability(p_question uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.availability_questions; v_team text; p uuid;
begin
  perform public.require_me();
  select * into q from public.availability_questions where id = p_question for update;
  if not found or not public.is_captain(q.team_id) then perform public.deny('Only the captain can call this off'); end if;
  perform public.require_availability();
  if q.match_id is not null then raise exception 'The match is already made. Delete it there if it isn''t happening'; end if;
  if q.cancelled_at is not null then return; end if;
  update public.availability_questions set cancelled_at = now() where id = q.id;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (q.team_id, public.me(), 'availability_cancelled', 'availability_questions', q.id, '{}');
  -- An old question he is only tidying away tells nobody.
  if q.match_date < (now() at time zone 'Asia/Kolkata')::date then return; end if;
  select name into v_team from public.teams where id = q.team_id;
  for p in select player_id from public.team_members where team_id = q.team_id and status = 'active' loop
    perform public.notify(p, 'availability_cancelled', 'Called off: ' || v_team || ' vs ' || q.opponent,
      public.availability_when(q.match_date, q.start_time) || ' at ' || q.venue || ' isn''t happening.',
      '/playing/' || q.id, q.team_id);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Answering: a player for himself until the reply-by time; the captain for anyone, until the match is made
-- -----------------------------------------------------------------------------
create function public.answer_availability(p_question uuid, p_answer text, p_player uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me(); v_player uuid := coalesce(p_player, v_me);
  q public.availability_questions; v_captain boolean;
begin
  perform public.require_availability();
  -- Shared lock: an answer can't slip in while the match is being made or the question cancelled.
  select * into q from public.availability_questions where id = p_question for share;
  if not found or not exists (select 1 from public.team_members where team_id = q.team_id and player_id = v_me and status = 'active') then
    perform public.deny('Only players in this team can answer');
  end if;
  v_captain := public.is_captain(q.team_id);
  if v_player <> v_me and not v_captain then perform public.deny('Only the captain can answer for someone else'); end if;
  if not exists (select 1 from public.team_members where team_id = q.team_id and player_id = v_player and status = 'active') then
    perform public.deny('That player isn''t in this team');
  end if;
  if p_answer is null or p_answer not in ('in', 'out', 'maybe') then raise exception 'Pick In, Out or Maybe'; end if;
  if q.cancelled_at is not null then raise exception 'The captain called this match off'; end if;
  if q.match_id is not null then raise exception 'The match is already made, so answers are closed'; end if;
  if exists (select 1 from public.teams where id = q.team_id and closed_at is not null) then raise exception 'This team is closed'; end if;
  if not v_captain and now() > q.reply_by then
    raise exception 'Replies closed on %. Tell your captain if your answer has changed', public.india_time(q.reply_by);
  end if;
  perform public.rate_limit('answer_availability');
  insert into public.availability_answers as a (question_id, player_id, answer, by_captain)
  values (q.id, v_player, p_answer, v_player <> v_me)
  on conflict (question_id, player_id) do update
    set answer = excluded.answer, by_captain = excluded.by_captain,
        answered_at = case when a.answer = excluded.answer then a.answered_at else now() end;
end;
$$;

-- -----------------------------------------------------------------------------
-- Reading: current players of the team only
-- -----------------------------------------------------------------------------
-- Open questions in one team, or (p_team null) in all my teams. The captain and treasurer also keep seeing their own
-- team's after the match date, until the match is made (asked by team only, so Home stays short).
create function public.my_availability(p_team uuid default null)
returns table (id uuid, team_id uuid, team_name text, opponent text, venue text, match_date date, start_time time,
               needed int, reply_by timestamptz, my_answer text, in_count int, out_count int, maybe_count int, waiting_count int)
language sql stable security definer set search_path = public as $$
  select q.id, q.team_id, t.name, q.opponent, q.venue, q.match_date, q.start_time, q.needed, q.reply_by,
         max(a.answer) filter (where m.player_id = public.me()),
         (count(*) filter (where a.answer = 'in'))::int, (count(*) filter (where a.answer = 'out'))::int,
         (count(*) filter (where a.answer = 'maybe'))::int, (count(*) filter (where a.answer is null))::int
    from public.availability_questions q
    join public.teams t on t.id = q.team_id and t.closed_at is null
    join public.team_members mine on mine.team_id = q.team_id and mine.player_id = public.me() and mine.status = 'active'
    join public.team_members m on m.team_id = q.team_id and m.status = 'active'
    left join public.availability_answers a on a.question_id = q.id and a.player_id = m.player_id
   where public.availability_allowed() and q.cancelled_at is null and q.match_id is null
     and (p_team is null or q.team_id = p_team)
     and (q.match_date >= (now() at time zone 'Asia/Kolkata')::date or (p_team is not null and public.is_manager(q.team_id)))
   group by q.id, t.name
   order by q.match_date, q.start_time, q.created_at
$$;

-- One question with everyone's answer. {"found": false} for anyone else, a wrong id, or while switched off: they can't be
-- told apart.
create function public.availability_question(p_question uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q public.availability_questions; t public.teams; v_me uuid := public.me();
begin
  select * into q from public.availability_questions where id = p_question;
  if not found or v_me is null or not public.availability_allowed()
     or not exists (select 1 from public.team_members where team_id = q.team_id and player_id = v_me and status = 'active') then
    return jsonb_build_object('found', false);
  end if;
  select * into t from public.teams where id = q.team_id;
  return jsonb_build_object('found', true, 'id', q.id, 'team_id', q.team_id, 'team_name', t.name, 'opponent', q.opponent,
    'venue', q.venue, 'match_date', q.match_date, 'start_time', q.start_time, 'needed', q.needed, 'reply_by', q.reply_by,
    'replies_open', now() <= q.reply_by, 'me', v_me,
    'state', case when q.cancelled_at is not null then 'cancelled' when q.match_id is not null then 'made'
                  when t.closed_at is not null then 'closed' else 'open' end,
    'match_id', case when public.is_manager(q.team_id) then q.match_id end,
    'is_captain', public.is_captain(q.team_id), 'is_manager', public.is_manager(q.team_id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('player_id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url,
                         'answer', a.answer, 'by_captain', coalesce(a.by_captain, false)) order by lower(p.full_name), p.id), '[]')
                  from public.team_members m join public.profiles p on p.id = m.player_id
                  left join public.availability_answers a on a.question_id = q.id and a.player_id = m.player_id
                 where m.team_id = q.team_id and m.status = 'active'));
end;
$$;

-- -----------------------------------------------------------------------------
-- The match: the usual draft, made by create_match with the players ticked there, and the question closes
-- -----------------------------------------------------------------------------
create function public.create_match_from_question(
  p_question uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare q public.availability_questions; v_match uuid;
begin
  select * into q from public.availability_questions where id = p_question for update;
  if not found or not public.is_manager(q.team_id) then perform public.deny('Only the captain or treasurer can create matches'); end if;
  if q.match_id is not null then raise exception 'This match was already made'; end if;
  if q.cancelled_at is not null then raise exception 'This match was called off. Use New match instead'; end if;
  v_match := public.create_match(q.team_id, p_match_date, p_opponent, p_venue, p_players);
  update public.availability_questions set match_id = v_match where id = q.id;
  return v_match;
end;
$$;

-- -----------------------------------------------------------------------------
-- Clean-up
-- -----------------------------------------------------------------------------
-- A deleted account's answers go with it.
create function public.forget_availability() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.availability_answers where player_id = new.id;
  return null;
end;
$$;
create trigger forget_availability after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.forget_availability();

-- Nightly: questions (and their answers) 30 days after the match date.
create function public.cron_forget_availability() returns void
language sql security definer set search_path = public as $$
  delete from public.availability_questions where match_date < (now() at time zone 'Asia/Kolkata')::date - 30;
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
do $f$
declare f text;
begin
  foreach f in array array['availability_allowed()', 'require_availability()', 'availability_when(date, time)',
    'check_availability(date, time, int, timestamptz, timestamptz)', 'forget_availability()', 'cron_forget_availability()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['ask_availability(uuid, text, text, date, time, int, timestamptz)',
    'change_availability(uuid, text, text, date, time, int, timestamptz)', 'cancel_availability(uuid)',
    'answer_availability(uuid, text, uuid)', 'my_availability(uuid)', 'availability_question(uuid)',
    'create_match_from_question(uuid, date, text, text, uuid[])'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $f$;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-availability';
  perform cron.schedule('cricsplit-availability', '40 22 * * *', 'select public.cron_forget_availability()');
exception when others then
  raise notice 'Who''s playing clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
