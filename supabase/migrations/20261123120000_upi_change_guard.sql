-- =============================================================================
-- G1. Account safety: changing a UPI ID (owner agreed 23 Nov 2026)
--
-- A saved UPI ID is where team money goes, so:
--  * Changing or removing a saved UPI ID needs a fresh WhatsApp code to the
--    current number (or, for Google-only accounts, signing in with Google again)
--    in the last 10 minutes, the same check as deleting an account. Adding the
--    first UPI ID doesn't. Adding one again after removing it counts as a change.
--  * Every change is in the activity log (no UPI IDs in it, not even masked).
--  * The player gets a notice on WhatsApp and by email. The notice is queued
--    here, so it goes out even if someone calls the database directly; the app
--    sends it straight away and the daily run sends anything still waiting.
--  * For 48 hours after a collector's change, the Pay screen tells players to
--    check with the treasurer before paying.
-- =============================================================================

alter table public.profiles add column upi_changed_at timestamptz;

-- Notices waiting to be sent (WhatsApp + email). No UPI IDs, numbers or emails
-- are stored here: they're looked up when the notice is sent.
create table public.account_notices (
  id         bigserial primary key,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('upi_changed', 'upi_removed')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index on public.account_notices (player_id) where claimed_at is null;
alter table public.account_notices enable row level security;   -- no policies: only through the functions below
revoke all on public.account_notices from anon, authenticated;

-- The message log now has emails too, and account notices (no team).
alter table public.message_log add column channel text not null default 'whatsapp'
  check (channel in ('whatsapp', 'email'));
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed'));

-- ---------------------------------------------------------------------------
-- Saving your details
-- ---------------------------------------------------------------------------
create or replace function public.update_my_profile(
  p_full_name text, p_upi_id text, p_player_types text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_upi text := nullif(btrim(coalesce(p_upi_id, '')), '');
  v_old text;
  v_changed_before timestamptz;
  v_kind text;
begin
  if v_upi is not null and v_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$' then
    raise exception 'That UPI ID doesn''t look right. It should look like name@okaxis';
  end if;
  select public.decrypt_upi(upi_enc), upi_changed_at into v_old, v_changed_before
    from public.profiles where id = v_me for update;

  -- Upper/lower case doesn't make a different UPI ID.
  v_kind := case
    when v_old is not null and v_upi is null then 'upi_removed'
    when v_old is not null and lower(v_old) <> lower(v_upi) then 'upi_changed'
    when v_old is null and v_upi is not null and v_changed_before is not null then 'upi_changed'
    when v_old is null and v_upi is not null then 'upi_added'
  end;
  if v_kind in ('upi_changed', 'upi_removed') and not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp to change your UPI ID';
  end if;

  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = case when v_kind is null then upi_id else public.mask_upi(v_upi) end,
         upi_enc = case when v_kind is null then upi_enc
                        when v_upi is null then null
                        else extensions.pgp_sym_encrypt(v_upi, public.upi_key()) end,
         upi_changed_at = case when v_kind in ('upi_changed', 'upi_removed') then now() else upi_changed_at end,
         player_types = case
           when p_player_types is null then player_types
           else (select coalesce(array_agg(distinct t order by t), '{}') from unnest(p_player_types) t)
         end
   where id = v_me;

  if v_kind is not null then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (null, v_me, v_kind, 'profiles', v_me, null);
  end if;
  if v_kind in ('upi_changed', 'upi_removed') then
    insert into public.account_notices (player_id, kind) values (v_me, v_kind);
  end if;
end;
$$;

-- Profile screen: does changing my UPI ID need a code right now?
create function public.my_upi_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code_needed', p.upi_enc is not null or p.upi_changed_at is not null,
    'confirmed', public.recently_signed_in()
  )
  from public.profiles p where p.id = public.require_me()
$$;

-- Pay screen: when this player's UPI ID was changed, if in the last 48 hours.
-- Only for someone who may see the real ID to pay (same rule as upi_for_payment).
create function public.upi_recently_changed(p_team uuid, p_player uuid) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare v_at timestamptz;
begin
  if public.upi_for_payment(p_team, p_player) is null then return null; end if;
  select upi_changed_at into v_at from public.profiles
   where id = p_player and upi_enc is not null and upi_changed_at > now() - interval '48 hours';
  return v_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sending the notices
-- ---------------------------------------------------------------------------
-- Takes the waiting notices: your own (just after a change), or everyone's for
-- the daily run (with its key). Each is taken once, so it's sent once.
create function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phone text, email text)
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key);
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  return query
    with taken as (
      update public.account_notices n set claimed_at = now()
       where n.claimed_at is null and (v_all or n.player_id = v_me)
      returning n.id, n.player_id, n.kind, n.created_at
    )
    select t.id, t.player_id, t.kind, t.created_at,
           split_part(btrim(p.full_name), ' ', 1),
           p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null)
    from taken t join public.profiles p on p.id = t.player_id
    order by t.id;
end;
$$;

-- Records how a notice went, on each channel. Only for a notice that was taken.
create function public.log_account_notice(
  p_notice bigint, p_channel text, p_status text, p_detail text default null, p_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid;
begin
  select player_id into v_player from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or v_player = public.me()) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail)
  values ('account_changed', p_channel, v_player, p_status, left(p_detail, 300));
end;
$$;

-- The admin's message log shows email notices as their own kind.
create or replace function public.admin_messages(p_limit int default 50, p_offset int default 0)
returns table (id bigint, created_at timestamptz, template text, player_name text, team_name text, stage int,
               amount_paise bigint, status text, detail text, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select l.id, l.created_at, l.template || case when l.channel = 'email' then '_email' else '' end,
           coalesce(p.full_name, 'Former player'), t.name, l.stage, l.amount_paise,
           l.status, l.detail, count(*) over ()
    from public.message_log l
    left join public.profiles p on p.id = l.player_id
    left join public.teams t on t.id = l.team_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;

-- Keep sent notices for a year (the message log keeps the results).
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-account-notices';
  perform cron.schedule('cricsplit-account-notices', '20 22 * * *',
    'delete from public.account_notices where claimed_at < now() - interval ''12 months''');
exception when others then
  raise notice 'Account notice clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

revoke execute on function public.my_upi_status() from public, anon;
revoke execute on function public.upi_recently_changed(uuid, uuid) from public, anon;
revoke execute on function public.claim_account_notices(text) from public;
revoke execute on function public.log_account_notice(bigint, text, text, text, text) from public;
grant execute on function public.my_upi_status() to authenticated;
grant execute on function public.upi_recently_changed(uuid, uuid) to authenticated;
-- anon too: the daily run has no logged-in user and proves itself with the key.
grant execute on function public.claim_account_notices(text) to anon, authenticated;
grant execute on function public.log_account_notice(bigint, text, text, text, text) to anon, authenticated;
