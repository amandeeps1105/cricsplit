-- =============================================================================
-- Privacy: encrypted UPI IDs, masked UPI IDs and phone numbers
--  * UPI IDs are encrypted in the database (pgcrypto) with a key kept in
--    Supabase Vault. profiles.upi_id now holds only a masked version,
--    e.g. "am••••@okhdfc", which is what everyone sees, admin included.
--  * The real UPI ID is handed out only when it's needed to pay:
--    upi_for_payment() gives the collector's ID to his team's players, and
--    a player's ID to his team's collector (to pay him back). A player can
--    read his own via my_private_details().
--  * Phone numbers can no longer be read straight from the profiles table.
--    Captains/treasurers still get their own players' numbers through
--    team_roster() (the app shows them masked and uses them only inside
--    WhatsApp links). The admin sees masked numbers only.
--
-- Payments:
--  * reject_payment() takes a reason: reversing an approved payment can be
--    "money never arrived" (late mark) or "my mistake" (no mark).
--  * restore_payment() undoes a "Not received" or a reversal within 7 days,
--    back to Paid at the player's original locked time.
--  * The admin can do both for any team.
--
-- Admin duplicates: same name only counts when at least one of the accounts
-- is "loose" (never registered, or no mobile number).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cricsplit_upi_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cricsplit_upi_key',
      'Encrypts CricSplit players'' UPI IDs. Never share or delete.');
  end if;
end $$;

create function public.upi_key() returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_upi_key'
$$;

-- "amandeep@okhdfc" -> "am••••@okhdfc"
create function public.mask_upi(p text) returns text
language sql immutable as $$
  select case when p is null then null
    else left(split_part(p, '@', 1), case when length(split_part(p, '@', 1)) > 3 then 2 else 1 end)
         || '••••@' || split_part(p, '@', 2) end
$$;

-- "919876543210" -> "+91 ••••• •3210"
create function public.mask_phone(p text) returns text
language sql immutable as $$
  select case when p is null then null
    else '+' || left(p, length(p) - 10) || ' ••••• •' || right(p, 4) end
$$;

alter table public.profiles add column upi_enc bytea;
alter table public.profiles drop constraint profiles_upi_id_check;
update public.profiles
   set upi_enc = extensions.pgp_sym_encrypt(upi_id, public.upi_key()),
       upi_id = public.mask_upi(upi_id)
 where upi_id is not null and upi_enc is null;
alter table public.profiles add constraint profiles_upi_masked
  check ((upi_id is null) = (upi_enc is null) and (upi_id is null or upi_id like '%••••@%'));

-- Clearing the masked ID (e.g. when an account is erased) clears the real one.
create function public.profiles_upi_follow() returns trigger
language plpgsql as $$
begin
  if new.upi_id is null then new.upi_enc := null; end if;
  return new;
end;
$$;
create trigger profiles_upi_follow before insert or update on public.profiles
  for each row execute function public.profiles_upi_follow();

create function public.decrypt_upi(p bytea) returns text
language sql stable security definer set search_path = public as $$
  select case when p is null then null else extensions.pgp_sym_decrypt(p, public.upi_key()) end
$$;

create or replace function public.update_my_profile(
  p_full_name text, p_upi_id text, p_player_types text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_upi text := nullif(btrim(coalesce(p_upi_id, '')), '');
begin
  if v_upi is not null and v_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$' then
    raise exception 'That UPI ID doesn''t look right. It should look like name@okaxis';
  end if;
  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = public.mask_upi(v_upi),
         upi_enc = case when v_upi is null then null else extensions.pgp_sym_encrypt(v_upi, public.upi_key()) end,
         player_types = case
           when p_player_types is null then player_types
           else (select coalesce(array_agg(distinct t order by t), '{}') from unnest(p_player_types) t)
         end
   where id = public.require_me();
end;
$$;

-- The signed-in player's own number and real UPI ID (for his Profile page).
create function public.my_private_details() returns table (phone text, upi_id text)
language sql stable security definer set search_path = public as $$
  select p.phone, public.decrypt_upi(p.upi_enc) from public.profiles p where p.id = public.me()
$$;

-- The real UPI ID, only when it's needed to pay:
--   * the team's collector's ID, for anyone who is or was in that team
--   * any team member's ID, for that team's collector (to pay them back)
--   * your own
create function public.upi_for_payment(p_team uuid, p_player uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_collector uuid;
begin
  if v_me is null then return null; end if;
  select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = p_team;
  if v_collector is null then return null; end if;
  if p_player = v_me
     or (p_player = v_collector and exists (select 1 from public.team_members where team_id = p_team and player_id = v_me))
     or (v_me = v_collector and exists (select 1 from public.team_members where team_id = p_team and player_id = p_player)) then
    return (select public.decrypt_upi(upi_enc) from public.profiles where id = p_player);
  end if;
  return null;
end;
$$;

-- Same as before, except the admin (unless he runs the team) gets masked
-- numbers. upi_id is the masked version for everyone.
create or replace function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int
)
language plpgsql stable security definer set search_path = public as $$
declare v_manager boolean := public.is_manager(p_team);
begin
  if not (public.is_member(p_team) or public.is_admin()) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or public.is_admin() or p.id in (t.captain_id, t.treasurer_id) or p.id = public.me()
                then p.upi_id end,
           case when v_manager or p.id = public.me() then p.phone
                when public.is_admin() then public.mask_phone(p.phone) end,
           p.player_types, p.pay_grade, p.dues_count
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;

-- Phone numbers aren't readable straight from the table any more.
revoke select (phone) on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- Admin: masked numbers, smarter duplicates, merge keeps UPI encrypted
-- ---------------------------------------------------------------------------
create or replace function public.admin_find_players(p_query text)
returns table (
  player_id uuid, full_name text, phone text, verified boolean, login text,
  avatar_url text, pay_grade text, teams text, created_at timestamptz, deleted boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(v_q, '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if length(v_q) < 2 then return; end if;
  return query
    select p.id, p.full_name, public.mask_phone(p.phone), p.verified_at is not null,
           case when p.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone'
                else 'google' end,
           p.avatar_url, p.pay_grade,
           (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = p.id),
           p.created_at, p.deleted_at is not null
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
    where p.full_name ilike '%' || v_q || '%'
       or (length(v_digits) >= 4 and p.phone like '%' || v_digits || '%')
       or p.id::text = v_q
    order by p.full_name
    limit 25;
end;
$$;

-- Same name AND at least one "loose" account (never registered, or no
-- number). Two registered players with their own numbers are never flagged.
create or replace function public.admin_possible_duplicates()
returns table (group_name text, player_id uuid, full_name text, phone text, verified boolean, login text, teams text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    with live as (
      select p.*, lower(regexp_replace(btrim(p.full_name), '\s+', ' ', 'g')) as key,
             (p.auth_user_id is null or p.phone is null) as loose
      from public.profiles p where p.deleted_at is null
    ), dup as (
      select key from live group by key having count(*) > 1 and bool_or(loose)
    )
    select l.key, l.id, l.full_name, public.mask_phone(l.phone), l.verified_at is not null,
           case when l.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone' else 'google' end,
           (select string_agg(t.name, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = l.id)
    from live l join dup d on d.key = l.key
    left join auth.users u on u.id = l.auth_user_id
    order by l.key, l.created_at;
end;
$$;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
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

  -- Team memberships: keep the better status where both are members.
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

  -- Login, number and details: the kept account keeps its own, and takes the
  -- other's where it has none.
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

  perform public.admin_log(null, 'admin_merge_players', 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
end;
$$;


-- ---------------------------------------------------------------------------
-- Payments: reverse with a reason, and undo within 7 days
-- ---------------------------------------------------------------------------
drop function public.reject_payment(uuid, text);

-- "Not received" on a payment In Review always leaves a late mark.
-- Reversing an approved payment leaves one only if the money never arrived
-- and it was the player's own submission.
create function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not (public.is_manager(v_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- Undo a "Not received" or a reversal made by mistake, within 7 days: the
-- payment counts as Paid again at the time the player originally locked in,
-- and any late mark from it is removed.
create function public.restore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can undo this');
  end if;
  if v.status <> 'rejected' then raise exception 'Only a rejected or reversed payment can be undone'; end if;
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

revoke execute on function public.upi_key() from public, anon, authenticated;
revoke execute on function public.decrypt_upi(bytea) from public, anon, authenticated;
revoke execute on function public.profiles_upi_follow() from public, anon, authenticated;
revoke execute on function public.my_private_details() from public, anon;
revoke execute on function public.upi_for_payment(uuid, uuid) from public, anon;
revoke execute on function public.reject_payment(uuid, text, boolean) from public, anon;
revoke execute on function public.restore_payment(uuid) from public, anon;
grant execute on function public.my_private_details() to authenticated;
grant execute on function public.upi_for_payment(uuid, uuid) to authenticated;
grant execute on function public.reject_payment(uuid, text, boolean) to authenticated;
grant execute on function public.restore_payment(uuid) to authenticated;
grant execute on function public.mask_upi(text) to authenticated;
grant execute on function public.mask_phone(text) to authenticated;
