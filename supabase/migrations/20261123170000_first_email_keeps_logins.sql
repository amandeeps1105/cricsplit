-- =============================================================================
-- Adding a FIRST email no longer signs the player out everywhere (seen on Beta,
-- 23 Nov: confirming a first email logged the phone out). Only a real change
-- (an email replacing another, or a new number) signs out every other login.
-- =============================================================================

create or replace function public.after_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
  v_old text := case when tg_op = 'UPDATE' and old.email_confirmed_at is not null then nullif(old.email, '') end;
  v_new text := nullif(new.email, '');
  v_google boolean := coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
                      or coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google';
  v_phone text;
begin
  if new.email_confirmed_at is null or v_new is null then return new; end if;
  if tg_op = 'UPDATE' and v_new is not distinct from v_old then return new; end if;
  if public.admin_undoing() then
    insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at) values (new.id, now(), now())
    on conflict (auth_user_id) do update set email_verified_at = now(), email_trusted_at = now();
    return new;
  end if;

  -- Google vouches for its own emails; a link-verified one is trusted after 7 days.
  insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at, email_changed_at)
  values (new.id, now(), case when v_google and tg_op = 'INSERT' then now() else now() + interval '7 days' end,
          case when v_old is not null then now() end)   -- a first email isn't a change
  on conflict (auth_user_id) do update
    set email_verified_at = now(), email_trusted_at = excluded.email_trusted_at,
        email_changed_at = coalesce(excluded.email_changed_at, login_security.email_changed_at);
  if tg_op = 'INSERT' then return new; end if;

  -- G4: notices to the old and new email and the number, sign out every login, log.
  select id into v_me from public.profiles where auth_user_id = new.id;
  if v_me is null then return new; end if;
  v_phone := case when new.phone_confirmed_at is not null then nullif(new.phone, '') end;
  if v_old is not null then
    insert into public.contact_changes (auth_user_id, profile_id, kind, old_enc, new_enc)
    values (new.id, v_me, 'email', extensions.pgp_sym_encrypt(v_old, public.upi_key()), extensions.pgp_sym_encrypt(v_new, public.upi_key()));
  end if;
  -- A real change signs out every other login; adding a first email doesn't.
  if v_old is not null then
    delete from auth.sessions where user_id = new.id
      and created_at < now() - interval '5 seconds';   -- not the one the link just opened
  end if;
  insert into public.account_notices (player_id, kind, phones, emails)
  values (v_me, case when v_old is null then 'email_added' else 'email_changed' end,
          case when v_phone is null then '{}' else array[v_phone] end,
          array_remove(array[v_old, v_new], null));
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, case when v_old is null then 'email_added' else 'email_changed' end, 'profiles', v_me, null);
  return new;
end;
$$;
