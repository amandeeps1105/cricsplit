-- =============================================================================
-- Security hardening (agreed 19 Nov 2026, fixes 1, 2, 3, 4 and 6)
--
-- 1. Clean text. Everything people type that others see is tidied before it's
--    saved: letters normalised (NFKC), hidden characters removed (zero-width,
--    direction marks, soft hyphens), line breaks, tabs and repeated spaces
--    squashed to one space. Names (players and teams) may not mix alphabets,
--    e.g. English letters with lookalike Russian or Greek ones. The same name
--    as someone else is still fine.
-- 2. No links where our WhatsApp messages repeat the text: player names, team
--    names, opponents, and the reasons on extra costs and refunds refuse web
--    addresses, email addresses and UPI IDs, so nobody can use CricSplit's
--    WhatsApp number to send people somewhere else.
-- 3. The reminder job's key is compared through a hash, so the time a wrong
--    guess takes says nothing about the real key.
-- 4. The two Form views run with the reader's own permissions, so they can
--    never skip the row rules, even if someone grants access to them later.
-- 6. Limits on repeated actions, per person: submitting payments for review,
--    adding players (each sends a WhatsApp invite), starting teams, adding
--    matches and questioning extra costs. The admin is not limited. Limits
--    live in rate_limits so they can be changed without new code.
-- Existing text is left as it is; the rules apply from the next save.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1 and 2: cleaning and checks
-- ---------------------------------------------------------------------------
-- Hidden characters: soft hyphen, Arabic letter mark, Mongolian vowel separator,
-- zero-width space/joiners, direction marks and embeddings, word joiner and
-- invisible operators, isolates, byte-order mark.
create function public.clean_line(p text) returns text
language sql immutable parallel safe set search_path = public as $$
  select btrim(regexp_replace(
           regexp_replace(normalize(p, NFKC),
             '[­؜᠎​-‏‪-‮⁠-⁤⁦-⁯﻿]', '', 'g'),
           '[[:space:][:cntrl:]]+', ' ', 'g'))
$$;

-- Announcements keep their line breaks (at most one empty line in a row).
create function public.clean_multiline(p text) returns text
language sql immutable parallel safe set search_path = public as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           normalize(p, NFKC),
           '[­؜᠎​-‏‪-‮⁠-⁤⁦-⁯﻿]', '', 'g'),
           '\r\n?', E'\n', 'g'),
           '[\u0001-\u0009\u000B-\u001F\u007F]+', ' ', 'g'),
           ' *\n *', E'\n', 'g'),
           '\n{3,}', E'\n\n', 'g'), E' \n')
$$;

-- A web address, an email address or a UPI ID.
create function public.has_link(p text) returns boolean
language sql immutable parallel safe set search_path = public as $$
  select coalesce(p, '') ~* '(https?:|www\.|upi:|[a-z0-9-]+\.(com|in|net|org|io|co|me|ly|xyz|app|link|info|biz|online|site|top|click|live|shop|store|pro|us|uk|gg|to|cc|tk|ai|dev)([^a-z0-9]|$)|[a-z0-9._-]{2,}@[a-z]{2,})'
$$;

-- English letters together with Greek or Cyrillic (Russian etc.) ones.
create function public.mixed_alphabets(p text) returns boolean
language sql immutable parallel safe set search_path = public as $$
  select coalesce(p, '') ~ '[A-Za-z]' and coalesce(p, '') ~ '[Ͱ-ϿЀ-ԯᴀ-ᵿ]'
$$;

-- A cleaned name: refused if empty, mixing alphabets or holding a link.
create function public.clean_name(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter a name'); end if;
  if public.mixed_alphabets(v) then
    perform public.deny('A name can''t mix alphabets, e.g. English letters with Russian or Greek ones');
  end if;
  if public.has_link(v) then perform public.deny('Web links, email addresses and UPI IDs aren''t allowed in a name'); end if;
  return v;
end;
$$;

-- Cleaned text that our WhatsApp messages repeat: no links.
create function public.clean_message_text(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if public.has_link(v) then
    perform public.deny('Web links, email addresses and UPI IDs aren''t allowed here: this text goes into WhatsApp messages');
  end if;
  return v;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['clean_line(text)', 'clean_multiline(text)', 'has_link(text)', 'mixed_alphabets(text)',
                           'clean_name(text)', 'clean_message_text(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

create function public.clean_profile_text() returns trigger language plpgsql set search_path = public as $$
begin
  if public.me() is null then
    -- A new login creating its own profile (e.g. a Google name): tidy it, never block signing up.
    new.full_name := coalesce(nullif(public.clean_line(new.full_name), ''), 'Player');
  else
    new.full_name := public.clean_name(new.full_name);
  end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of full_name on public.profiles
  for each row execute function public.clean_profile_text();

create function public.clean_team_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.name := public.clean_name(new.name);
  return new;
end $$;
create trigger a_clean_text before insert or update of name on public.teams
  for each row execute function public.clean_team_text();

create function public.clean_match_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.opponent is not null then new.opponent := nullif(public.clean_message_text(new.opponent), ''); end if;
  if new.venue is not null then new.venue := nullif(public.clean_line(new.venue), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of opponent, venue on public.matches
  for each row execute function public.clean_match_text();

create function public.clean_expense_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.description is not null then new.description := public.clean_line(new.description); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of description on public.expenses
  for each row execute function public.clean_expense_text();

create function public.clean_adjustment_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.reason is not null then new.reason := public.clean_message_text(new.reason); end if;
  if new.closed_note is not null then new.closed_note := public.clean_message_text(new.closed_note); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of reason, closed_note on public.match_adjustments
  for each row execute function public.clean_adjustment_text();

create function public.clean_question_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.reason is not null then new.reason := public.clean_line(new.reason); end if;
  if new.answer is not null then new.answer := public.clean_line(new.answer); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of reason, answer on public.adjustment_questions
  for each row execute function public.clean_question_text();

create function public.clean_waive_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.waive_reason is not null then new.waive_reason := nullif(public.clean_line(new.waive_reason), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of waive_reason on public.match_participants
  for each row execute function public.clean_waive_text();

create function public.clean_share_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.adjustment_reason is not null then new.adjustment_reason := nullif(public.clean_line(new.adjustment_reason), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of adjustment_reason on public.expense_shares
  for each row execute function public.clean_share_text();

create function public.clean_payment_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.note is not null then new.note := nullif(public.clean_line(new.note), ''); end if;
  if new.rejected_reason is not null then new.rejected_reason := nullif(public.clean_line(new.rejected_reason), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of note, rejected_reason on public.payments
  for each row execute function public.clean_payment_text();

create function public.clean_transfer_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.note is not null then new.note := nullif(public.clean_line(new.note), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of note on public.money_transfers
  for each row execute function public.clean_transfer_text();

create function public.clean_announcement_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.title := public.clean_line(new.title);
  new.body := public.clean_multiline(new.body);
  return new;
end $$;
create trigger a_clean_text before insert or update of title, body on public.announcements
  for each row execute function public.clean_announcement_text();

-- ---------------------------------------------------------------------------
-- 3: the reminder key, compared through a hash
-- ---------------------------------------------------------------------------
create or replace function public.cron_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_key, '') <> ''
     and extensions.digest(p_key, 'sha256')
       = extensions.digest((select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key'), 'sha256')
$$;
revoke execute on function public.cron_key_ok(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4: views run with the reader's permissions
-- ---------------------------------------------------------------------------
alter view public.score_dues set (security_invoker = true);
alter view public.score_credits set (security_invoker = true);

-- ---------------------------------------------------------------------------
-- 6: limits on repeated actions
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  action    text primary key,
  max_count int not null check (max_count > 0),
  per       interval not null
);
insert into public.rate_limits (action, max_count, per) values
  ('claim_payment', 10, interval '1 hour'),     -- "I've paid" for review
  ('add_player', 60, interval '1 hour'),        -- each sends a WhatsApp invite
  ('create_team', 5, interval '1 day'),
  ('create_match', 20, interval '1 day'),
  ('question', 10, interval '1 hour');          -- questioning an extra cost
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create table public.rate_events (
  actor  uuid not null,
  action text not null,
  at     timestamptz not null default now()
);
create index rate_events_lookup on public.rate_events (actor, action, at);
alter table public.rate_events enable row level security;
revoke all on public.rate_events from anon, authenticated;

create function public.rate_limit(p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); r public.rate_limits;
begin
  if v_me is null or public.is_admin_account() then return; end if;
  select * into r from public.rate_limits where action = p_action;
  if not found then return; end if;
  if (select count(*) from public.rate_events
      where actor = v_me and action = p_action and at > now() - r.per) >= r.max_count then
    perform public.deny('You''re doing that too often. Please wait a while and try again');
  end if;
  insert into public.rate_events (actor, action) values (v_me, p_action);
end;
$$;
revoke execute on function public.rate_limit(text) from public, anon, authenticated;

create function public.limit_claims() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'claimed' then perform public.rate_limit('claim_payment'); end if;
  return new;
end $$;
create trigger limit_actions before insert on public.payments
  for each row execute function public.limit_claims();

create function public.limit_add_player() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The captain joining his own new team isn't "adding a player".
  if new.player_id is distinct from public.me() then perform public.rate_limit('add_player'); end if;
  return new;
end $$;
create trigger limit_actions before insert on public.team_members
  for each row execute function public.limit_add_player();

create function public.limit_create_team() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.rate_limit('create_team');
  return new;
end $$;
create trigger limit_actions before insert on public.teams
  for each row execute function public.limit_create_team();

create function public.limit_create_match() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.rate_limit('create_match');
  return new;
end $$;
create trigger limit_actions before insert on public.matches
  for each row execute function public.limit_create_match();

create function public.limit_question() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.rate_limit('question');
  return new;
end $$;
create trigger limit_actions before insert on public.adjustment_questions
  for each row execute function public.limit_question();

do $f$
declare f text;
begin
  foreach f in array array['clean_profile_text()', 'clean_team_text()', 'clean_match_text()', 'clean_expense_text()',
    'clean_adjustment_text()', 'clean_question_text()', 'clean_waive_text()', 'clean_share_text()', 'clean_payment_text()',
    'clean_transfer_text()', 'clean_announcement_text()', 'limit_claims()', 'limit_add_player()', 'limit_create_team()',
    'limit_create_match()', 'limit_question()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $f$;

-- Keep two days of events.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-rate-events';
  perform cron.schedule('cricsplit-rate-events', '25 22 * * *',
    'delete from public.rate_events where at < now() - interval ''2 days''');
exception when others then
  raise notice 'Rate event clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
