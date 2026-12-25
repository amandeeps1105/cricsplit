-- Undo of 20261225090000_admin_email_code.sql.
-- Puts back: a new admin login on the same phone and network doesn't ask for the email code, and each one
-- starts the 12 hours again. That is LESS safe than the new rule: use it only if the admin can't get in.
-- Data lost: nothing (only a 2-minute marker).
-- Website: works with either version, so nothing to roll back first.
begin;

create or replace function public.after_new_session() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_label   text := public.device_label(new.user_agent);
  v_profile uuid;
  v_created timestamptz;
  v_email   text;
  v_prev    timestamptz;
  v_same    boolean;
begin
  begin
    insert into public.session_logins (session_id, auth_user_id, label) values (new.id, new.user_id, v_label)
    on conflict (session_id) do nothing;
    select id into v_profile from public.profiles where auth_user_id = new.user_id and deleted_at is null;
    select u.created_at, case when u.email_confirmed_at is not null then nullif(u.email, '') end
      into v_created, v_email from auth.users u where u.id = new.user_id;

    -- When this login (number) was last used, before now.
    select greatest(
             (select last_active_at from public.login_security where auth_user_id = new.user_id),
             (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
                from auth.sessions s where s.user_id = new.user_id and s.id <> new.id))
      into v_prev;
    -- The same browser or app (same details and network) used in the last day:
    -- a re-confirm, not a new device.
    v_same := new.user_agent is not null and exists (
      select 1 from auth.sessions s
      where s.user_id = new.user_id and s.id <> new.id
        and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip
        and greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC') > now() - interval '1 day');

    insert into public.login_security (auth_user_id, last_active_at) values (new.user_id, now())
    on conflict (auth_user_id) do update set last_active_at = now();
    -- A WhatsApp code got through: the number has WhatsApp after all.
    update public.profiles set whatsapp_unreachable_at = null
     where auth_user_id = new.user_id and whatsapp_unreachable_at is not null;

    if v_profile is null or v_created > now() - interval '10 minutes' then
      return new;   -- signing up just now: nothing to warn about
    end if;

    -- Unused for 6 months and there's an email: prove it's the same person.
    if v_prev < now() - interval '6 months' and v_email is not null then
      insert into public.email_checks (auth_user_id, session_id, reason) values (new.user_id, new.id, 'dormant')
      on conflict (auth_user_id) where reason = 'dormant' and passed_at is null do nothing;
    end if;

    -- The admin re-confirming on the same browser keeps this login's email check (12 hours).
    if v_same then
      insert into public.email_checks (auth_user_id, session_id, reason, passed_at)
      select new.user_id, new.id, 'admin', now()
      where exists (select 1 from public.email_checks c join auth.sessions s on s.id = c.session_id
                    where c.auth_user_id = new.user_id and c.reason = 'admin' and c.passed_at > now() - interval '12 hours'
                      and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip)
      on conflict (session_id) where reason = 'admin' do nothing;
    elsif coalesce(current_setting('cricsplit.quiet_logins', true), '') <> 'on' then
      perform public.notify(v_profile, 'account_changed', 'New login: ' || v_label,
        public.india_time(now()) || '. Not you? Tap here and log out everywhere.', '/profile/logins');
      insert into public.account_notices (player_id, kind, phones, emails, detail)
      values (v_profile, 'new_login', '{}', case when v_email is null then '{}' else array[v_email] end, v_label);
    end if;
  exception when others then
    raise warning 'Login bookkeeping failed for %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke execute on function public.after_new_session() from public, anon, authenticated;

drop function if exists public.start_admin_reconfirm();
alter table public.email_checks drop column if exists reconfirm_until;

commit;
