-- A treasurer needs a UPI ID (owner, 4 Dec 2026).
--
-- 1. A captain can make someone treasurer only if that player has saved a UPI ID (so only verified players:
--    a UPI ID is added by the player himself after logging in). Otherwise nothing changes and the captain is
--    told to ask him to add one first. Removing the treasurer (back to the captain) is always allowed.
-- 2. While someone is treasurer of an open team he can change his UPI ID but not remove it.
-- (The captain's own "Add your UPI ID" reminder on the team page needs no SQL.)
-- Existing treasurers are left as they are (Live had none on 4 Dec).

create or replace function public.set_treasurer(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can appoint the treasurer'); end if;
  if p_player is not null and not exists (
    select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active'
  ) then
    raise exception 'The treasurer must be an active member of the team';
  end if;
  if p_player is not null then
    select split_part(full_name, ' ', 1) into v_name from public.profiles where id = p_player and upi_enc is null;
    if found then
      raise exception '% hasn''t added a UPI ID yet. He needs one to collect money. Ask him to add it in Profile, then make him treasurer', v_name
        using errcode = 'P0001';
    end if;
  end if;
  update public.teams set treasurer_id = p_player where id = p_team;
end;
$$;

-- Saving your details: as before (20261123120000_upi_change_guard.sql), plus the treasurer check.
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
  v_teams text;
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

  -- Players pay the treasurer by his UPI ID: he can change it, not remove it.
  if v_kind = 'upi_removed' then
    select string_agg(name, ' and ' order by name) into v_teams
      from public.teams where treasurer_id = v_me and closed_at is null;
    if v_teams is not null then
      raise exception 'You''re the treasurer of %. Players pay you by this UPI ID, so you can change it but not remove it. Ask the captain to pick another treasurer first', v_teams;
    end if;
  end if;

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
