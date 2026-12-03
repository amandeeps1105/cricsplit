-- Section Q (owner, 3 Dec 2026): "Last seen" and WhatsApp delivery ticks.
--
-- Last seen: profiles.last_seen_at, set at most once an hour per player (the website's middleware and,
-- after the app round, the app on open). Only the latest time is kept, no visit history. The admin sees it
-- on Admin → Players and Admin home. Captains and treasurers see it on their own squad's cards only while
-- the admin switch "last_seen_captains" is on (off by default); the database enforces the switch.
--
-- Delivery ticks: message_log.delivered_at / read_at, filled from Meta's webhook (delivered and read
-- statuses) with the server key. Account-change notices now save Meta's message id so they get ticks too.

-- -----------------------------------------------------------------------------
-- 1. Last seen
-- -----------------------------------------------------------------------------
alter table public.profiles add column last_seen_at timestamptz;
-- (Not readable from the table: profiles uses column grants, and this column gets none.)

-- The signed-in player was here. Cheap: writes at most once an hour.
create function public.touch_last_seen() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  update public.profiles set last_seen_at = now()
   where auth_user_id = auth.uid() and deleted_at is null
     and (last_seen_at is null or last_seen_at < now() - interval '1 hour');
end;
$$;
revoke execute on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;

-- The admin switch, off by default.
alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains'));
insert into public.app_settings (key, on_value) values ('last_seen_captains', false) on conflict (key) do nothing;

-- Is the switch on? (A missing row counts as off.) Anyone may ask: the Privacy page says so only while it's on.
create function public.last_seen_shared() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'last_seen_captains'), false)
$$;
revoke execute on function public.last_seen_shared() from public;
grant execute on function public.last_seen_shared() to anon, authenticated;

-- "Last seen" for one team's current players: for its captain and treasurer (and the admin), only while
-- the switch is on. Otherwise nothing. Before a player has a last-seen time, his last login.
create function public.team_last_seen(p_team uuid)
returns table (player_id uuid, last_seen timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.last_seen_shared() then return; end if;
  if not (public.is_manager(p_team) or public.is_admin()) then return; end if;
  return query
    select p.id, coalesce(p.last_seen_at, u.last_sign_in_at)
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id and p.deleted_at is null
    left join auth.users u on u.id = p.auth_user_id
    where tm.team_id = p_team and tm.status = 'active' and p.auth_user_id is not null;
end;
$$;
revoke execute on function public.team_last_seen(uuid) from public, anon;
grant execute on function public.team_last_seen(uuid) to authenticated;

-- Admin home: "Active this week" now counts verified players seen in the last 7 days.
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select jsonb_build_object(
    'players_registered', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null),
    'players_not_registered', (select count(*) from public.profiles where auth_user_id is null and deleted_at is null),
    'players_deleted', (select count(*) from public.profiles where deleted_at is not null),
    'new_players_7d', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null and created_at > now() - interval '7 days'),
    'active_players_7d', (select count(*) from public.profiles p left join auth.users u on u.id = p.auth_user_id
                            where p.auth_user_id is not null and p.deleted_at is null
                              and coalesce(p.last_seen_at, u.last_sign_in_at) > now() - interval '7 days'),
    'teams_active', (select count(*) from public.teams where closed_at is null),
    'teams_closed', (select count(*) from public.teams where closed_at is not null),
    'matches_draft', (select count(*) from public.matches where status = 'draft'),
    'matches_finalized', (select count(*) from public.matches where status = 'finalized'),
    'matches_7d', (select count(*) from public.matches where created_at > now() - interval '7 days'),
    'costs_paise', (select coalesce(sum(e.amount_paise), 0) from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'),
    'collected_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'confirmed' and direction = 'in' and method <> 'write_off'),
    'outstanding_paise', (select coalesce(sum(greatest(b.net_paise, 0)), 0) from public.teams t
                            cross join lateral public.balances_for(t.id, null) b
                            where b.player_id <> coalesce(t.treasurer_id, t.captain_id)),
    'in_review', (select count(*) from public.payments where status = 'claimed'),
    'in_review_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'claimed'),
    'deletion_pending', (select count(*) from public.profiles where deletion_requested_at is not null and deleted_at is null)
  ) into v;
  return v;
end;
$$;

-- Admin → Players: "last_active" is now Last seen (or the last login before that), and the list can be
-- sorted: 'recent' (newest first, the default), 'away' (longest away first), 'name'.
drop function public.admin_players(text, text, text, int, int);
create function public.admin_players(
  p_query text default null, p_filter text default 'all', p_grade text default null,
  p_limit int default 30, p_offset int default 0, p_sort text default 'recent'
)
returns table (
  player_id uuid, full_name text, avatar_url text, status text,
  phone text, phone_verified boolean, email text, email_verified boolean,
  teams text, team_count int, pay_grade text, dues_count int, owes_paise bigint,
  joined_at timestamptz, last_active timestamptz, total bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
  with base as (
    select p.*, u.phone as u_phone, u.phone_confirmed_at, u.email as u_email, u.email_confirmed_at,
           coalesce(p.last_seen_at, u.last_sign_in_at) as seen,
           case when p.deleted_at is not null then 'deleted'
                when p.deletion_requested_at is not null then 'deletion_pending'
                when p.auth_user_id is not null then 'registered'
                else 'not_registered' end as st
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
  ),
  filtered as (
    select * from base b
    where (p_filter is null or p_filter = 'all' and b.st <> 'deleted' or b.st = p_filter)
      and (p_grade is null or (p_grade = 'unrated' and b.pay_grade is null) or b.pay_grade = p_grade)
      and (v_q is null or b.full_name ilike '%' || v_q || '%'
           or (length(v_digits) >= 4 and coalesce(b.phone, b.u_phone, '') like '%' || v_digits || '%')
           or b.id::text = v_q)
  )
  select f.id, f.full_name, f.avatar_url, f.st,
         public.mask_phone(coalesce(nullif(f.u_phone, ''), f.phone)),
         f.phone_confirmed_at is not null and coalesce(f.u_phone, '') <> '',
         public.mask_email(f.u_email),
         f.email_confirmed_at is not null and f.u_email is not null,
         (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
            from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = f.id),
         (select count(*)::int from public.team_members tm where tm.player_id = f.id and tm.status = 'active'),
         f.pay_grade, f.dues_count,
         coalesce((select sum(greatest(b.balance_paise, 0))::bigint from public.balances_for(null, f.id) b), 0),
         f.created_at, f.seen,
         count(*) over ()
  from filtered f
  order by case when p_sort = 'name' then lower(f.full_name) end,
           case when p_sort = 'away' then f.seen end asc nulls first,
           case when p_sort not in ('away', 'name') or p_sort is null then f.seen end desc nulls last,
           f.full_name
  limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_players(text, text, text, int, int, text) from public, anon;
grant execute on function public.admin_players(text, text, text, int, int, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. WhatsApp delivery ticks
-- -----------------------------------------------------------------------------
alter table public.message_log add column delivered_at timestamptz, add column read_at timestamptz;

-- Meta's webhook says a message was delivered or read (with the server key). Read means delivered too.
-- A failed message stays failed; times only ever fill in once.
create function public.whatsapp_status(p_key text, p_meta_id text, p_status text, p_at timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := least(coalesce(p_at, now()), now());
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if p_meta_id is null or p_status not in ('delivered', 'read') then return; end if;
  update public.message_log
     set delivered_at = coalesce(delivered_at, v_at),
         read_at = case when p_status = 'read' then coalesce(read_at, v_at) else read_at end
   where meta_id = p_meta_id and status = 'sent';
end;
$$;
revoke execute on function public.whatsapp_status(text, text, text, timestamptz) from public;
grant execute on function public.whatsapp_status(text, text, text, timestamptz) to anon, authenticated;

-- Fix: account-change notices didn't save Meta's message id (0 of 6 on Live, 3 Dec), so they couldn't get ticks.
drop function public.log_account_notice(bigint, text, text, text, text);
create function public.log_account_notice(
  p_notice bigint, p_channel text, p_status text, p_detail text default null, p_key text default null,
  p_meta_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid;
begin
  select player_id into v_player from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or v_player = public.me()) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values ('account_changed', p_channel, v_player, p_status, left(p_detail, 300),
          case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;
revoke execute on function public.log_account_notice(bigint, text, text, text, text, text) from public;
grant execute on function public.log_account_notice(bigint, text, text, text, text, text) to anon, authenticated;

-- Admin → Messages: each message's delivered and read times.
drop function public.admin_messages(int, int);
create function public.admin_messages(p_limit int default 50, p_offset int default 0)
returns table (id bigint, created_at timestamptz, template text, player_name text, team_name text, stage int,
               amount_paise bigint, status text, detail text, delivered_at timestamptz, read_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select l.id, l.created_at, l.template || case when l.channel = 'email' then '_email' else '' end,
           coalesce(p.full_name, 'Former player'), t.name, l.stage, l.amount_paise,
           l.status, l.detail, l.delivered_at, l.read_at, count(*) over ()
    from public.message_log l
    left join public.profiles p on p.id = l.player_id
    left join public.teams t on t.id = l.team_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_messages(int, int) from public, anon;
grant execute on function public.admin_messages(int, int) to authenticated;

-- Admin → Messages top line: WhatsApp messages in the last N days (sent includes delivered and read).
create function public.admin_message_totals(p_days int default 30)
returns table (sent bigint, delivered bigint, read bigint, failed bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select count(*) filter (where l.status = 'sent'),
           count(*) filter (where l.status = 'sent' and l.delivered_at is not null),
           count(*) filter (where l.status = 'sent' and l.read_at is not null),
           count(*) filter (where l.status = 'failed')
    from public.message_log l
    where l.channel = 'whatsapp' and l.created_at > now() - make_interval(days => greatest(1, least(p_days, 365)));
end;
$$;
revoke execute on function public.admin_message_totals(int) from public, anon;
grant execute on function public.admin_message_totals(int) to authenticated;
