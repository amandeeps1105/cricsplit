-- =============================================================================
-- Deleting your account needs a fresh check that it's really you:
-- a WhatsApp code sent to your registered number (or, if you only use Google,
-- signing in with Google again) within the last 10 minutes.
-- Enforced here, so it can't be skipped by calling the database directly.
-- =============================================================================

create or replace function public.recently_signed_in() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid() and last_sign_in_at > now() - interval '10 minutes'
  )
$$;

create or replace function public.request_account_deletion() returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if exists (select 1 from public.teams where captain_id = v_me) then
    perform public.deny('Hand over captaincy of your teams before deleting your account');
  end if;
  if not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = v_me;
  return case when public.try_complete_deletion(v_me) then 'deleted' else 'pending' end;
end;
$$;

-- The delete screen also needs: how to confirm (WhatsApp number or Google), and
-- until when the last confirmation counts.
create or replace function public.my_deletion_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requested_at', p.deletion_requested_at,
    'captain_of', coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name) order by t.name)
                              from public.teams t where t.captain_id = p.id), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('team_id', b.team_id, 'name', t.name,
                                                          'balance', b.balance_paise, 'held', b.held_paise, 'net', b.net_paise)
                                        order by t.name)
                         from public.balances_for(null, p.id) b join public.teams t on t.id = b.team_id
                         where b.net_paise <> 0 or b.held_paise <> 0), '[]'::jsonb),
    'login_phone', (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()),
    'confirmed_until', (select u.last_sign_in_at + interval '10 minutes' from auth.users u
                        where u.id = auth.uid() and u.last_sign_in_at > now() - interval '10 minutes')
  )
  from public.profiles p where p.id = public.require_me()
$$;

revoke execute on function public.recently_signed_in() from public, anon;
grant execute on function public.recently_signed_in() to authenticated;
