-- =============================================================================
-- Account deletion, end to end (SECURITY.md section 7)
--  * my_deletion_check(): what stands in the way, for the Delete my account screen.
--  * try_complete_deletion (updated): waits while the player owes a team or holds
--    team money (net > 0). A refund the team still owes him is given up and
--    recorded ("Refund given up"), so team dues stay clean. Erases name, phone,
--    UPI ID (and its encrypted copy), photo link, player types; removes his
--    login from Supabase Auth.
--  * complete_pending_deletions(): nightly sweep for requests that became
--    possible later (dues paid, written off, money handed over).
--  * team_deletion_requests(): captains/treasurers see who asked to leave and
--    what they still owe, so the captain can write it off.
--  * The admin can delete any player's photo (for deletion requests by email).
--  * balances_for: a "refund given up" (an outgoing write-off) settles what the
--    team owed; only incoming write-offs reduce what a player owes.
-- =============================================================================

create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off' and direction = 'in') as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal
$$;

create or replace function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_auth uuid; r record;
begin
  select auth_user_id into v_auth from public.profiles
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

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, upi_enc = null, avatar_url = null,
         player_types = '{}', auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;

  -- Remove the login itself. If Auth refuses, the erasure still stands and the
  -- orphaned login (no profile) can be deleted in Supabase -> Authentication.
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

-- What stands in the way of deleting my account.
create function public.my_deletion_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requested_at', p.deletion_requested_at,
    'captain_of', coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name) order by t.name)
                              from public.teams t where t.captain_id = p.id), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('team_id', b.team_id, 'name', t.name,
                                                          'balance', b.balance_paise, 'held', b.held_paise, 'net', b.net_paise)
                                        order by t.name)
                         from public.balances_for(null, p.id) b join public.teams t on t.id = b.team_id
                         where b.net_paise <> 0 or b.held_paise <> 0), '[]'::jsonb)
  )
  from public.profiles p where p.id = public.require_me()
$$;

create function public.complete_pending_deletions() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; r record;
begin
  for r in select id from public.profiles where deletion_requested_at is not null and deleted_at is null loop
    if public.try_complete_deletion(r.id) then v := v + 1; end if;
  end loop;
  return v;
end;
$$;

create function public.team_deletion_requests(p_team uuid)
returns table (player_id uuid, requested_at timestamptz, owes_paise bigint, holds_paise bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    select p.id, p.deletion_requested_at, greatest(b.balance_paise, 0), greatest(b.held_paise, 0)
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team
    left join public.balances_for(p_team, null) b on b.player_id = p.id
    where p.deletion_requested_at is not null and p.deleted_at is null;
end;
$$;

-- Admin version now logs, and says why it's waiting.
create or replace function public.admin_request_deletion(p_player uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_result text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if exists (select 1 from public.teams where captain_id = p_player) then
    raise exception 'This player is a captain. Change the captain of their teams first';
  end if;
  if exists (select 1 from public.profiles where id = p_player and deleted_at is not null) then
    raise exception 'This player is already deleted';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = p_player;
  v_result := case when public.try_complete_deletion(p_player) then 'deleted' else 'pending' end;
  perform public.admin_log(null, 'admin_request_deletion', 'profile', p_player, jsonb_build_object('result', v_result));
  return v_result;
end;
$$;

-- Admin can remove anyone's photo (needed when deleting an account for them).
create policy "avatars: admin deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and public.is_admin());

revoke execute on function public.try_complete_deletion(uuid) from public, anon, authenticated;
revoke execute on function public.complete_pending_deletions() from public, anon, authenticated;
revoke execute on function public.my_deletion_check() from public, anon;
revoke execute on function public.team_deletion_requests(uuid) from public, anon;
grant execute on function public.my_deletion_check() to authenticated;
grant execute on function public.team_deletion_requests(uuid) to authenticated;

-- Nightly at 03:15 India time (21:45 UTC).
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-deletions';
  perform cron.schedule('cricsplit-deletions', '45 21 * * *', 'select public.complete_pending_deletions()');
exception when others then
  raise notice 'Nightly deletion sweep not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
