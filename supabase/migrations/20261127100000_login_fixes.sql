-- =============================================================================
-- Fixes found in testing (owner, 27 Nov 2026):
--  1. A new login put two items in the bell: "New login: …" (its own) and, wrongly,
--     "An email was added to your account" (the account notice's bell step didn't
--     know login alerts and fell through to its last case). Since group 2.
--  2. "Log out everywhere" ends every OTHER login (app and other browsers); the one
--     it's pressed on stays logged in.
-- =============================================================================

create or replace function public.notify_account() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  -- A login alert has its own bell item ("New login: …"); a banned player can't log in to see one.
  if new.kind in ('new_login', 'ban') then return null; end if;
  if new.kind = 'hold' then
    select suspended_until into v_until from public.profiles where id = new.player_id;
  end if;
  perform public.notify(new.player_id, 'account_changed',
    case new.kind
      when 'upi_changed' then 'Your UPI ID was changed'
      when 'upi_removed' then 'Your UPI ID was removed'
      when 'phone_changed' then 'Your login number was changed'
      when 'email_changed' then 'Your email was changed'
      when 'email_added' then 'An email was added to your account'
      when 'warning' then 'A warning on your account'
      when 'hold' then 'Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      when 'hold_lifted' then 'The hold on your account was lifted'
      when 'ban_lifted' then 'The ban on your account was lifted'
      else 'Your account details were changed' end,
    case when new.kind in ('warning', 'hold', 'hold_lifted', 'ban_lifted')
      then coalesce(new.detail, '') || case when new.kind in ('warning', 'hold') then ' To appeal, email hello@cricsplit.com.' else '' end
      else 'If this wasn''t you, contact CricSplit straight away (Help, Contact us).' end,
    '/profile');
  return null;
end;
$$;

-- Ends every other login of this account; this one carries on.
create or replace function public.log_out_everywhere() returns integer
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_sid uuid := public.my_session_id(); n int;
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  delete from auth.sessions where user_id = auth.uid() and id is distinct from v_sid;
  get diagnostics n = row_count;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, 'logged_out_everywhere', 'profiles', v_me, jsonb_build_object('logins', n));
  return n;
end;
$$;
