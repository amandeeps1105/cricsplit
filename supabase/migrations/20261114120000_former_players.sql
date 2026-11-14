-- =============================================================================
-- Stop "delete and come back" (agreed 12-14 Nov 2026)
--
--  * Two kinds of write-off: FORGIVE (the team lets him off; doesn't count
--    against Form) and GIVE UP (he won't pay; counts as unpaid forever).
--    Both need a reason. Earlier write-offs count as "give up".
--  * When an account is deleted, its phone number is remembered for 12 months
--    as a one-way fingerprint (HMAC with a secret key kept in Vault): it can't be
--    turned back into the number. Only that fingerprint and a link to the
--    anonymous record the teams keep anyway are stored.
--  * The same number signing up again within 12 months gets its old history and
--    Form back.
--  * A number that left a "give up" debt in the last 6 months is on hold: it can
--    log in but can't do anything until 6 months after the write-off, or until
--    the captain marks the debt as paid.
-- =============================================================================

-- Write-off kinds ---------------------------------------------------------------
alter table public.payments add column write_off_kind text
  check (write_off_kind in ('forgive', 'give_up'));
update public.payments set write_off_kind = 'give_up'
 where method = 'write_off' and direction = 'in' and write_off_kind is null;
grant select (write_off_kind) on public.payments to authenticated;

drop function if exists public.write_off_dues(uuid, uuid, text);
create function public.write_off_dues(p_team uuid, p_player uuid, p_reason text, p_kind text default 'give_up')
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_balance bigint;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if p_kind is null or p_kind not in ('forgive', 'give_up') then raise exception 'Choose Forgive or Give up'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by,
     write_off_kind)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me(),
     p_kind);
  perform public.refresh_hold(p_player);
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;

-- Form: forgiven amounts don't count against the player ---------------------------
-- A write-off covers what was still unpaid at that moment, which (payments clear
-- the oldest match first) is the newest dues. Forgiven amounts are taken off
-- those dues before Form is worked out, so they neither count as late nor as
-- unpaid. "Give up" write-offs still never count as paid.
create or replace function public.refresh_pay_grade(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_player is null then return; end if;
  v := public.pay_grade_calc(
    (with d as (
       select team_id, match_id, finalized_at, amount_paise from public.score_dues where player_id = p_player
     ), f as (
       select team_id, sum(amount_paise) as amt, max(created_at) as at
       from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'forgive'
       group by team_id
     ), r as (
       select d.*, coalesce(f.amt, 0) as famt,
              case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end as elig,
              sum(case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end)
                over (partition by d.team_id order by d.finalized_at desc, d.match_id desc
                      rows between unbounded preceding and current row) as upto
       from d left join f on f.team_id = d.team_id
     ), left_over as (
       select team_id, match_id, finalized_at,
              amount_paise - least(elig, greatest(0, famt - (upto - elig))) as amount_paise
       from r
     )
     select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at,
                                                  'amount', amount_paise)), '[]')
     from left_over where amount_paise > 0),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player
         union all
         select team_id, paid_at, case direction when 'in' then amount_paise else -amount_paise end, status = 'claimed'
         from public.payments
         where player_id = p_player and status in ('confirmed', 'claimed') and method <> 'write_off'
       ) c),
    (select coalesce(jsonb_agg(rejected_at order by rejected_at), '[]')
       from public.payments where player_id = p_player and not_received),
    now());
  update public.profiles
     set pay_grade = v->>'grade',
         pay_points = (v->>'points')::int,
         dues_count = (v->>'dues_count')::int,
         on_time_pct = (v->>'on_time_pct')::int,
         avg_days_to_pay = (v->>'avg_days')::numeric,
         score_updated_at = now()
   where id = p_player;
end;
$$;
revoke execute on function public.refresh_pay_grade(uuid) from public, anon, authenticated;

-- Hold: a "give up" debt from the last 6 months -----------------------------------
alter table public.profiles add column on_hold_until timestamptz;

create function public.refresh_hold(p_player uuid) returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set on_hold_until = (
       select max(created_at) + interval '6 months' from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'give_up' and created_at > now() - interval '6 months')
   where id = p_player;
$$;
revoke execute on function public.refresh_hold(uuid) from public, anon, authenticated;

-- Anyone on hold can't change anything (every change goes through require_me).
create or replace function public.require_me() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.me(); v_until timestamptz;
begin
  if v is null then raise exception 'Please sign in first' using errcode = '42501'; end if;
  select on_hold_until into v_until from public.profiles where id = v;
  if v_until > now() then
    perform public.deny('Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      || ' because of an unpaid debt a team wrote off. Settle it with the captain to lift the hold sooner');
  end if;
  return v;
end;
$$;

-- For the "on hold" screen: until when, how much, and which teams.
create function public.my_hold()
returns table (on_hold_until timestamptz, amount_paise bigint, teams text)
language sql stable security definer set search_path = public as $$
  select p.on_hold_until,
         coalesce((select sum(w.amount_paise) from public.payments w
                   where w.player_id = p.id and w.method = 'write_off' and w.direction = 'in' and w.status = 'confirmed'
                     and w.write_off_kind = 'give_up' and w.created_at > now() - interval '6 months'), 0)::bigint,
         (select string_agg(distinct t.name, ', ') from public.payments w join public.teams t on t.id = w.team_id
          where w.player_id = p.id and w.method = 'write_off' and w.direction = 'in' and w.status = 'confirmed'
            and w.write_off_kind = 'give_up' and w.created_at > now() - interval '6 months')
  from public.profiles p
  where p.id = public.me() and p.on_hold_until > now();
$$;
revoke execute on function public.my_hold() from public, anon;
grant execute on function public.my_hold() to authenticated;

-- The captain or treasurer marks a given-up debt as paid after all: the write-off
-- is cancelled, the payment is recorded (counts as paid now, so late for Form),
-- and any hold is lifted.
create function public.settle_write_off(p_payment uuid, p_method public.payment_method) returns void
language plpgsql security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment for update;
  if not found or w.method <> 'write_off' or w.direction <> 'in' or w.write_off_kind <> 'give_up' or w.status <> 'confirmed' then
    raise exception 'That isn''t a given-up debt';
  end if;
  if not public.is_manager(w.team_id) then perform public.deny('Only the captain or treasurer can do this'); end if;
  if p_method not in ('upi', 'cash') then raise exception 'Choose UPI or cash'; end if;
  update public.payments
     set status = 'rejected', rejected_at = now(), rejected_reason = 'Paid after the write-off'
   where id = p_payment;
  perform public.record_payment(w.team_id, w.player_id, w.amount_paise, 'in', p_method, now(), 'Paid after the write-off');
  perform public.refresh_hold(w.player_id);
end;
$$;
revoke execute on function public.settle_write_off(uuid, public.payment_method) from public, anon;
grant execute on function public.settle_write_off(uuid, public.payment_method) to authenticated;

-- Given-up debts for the team's Payments screen (managers only).
create function public.team_given_up(p_team uuid)
returns table (payment_id uuid, player_id uuid, full_name text, amount_paise bigint, reason text, written_off_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    select w.id, w.player_id, p.full_name, w.amount_paise, w.note, w.created_at
    from public.payments w join public.profiles p on p.id = w.player_id
    where w.team_id = p_team and w.method = 'write_off' and w.direction = 'in' and w.status = 'confirmed'
      and w.write_off_kind = 'give_up'
    order by w.created_at desc;
end;
$$;
revoke execute on function public.team_given_up(uuid) from public, anon;
grant execute on function public.team_given_up(uuid) to authenticated;

-- Remembered numbers ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cricsplit_phone_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cricsplit_phone_key',
      'Key for one-way fingerprints of deleted players'' numbers. Never share or rotate (old fingerprints stop matching).');
  end if;
end $$;

create function public.phone_fingerprint(p_phone text) returns text
language sql stable security definer set search_path = public as $$
  select case when nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') is null then null
         else encode(extensions.hmac(regexp_replace(p_phone, '\D', '', 'g'),
                (select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_phone_key'), 'sha256'), 'hex')
         end
$$;
revoke execute on function public.phone_fingerprint(text) from public, anon, authenticated;

create table public.former_numbers (
  fingerprint text primary key,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  deleted_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '12 months'
);
alter table public.former_numbers enable row level security;  -- no policies: nobody reads it from the app
revoke all on public.former_numbers from anon, authenticated;

-- Shared by the admin merge and by bringing a returning player's history back.
-- Moves everything from p_remove onto p_keep, then deletes p_remove.
create function public.merge_profiles(p_keep uuid, p_remove uuid, p_log_action text) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if p_keep is null or p_remove is null or p_keep = p_remove then raise exception 'Pick two different players'; end if;
  select * into k from public.profiles where id = p_keep for update;
  if not found then raise exception 'Player to keep not found'; end if;
  select * into r from public.profiles where id = p_remove for update;
  if not found then raise exception 'Player to merge not found'; end if;
  if k.auth_user_id is not null and r.auth_user_id is not null then
    raise exception 'Both accounts have their own login. Delete the unused login in Supabase (Authentication, Users) first, then merge';
  end if;
  if r.is_admin and not k.is_admin then raise exception 'Keep the admin account, not the other one'; end if;

  select coalesce(mt.opponent, 'a match') || ' on ' || to_char(mt.match_date, 'DD Mon YYYY') into v_clash
  from public.match_participants a
  join public.match_participants b on b.match_id = a.match_id and b.player_id = p_remove
  join public.matches mt on mt.id = a.match_id
  where a.player_id = p_keep limit 1;
  if v_clash is null then
    select 'an expense in ' || coalesce(mt.opponent, 'a match') into v_clash
    from public.expense_shares a
    join public.expense_shares b on b.expense_id = a.expense_id and b.player_id = p_remove
    join public.expenses e on e.id = a.expense_id join public.matches mt on mt.id = e.match_id
    where a.player_id = p_keep limit 1;
  end if;
  if v_clash is not null then
    raise exception 'Both accounts are in %. Remove one of them from it first', v_clash;
  end if;

  for m in select * from public.team_members where player_id = p_remove loop
    if exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_keep) then
      if m.status = 'active' then
        update public.team_members set status = 'active', left_at = null
         where team_id = m.team_id and player_id = p_keep;
      end if;
      delete from public.team_members where team_id = m.team_id and player_id = p_remove;
    else
      update public.team_members set player_id = p_keep where team_id = m.team_id and player_id = p_remove;
    end if;
  end loop;

  update public.match_participants set player_id = p_keep where player_id = p_remove;
  update public.expense_shares set player_id = p_keep where player_id = p_remove;
  update public.expenses set paid_by = p_keep where paid_by = p_remove;
  update public.expenses set created_by = p_keep where created_by = p_remove;
  update public.payments set player_id = p_keep where player_id = p_remove;
  update public.payments set created_by = p_keep where created_by = p_remove;
  update public.payments set confirmed_by = p_keep where confirmed_by = p_remove;
  update public.teams set captain_id = p_keep where captain_id = p_remove;
  update public.teams set treasurer_id = p_keep where treasurer_id = p_remove;
  update public.teams set treasurer_id = null where captain_id = p_keep and treasurer_id = p_keep;
  update public.teams set created_by = p_keep where created_by = p_remove;
  update public.matches set created_by = p_keep where created_by = p_remove;
  update public.profiles set created_by = p_keep where created_by = p_remove;
  update public.audit_log set actor_id = p_keep where actor_id = p_remove;
  update public.payments set handled_by = p_keep where handled_by = p_remove;
  delete from public.money_transfers
   where (from_player = p_remove and to_player = p_keep) or (from_player = p_keep and to_player = p_remove);
  update public.money_transfers set from_player = p_keep where from_player = p_remove;
  update public.money_transfers set to_player = p_keep where to_player = p_remove;
  update public.money_transfers set created_by = p_keep where created_by = p_remove;
  update public.former_numbers set profile_id = p_keep where profile_id = p_remove;

  update public.profiles set auth_user_id = null, phone = null where id = p_remove;
  update public.profiles
     set auth_user_id = coalesce(k.auth_user_id, r.auth_user_id),
         phone = coalesce(k.phone, r.phone),
         verified_at = coalesce(k.verified_at, r.verified_at),
         history_consent_at = coalesce(k.history_consent_at, r.history_consent_at),
         upi_id = case when k.upi_id is null then r.upi_id else k.upi_id end,
         upi_enc = case when k.upi_id is null then r.upi_enc else k.upi_enc end,
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, p_log_action, 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
  perform public.refresh_hold(p_keep);
end;
$$;
revoke execute on function public.merge_profiles(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  perform public.merge_profiles(p_keep, p_remove, 'admin_merge_players');
end;
$$;

-- A number signs up (or a login verifies a number): if it belonged to a player
-- who deleted his account in the last 12 months, bring his history back.
create function public.restore_former(p_profile uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v_former uuid;
begin
  if p_profile is null or p_phone is null then return; end if;
  select profile_id into v_former from public.former_numbers
   where fingerprint = public.phone_fingerprint(p_phone) and expires_at > now();
  if v_former is null or v_former = p_profile then return; end if;
  begin
    perform public.merge_profiles(p_profile, v_former, 'restore_former_player');
    delete from public.former_numbers where profile_id = p_profile;
  exception when others then
    -- Never block a sign-up over this; the admin can merge by hand.
    raise warning 'Could not restore former player % into %: %', v_former, p_profile, sqlerrm;
  end;
end;
$$;
revoke execute on function public.restore_former(uuid, text) from public, anon, authenticated;

create or replace function public.handle_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone     text := nullif(new.phone, '');
  v_confirmed boolean := new.phone_confirmed_at is not null or new.email_confirmed_at is not null;
  v_current   uuid;
  v_claimable uuid;
  v_name      text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    'Player');
begin
  if not v_confirmed then return new; end if;
  if new.phone_confirmed_at is null then v_phone := null; end if;

  select id into v_current from public.profiles where auth_user_id = new.id;
  if v_phone is not null then
    select id into v_claimable from public.profiles
    where phone = v_phone and auth_user_id is null;
  end if;

  if v_current is null then
    if v_claimable is not null then
      -- Claim the profile a captain created for this number.
      update public.profiles
         set auth_user_id = new.id, verified_at = now()
       where id = v_claimable;
    else
      insert into public.profiles (auth_user_id, full_name, phone, verified_at)
      values (new.id, v_name, v_phone, now())
      on conflict (phone) do nothing;
    end if;
    select id into v_current from public.profiles where auth_user_id = new.id;
    perform public.restore_former(v_current, v_phone);
    return new;
  end if;

  -- Existing login (e.g. a Google user) has just verified a phone number.
  if v_phone is not null then
    if v_claimable is not null then
      -- Move the login onto the captain-created profile if the current one is
      -- still empty (no teams, no money). Otherwise leave both alone; an admin
      -- can merge them.
      if not exists (select 1 from public.team_members where player_id = v_current)
         and not exists (select 1 from public.payments where player_id = v_current)
         and not exists (select 1 from public.expenses where paid_by = v_current) then
        delete from public.profiles where id = v_current;
        update public.profiles
           set auth_user_id = new.id, verified_at = now()
         where id = v_claimable;
        v_current := v_claimable;
      end if;
    else
      update public.profiles set phone = v_phone
       where id = v_current and (phone is null or phone <> v_phone)
         and not exists (select 1 from public.profiles where phone = v_phone);
    end if;
    perform public.restore_former(v_current, v_phone);
  end if;
  return new;
end;
$$;

-- Deleting an account remembers the number (as a fingerprint) for 12 months.
create or replace function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_auth uuid; v_phone text; r record;
begin
  select auth_user_id, phone into v_auth, v_phone from public.profiles
   where id = p_player and deletion_requested_at is not null and deleted_at is null;
  if not found then return false; end if;
  -- Still owes a team, or holds team money that has to be handed over first.
  if exists (select 1 from public.balances_for(null, p_player) where net_paise > 0) then
    return false;
  end if;

  -- Anything a team still owes him is given up, and recorded as such.
  for r in select team_id, net_paise from public.balances_for(null, p_player) where net_paise < 0 loop
    insert into public.payments
      (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
    values
      (r.team_id, p_player, -r.net_paise, 'out', 'write_off', 'Refund given up: account deleted', 'confirmed', now(),
       coalesce(public.me(), p_player), now(), coalesce(public.me(), p_player));
  end loop;

  -- Remember the number for 12 months, as a fingerprint only.
  if v_phone is null and v_auth is not null then
    select nullif(phone, '') into v_phone from auth.users where id = v_auth;
  end if;
  if v_phone is not null then
    insert into public.former_numbers (fingerprint, profile_id)
    values (public.phone_fingerprint(v_phone), p_player)
    on conflict (fingerprint) do update
      set profile_id = excluded.profile_id, deleted_at = now(), expires_at = now() + interval '12 months';
  end if;

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, upi_enc = null, avatar_url = null,
         player_types = '{}', auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;

  if v_auth is not null then
    begin
      delete from auth.users where id = v_auth;
    exception when others then
      raise warning 'Could not delete login %: %', v_auth, sqlerrm;
    end;
  end if;
  return true;
end;
$$;
revoke execute on function public.try_complete_deletion(uuid) from public, anon, authenticated;

create or replace function public.forget_expired_numbers() returns int
language sql security definer set search_path = public as $$
  with d as (delete from public.former_numbers where expires_at <= now() returning 1) select count(*)::int from d;
$$;
revoke execute on function public.forget_expired_numbers() from public, anon, authenticated;

-- Nightly at 03:30 India time (22:00 UTC): forget numbers after 12 months, and
-- lift holds that have run out.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-former-numbers';
  perform cron.schedule('cricsplit-former-numbers', '0 22 * * *',
    'select public.forget_expired_numbers(); update public.profiles set on_hold_until = null where on_hold_until <= now();');
exception when others then
  raise notice 'Nightly clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

revoke execute on function public.write_off_dues(uuid, uuid, text, text) from public, anon;
grant execute on function public.write_off_dues(uuid, uuid, text, text) to authenticated;

-- A write-off that was marked paid can't be "undone" back into a write-off
-- (that would count the money twice); reverse the payment instead.
create or replace function public.restore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can undo this');
  end if;
  if v.status <> 'rejected' then raise exception 'Only a rejected or reversed payment can be undone'; end if;
  if v.method = 'write_off' then raise exception 'A write-off marked as paid can''t be undone. Reverse the payment instead'; end if;
  if v.rejected_at is null or v.rejected_at < now() - interval '7 days' then
    raise exception 'This can only be undone within 7 days';
  end if;
  begin
    update public.payments
       set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
           not_received = false, rejected_at = null,
           rejected_reason = null
     where id = p_payment;
  exception when unique_violation then
    raise exception 'The player has already submitted this UPI reference again. Approve that one instead';
  end;
end;
$$;
