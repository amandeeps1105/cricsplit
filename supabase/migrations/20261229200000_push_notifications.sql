-- Push notifications for the mobile app (owner, 29 Dec 2026; app 0.6.0).
--
-- Every bell item also pops up on the phone. The database sends it itself, the moment the item is written, to Expo's push
-- service (which hands it to Google's Firebase for Android). No server and no secret are involved: a push carries only what the
-- bell item already says (its title, body and link), and goes only to the phones the player himself registered.
--
-- * push_tokens: each phone's push address, registered by the app after login (register_push_token) and dropped on
--   logging out (forget_push_token). A phone belongs to one player at a time: registering it moves it.
-- * Four groups a player can switch off in Profile (set_push_group): Payments, Matches and dues, Team, CricSplit.
--   Account safety (account_changed) always comes, like the bell.
-- * pg_net sends the request after the transaction commits. Where pg_net isn't there (the test copy), nothing is sent.
-- * The website stays as it is (the bell); WhatsApp messages are unchanged.

begin;

-- pg_net is one of Supabase's own extensions. The local test copy doesn't have it: then pushes are simply not sent.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end;
$$;

create table public.push_tokens (
  token      text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$'),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  platform   text not null check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now()
);
create index on public.push_tokens (player_id);
alter table public.push_tokens enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.push_tokens from public, anon, authenticated;

-- The groups he switched off. Empty = all on.
alter table public.profiles add column push_off text[] not null default '{}'
  check (push_off <@ array['payments', 'matches', 'team', 'cricsplit']::text[]);

-- Which group a bell item belongs to (the Android channel too). 'account' can't be switched off.
create function public.push_group(p_kind text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_kind = 'account_changed' then 'account'
    when p_kind in ('payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received', 'payment_reversed',
                    'payment_restored', 'payment_recorded', 'payment_taken_back', 'owed_back', 'write_off', 'proof_viewed') then 'payments'
    when p_kind in ('match_finalized', 'fee_waived', 'dues_reminder', 'amount_changed', 'adjustment_questioned', 'question_answered',
                    'availability_asked', 'availability_cancelled') then 'matches'
    when p_kind in ('team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'join_request', 'join_declined',
                    'dispute_raised') then 'team'
    else 'cricsplit'
  end
$$;

-- The app, after login and on each start: this phone's push address now belongs to me.
create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then perform public.deny('Log in first'); end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$' then perform public.deny('That isn''t a push address'); end if;
  if p_platform not in ('android', 'ios') then perform public.deny('Unknown phone'); end if;
  insert into public.push_tokens (token, player_id, platform) values (p_token, v_me, p_platform)
  on conflict (token) do update set player_id = v_me, platform = excluded.platform, seen_at = now(),
    created_at = case when public.push_tokens.player_id = v_me then public.push_tokens.created_at else now() end;
  -- At most 5 phones each: the ones not seen for longest go.
  delete from public.push_tokens where player_id = v_me and token in (
    select token from public.push_tokens where player_id = v_me order by seen_at desc offset 5);
end;
$$;

-- Logging out on this phone: no more pushes to it (only my own address can be dropped).
create function public.forget_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and player_id = public.me();
$$;

-- Profile: switch a group on or off.
create function public.set_push_group(p_group text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then perform public.deny('Log in first'); end if;
  if p_group not in ('payments', 'matches', 'team', 'cricsplit') then perform public.deny('Account safety notifications can''t be switched off'); end if;
  update public.profiles
     set push_off = case when p_on then array_remove(push_off, p_group)
                         else array(select distinct x from unnest(push_off || p_group) x order by 1) end
   where id = v_me;
end;
$$;

-- Profile: the groups I switched off.
create function public.my_push_off() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select push_off from public.profiles where id = public.me()), '{}')
$$;

-- Where a bell item goes: his phones, unless he switched its group off. (Its own function so the tests can check it.)
create function public.push_targets(p_notification uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select t.token
    from public.notifications n
    join public.profiles p on p.id = n.player_id
    join public.push_tokens t on t.player_id = n.player_id
   where n.id = p_notification
     and p.deleted_at is null and p.banned_at is null
     and not (public.push_group(n.kind) = any (p.push_off))
   order by t.seen_at desc
$$;

-- Each new bell item: hand it to Expo's push service for each of his phones. Never stops the bell item itself.
create function public.push_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to text[]; v_group text := public.push_group(new.kind); v_msgs jsonb;
begin
  if to_regnamespace('net') is null then return null; end if;
  select array_agg(x) into v_to from public.push_targets(new.id) x;
  if v_to is null then return null; end if;
  select jsonb_agg(jsonb_build_object(
           'to', tok, 'title', new.title, 'body', new.body, 'sound', 'default', 'priority', 'high',
           'channelId', v_group, 'data', jsonb_build_object('link', new.link, 'id', new.id)))
    into v_msgs from unnest(v_to) tok;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
    using 'https://exp.host/--/api/v2/push/send', v_msgs,
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
  return null;
exception when others then
  -- A push that can't go is not worth losing the bell item over.
  return null;
end;
$$;

create trigger push_after_notify after insert on public.notifications
  for each row execute function public.push_notification();

revoke execute on function public.push_group(text), public.push_targets(uuid), public.push_notification() from public, anon, authenticated;
revoke execute on function public.register_push_token(text, text), public.forget_push_token(text), public.set_push_group(text, boolean),
  public.my_push_off() from public, anon;
grant execute on function public.register_push_token(text, text), public.forget_push_token(text), public.set_push_group(text, boolean),
  public.my_push_off() to authenticated;

commit;
