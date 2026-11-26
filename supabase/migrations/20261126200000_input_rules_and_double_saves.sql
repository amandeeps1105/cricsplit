-- =============================================================================
-- Group 1 of the security round (owner, 26 Nov 2026)
--
-- A. Text rules on everything people type (the database decides; the website and
--    app only explain). Text is tidied first (clean_line: letters normalised,
--    hidden characters removed, spaces squashed), then:
--      player names      English letters, spaces and . ' -  (2-50 characters)
--      team / opponent   the same plus numbers                 (2-40 characters)
--      ground            letters, numbers, spaces, . , ' - / ( ) # &  (2-80)
--      everything else   English letters, numbers and simple punctuation,
--                        no emojis or other symbols, with a length limit each
--    No Indian or other scripts anywhere in names (owner's decision). Web links,
--    emails and UPI IDs stay refused where WhatsApp repeats the text.
-- B. A new match needs its opponent and ground. Older matches keep theirs as they
--    are until someone edits them.
-- C. No double saves: the same thing saved twice by the same person within
--    15 seconds (a double tap, a slow network, two tabs) is refused the second
--    time with "That was already saved a moment ago". Saves inside one database
--    transaction (e.g. a write-off over several matches) are never counted as
--    repeats.
-- Existing text is left as it is; the rules apply from the next save.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- A. Text rules
-- ---------------------------------------------------------------------------

-- A player's name. Returns the tidied name or refuses it.
create or replace function public.clean_name(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter a name'); end if;
  if v !~ '^[A-Za-z .''-]+$' then
    perform public.deny('Names can only use English letters, spaces and . '' -');
  end if;
  if v !~ '^[A-Za-z]' or length(regexp_replace(v, '[^A-Za-z]', '', 'g')) < 2 then
    perform public.deny('Enter a name that starts with a letter, at least 2 letters long');
  end if;
  if v ~ '([.''-])\1' then perform public.deny('A name can''t repeat . '' or - like that'); end if;
  if length(v) > 50 then perform public.deny('Keep the name to 50 characters'); end if;
  if public.has_link(v) then perform public.deny('Web links, email addresses and UPI IDs aren''t allowed in a name'); end if;
  return v;
end;
$$;

-- A team's or an opponent's name (numbers allowed, e.g. "Royal XI", "11 Stars").
create or replace function public.clean_team_name(p text, p_what text default 'Team names') returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter a name'); end if;
  if v !~ '^[A-Za-z0-9 .''-]+$' then
    perform public.deny(p_what || ' can only use English letters, numbers, spaces and . '' -');
  end if;
  if v !~ '^[A-Za-z0-9]' or v !~ '[A-Za-z]' or length(v) < 2 then
    perform public.deny('Enter a name with at least one letter, 2 characters or more');
  end if;
  if v ~ '([.''-])\1' then perform public.deny('A name can''t repeat . '' or - like that'); end if;
  if length(v) > 40 then perform public.deny('Keep the name to 40 characters'); end if;
  if public.has_link(v) then perform public.deny('Web links aren''t allowed in a name'); end if;
  return v;
end;
$$;

-- The ground (venue).
create or replace function public.clean_ground(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter the ground'); end if;
  if v !~ '^[A-Za-z0-9 .,''/()#&-]+$' then
    perform public.deny('The ground can only use English letters, numbers, spaces and . , '' - / ( ) # &');
  end if;
  if v !~ '[A-Za-z]' or length(v) < 2 then perform public.deny('Enter the ground''s name'); end if;
  if length(v) > 80 then perform public.deny('Keep the ground to 80 characters'); end if;
  return v;
end;
$$;

-- Any other text (reasons, notes, questions, announcements): English letters, numbers
-- and simple punctuation, no emojis or symbols, at most p_max characters. Empty -> null.
-- Line breaks only where p_lines (announcement text).
create or replace function public.clean_free_text(p text, p_max int, p_lines boolean default false) returns text
language plpgsql stable set search_path = public as $$
declare v text := case when p_lines then public.clean_multiline(p) else public.clean_line(p) end;
begin
  if v is null or v = '' then return null; end if;
  if (not p_lines and v !~ '^[A-Za-z0-9 .,''"!?:;()/&%+#₹-]+$')
     or (p_lines and v !~ E'^[A-Za-z0-9 \n.,''"!?:;()/&%+#₹-]+$') then
    perform public.deny('Only English letters, numbers and simple punctuation are allowed here (no emojis or symbols)');
  end if;
  if length(v) > p_max then perform public.deny('Keep it to ' || p_max || ' characters'); end if;
  return v;
end;
$$;

-- Same, for text our WhatsApp messages repeat: no links either.
create or replace function public.clean_message_text(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_free_text(p, 200);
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
  foreach f in array array['clean_team_name(text, text)', 'clean_ground(text)', 'clean_free_text(text, integer, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Player names. A brand-new login creating its own profile (e.g. a Google name) is
-- tidied to the rules instead of refused, so signing up never fails.
create or replace function public.clean_profile_text() returns trigger language plpgsql set search_path = public as $$
declare v text;
begin
  if public.me() is null then
    v := btrim(regexp_replace(regexp_replace(coalesce(public.clean_line(new.full_name), ''), '[^A-Za-z .''-]', '', 'g'), ' {2,}', ' ', 'g'));
    v := btrim(regexp_replace(v, '^[^A-Za-z]+', ''));
    new.full_name := case when length(regexp_replace(v, '[^A-Za-z]', '', 'g')) >= 2 then left(v, 50) else 'Player' end;
  else
    new.full_name := public.clean_name(new.full_name);
  end if;
  return new;
end $$;

create or replace function public.clean_team_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.name := public.clean_team_name(new.name, 'Team names');
  return new;
end $$;

-- B: opponent and ground required on a new match (and can't be emptied later).
create or replace function public.clean_match_text() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.opponent is distinct from old.opponent then
    if nullif(btrim(coalesce(new.opponent, '')), '') is null then perform public.deny('Enter the opponent''s name'); end if;
    new.opponent := public.clean_team_name(new.opponent, 'The opponent''s name');
  end if;
  if tg_op = 'INSERT' or new.venue is distinct from old.venue then
    if nullif(btrim(coalesce(new.venue, '')), '') is null then perform public.deny('Enter the ground'); end if;
    new.venue := public.clean_ground(new.venue);
  end if;
  return new;
end $$;

create or replace function public.clean_expense_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.description := public.clean_free_text(new.description, 80);
  return new;
end $$;

create or replace function public.clean_adjustment_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.reason := public.clean_message_text(new.reason);
  if new.reason is null or length(new.reason) < 3 then perform public.deny('Enter a reason players will see'); end if;
  if new.closed_note is not null then new.closed_note := public.clean_message_text(new.closed_note); end if;
  return new;
end $$;

create or replace function public.clean_question_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.reason := public.clean_free_text(new.reason, 300);
  if new.reason is null or length(new.reason) < 3 then perform public.deny('Enter a reason'); end if;
  new.answer := public.clean_free_text(new.answer, 300);
  return new;
end $$;

create or replace function public.clean_waive_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.waive_reason := public.clean_free_text(new.waive_reason, 100);
  return new;
end $$;

create or replace function public.clean_share_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.adjustment_reason := public.clean_free_text(new.adjustment_reason, 100);
  return new;
end $$;

create or replace function public.clean_payment_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.note := public.clean_free_text(new.note, 200);
  new.rejected_reason := public.clean_free_text(new.rejected_reason, 200);
  return new;
end $$;

create or replace function public.clean_transfer_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.note := public.clean_free_text(new.note, 200);
  return new;
end $$;

create or replace function public.clean_announcement_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.title := public.clean_free_text(new.title, 80);
  new.body := public.clean_free_text(new.body, 400, true);
  if new.title is null or new.body is null then perform public.deny('Enter a title and a message'); end if;
  return new;
end $$;

-- Photos and team logos: only CricSplit's own storage, in the person's / team's folder
-- (was "contains the folder name", which a web address elsewhere could also contain).
create or replace function public.storage_url_ok(p_url text, p_bucket text, p_owner uuid) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_url, '') ~ ('^(https://[a-z0-9]+\.supabase\.co|http://(localhost|127\.0\.0\.1)(:[0-9]+)?)/storage/v1/object/public/'
                                || p_bucket || '/' || p_owner::text || '/[A-Za-z0-9._-]+(\?[A-Za-z0-9=&._-]*)?$')
$$;
revoke execute on function public.storage_url_ok(text, text, uuid) from public, anon;

create or replace function public.set_my_avatar(p_avatar_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if nullif(btrim(p_avatar_url), '') is not null and not public.storage_url_ok(btrim(p_avatar_url), 'avatars', v_me) then
    raise exception 'That image isn''t in your photo folder';
  end if;
  update public.profiles set avatar_url = nullif(btrim(p_avatar_url), '') where id = v_me;
end;
$$;

create or replace function public.set_team_logo(p_team uuid, p_logo_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can change the team logo'); end if;
  if nullif(btrim(p_logo_url), '') is not null and not public.storage_url_ok(btrim(p_logo_url), 'team-logos', p_team) then
    raise exception 'That image isn''t in this team''s logo folder';
  end if;
  update public.teams set logo_url = nullif(btrim(p_logo_url), '') where id = p_team;
end;
$$;

-- ---------------------------------------------------------------------------
-- C. No double saves
-- ---------------------------------------------------------------------------
-- p_key says what "the same thing" means for that table. The lock makes a second,
-- simultaneous request wait for the first to finish, then see it.
create or replace function public.refuse_repeat() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_cols text[]; v_key text; v_seen boolean;
begin
  if new.created_by is null then return new; end if;
  v_cols := case tg_table_name
    when 'payments' then array['team_id', 'player_id', 'amount_paise', 'direction', 'method', 'utr', 'note']
    when 'expenses' then array['match_id', 'amount_paise', 'category', 'paid_by', 'description', 'adjustment_id']
    when 'matches' then array['team_id', 'match_date', 'opponent']
    when 'match_adjustments' then array['match_id', 'kind', 'amount_paise', 'reason', 'corrects']
    when 'money_transfers' then array['team_id', 'from_player', 'to_player', 'amount_paise', 'method']
    when 'teams' then array['name']
    when 'announcements' then array['title']
  end;
  -- Upper/lower case doesn't make it a different thing.
  select lower(string_agg(coalesce(to_jsonb(new) ->> c, ''), '|' order by i)) into v_key
    from unnest(v_cols) with ordinality u(c, i);
  perform pg_advisory_xact_lock(hashtextextended(tg_table_name || '|' || new.created_by || '|' || v_key, 0));
  execute format(
    'select exists (select 1 from public.%I t
                     where t.created_by = $1 and t.created_at > now() - interval ''15 seconds'' and t.created_at <> now()
                       and (to_jsonb(t) ->> ''status'') is distinct from ''rejected''
                       and (select lower(string_agg(coalesce(to_jsonb(t) ->> c, ''''), ''|'' order by i))
                              from unnest($3::text[]) with ordinality u(c, i)) = $2)',
    tg_table_name)
    into v_seen using new.created_by, v_key, v_cols;
  if v_seen then raise exception 'That was already saved a moment ago' using errcode = '42501'; end if;
  return new;
end;
$$;
revoke execute on function public.refuse_repeat() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['payments', 'expenses', 'matches', 'match_adjustments', 'money_transfers', 'teams', 'announcements'] loop
    execute format('drop trigger if exists z_refuse_repeat on public.%I', t);
    -- "z_": runs after the text is tidied, so "Home XI" and "Home  XI" count as the same.
    execute format('create trigger z_refuse_repeat before insert on public.%I for each row execute function public.refuse_repeat()', t);
  end loop;
end $$;
