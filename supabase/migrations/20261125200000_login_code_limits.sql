-- Security round (25 Nov 2026).
--
-- 1. Login code limits. Every WhatsApp login code costs money and a bot can ask
--    for thousands. The code sender (/api/auth/send-sms) asks login_code_allowed()
--    before each send:
--      - per number: 5 an hour, 10 a day;
--      - for the whole site: 300 an hour (a bot cycling through many numbers).
--    The limits live in rate_limits, so they can be changed without new code.
--    Only a one-way fingerprint (hash) of each number is kept, for one day.
-- 2. match_archived() and match_original_total() were callable by any logged-in
--    player for any match. Only other database functions use them, so players
--    can no longer call them directly.
-- 3. Seven small helper functions get a fixed search_path (Supabase warning).

-- ---------------------------------------------------------------------------
-- 1: login code limits
-- ---------------------------------------------------------------------------
insert into public.rate_limits (action, max_count, per) values
  ('login_code_number_hour', 5, interval '1 hour'),
  ('login_code_number_day', 10, interval '1 day'),
  ('login_code_all_hour', 300, interval '1 hour')
on conflict (action) do nothing;

create table public.code_sends (
  phone_hash text not null,
  at         timestamptz not null default now()
);
create index code_sends_phone on public.code_sends (phone_hash, at);
create index code_sends_at on public.code_sends (at);
alter table public.code_sends enable row level security;
revoke all on public.code_sends from anon, authenticated;

-- 'ok' (and the send is counted), 'number' (this number has had too many),
-- 'busy' (too many for the whole site), or 'denied' (wrong server key).
create function public.login_code_allowed(p_phone text, p_key text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_hash text := encode(extensions.digest('cricsplit-code:' || regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 'sha256'), 'hex');
  r public.rate_limits;
begin
  if not public.cron_key_ok(p_key) then return 'denied'; end if;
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
revoke execute on function public.login_code_allowed(text, text) from public;
-- The code sender calls it with the publishable key; the server key is the lock.
grant execute on function public.login_code_allowed(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2: internal match helpers are no longer callable by players
-- ---------------------------------------------------------------------------
revoke execute on function public.match_archived(uuid) from public, anon, authenticated;
revoke execute on function public.match_original_total(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3: fixed search_path on small helpers
-- ---------------------------------------------------------------------------
alter function public.admin_undoing() set search_path = public;
alter function public.cricsplit_number() set search_path = public;
alter function public.deny(text) set search_path = public;
alter function public.mask_phone(text) set search_path = public;
alter function public.mask_upi(text) set search_path = public;
alter function public.normalize_phone(text) set search_path = public;
alter function public.profiles_upi_follow() set search_path = public;
