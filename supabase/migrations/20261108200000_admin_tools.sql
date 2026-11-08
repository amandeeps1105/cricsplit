-- =============================================================================
-- Admin tools (only profiles with is_admin = true)
--  * admin_teams: every team at a glance
--  * admin_find_players / admin_possible_duplicates: look players up
--  * admin_set_captain, admin_rename_team, admin_fix_player: fix mistakes
--  * admin_merge_players: fold a duplicate account into the real one
--  * admin_refresh_grades: recalculate every Pay Grade now
-- Every change is written to the audit log.
-- =============================================================================

create function public.admin_log(p_team uuid, p_action text, p_entity text, p_entity_id uuid, p_details jsonb)
returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (p_team, public.me(), p_action, p_entity, p_entity_id, p_details);
$$;

create function public.admin_teams()
returns table (
  team_id uuid, name text, logo_url text, created_at timestamptz,
  captain_id uuid, captain_name text, treasurer_name text,
  players int, unregistered int, matches int, finalized int,
  outstanding_paise bigint, in_review int
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at,
           t.captain_id, c.full_name, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed')
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    order by t.name;
end;
$$;

create function public.admin_find_players(p_query text)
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
    select p.id, p.full_name, p.phone, p.verified_at is not null,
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

-- Players who share a name (ignoring case and spaces): likely duplicates.
create function public.admin_possible_duplicates()
returns table (group_name text, player_id uuid, full_name text, phone text, verified boolean, login text, teams text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    with live as (
      select p.*, lower(regexp_replace(btrim(p.full_name), '\s+', ' ', 'g')) as key
      from public.profiles p where p.deleted_at is null
    ), dup as (select key from live group by key having count(*) > 1)
    select l.key, l.id, l.full_name, l.phone, l.verified_at is not null,
           case when l.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone' else 'google' end,
           (select string_agg(t.name, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = l.id)
    from live l join dup d on d.key = l.key
    left join auth.users u on u.id = l.auth_user_id
    order by l.key, l.created_at;
end;
$$;

create function public.admin_set_captain(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_old uuid;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active') then
    raise exception 'The new captain must be an active member of the team';
  end if;
  select captain_id into v_old from public.teams where id = p_team;
  update public.teams
     set captain_id = p_player,
         treasurer_id = case when treasurer_id = p_player then null else treasurer_id end
   where id = p_team;
  perform public.admin_log(p_team, 'admin_set_captain', 'team', p_team, jsonb_build_object('from', v_old, 'to', p_player));
end;
$$;

create function public.admin_rename_team(p_team uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Team names are 1 to 60 characters'; end if;
  update public.teams set name = btrim(p_name) where id = p_team;
  if not found then raise exception 'Team not found'; end if;
  perform public.admin_log(p_team, 'admin_rename_team', 'team', p_team, jsonb_build_object('name', btrim(p_name)));
end;
$$;

-- Fix a name, or the number of a player who hasn't registered yet (a
-- registered player's number is tied to his login and can't be changed here).
create function public.admin_fix_player(p_player uuid, p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v public.profiles;
  v_phone text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into v from public.profiles where id = p_player;
  if not found then raise exception 'Player not found'; end if;
  if length(btrim(coalesce(p_full_name, ''))) not between 1 and 80 then raise exception 'Names are 1 to 80 characters'; end if;
  v_phone := case when nullif(btrim(coalesce(p_phone, '')), '') is null then v.phone else public.normalize_phone(p_phone) end;
  if v_phone is distinct from v.phone then
    if v.auth_user_id is not null then
      raise exception 'This player has registered; only he can change his number';
    end if;
    if exists (select 1 from public.profiles where phone = v_phone and id <> p_player) then
      raise exception 'Another player already has this number. Merge the two instead';
    end if;
  end if;
  update public.profiles set full_name = btrim(p_full_name), phone = v_phone where id = p_player;
  perform public.admin_log(null, 'admin_fix_player', 'profile', p_player,
    jsonb_build_object('name', btrim(p_full_name), 'phone_changed', v_phone is distinct from v.phone));
end;
$$;

-- Fold p_remove into p_keep: teams, matches, shares, spends, payments and
-- history all move to p_keep, then p_remove is deleted. Refuses when it
-- can't be done cleanly.
create function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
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
         upi_id = coalesce(k.upi_id, r.upi_id),
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, 'admin_merge_players', 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
end;
$$;

create function public.admin_refresh_grades() returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return public.refresh_all_pay_grades();
end;
$$;

revoke execute on function public.admin_log(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_teams() from public, anon;
revoke execute on function public.admin_find_players(text) from public, anon;
revoke execute on function public.admin_possible_duplicates() from public, anon;
revoke execute on function public.admin_set_captain(uuid, uuid) from public, anon;
revoke execute on function public.admin_rename_team(uuid, text) from public, anon;
revoke execute on function public.admin_fix_player(uuid, text, text) from public, anon;
revoke execute on function public.admin_merge_players(uuid, uuid) from public, anon;
revoke execute on function public.admin_refresh_grades() from public, anon;
grant execute on function public.admin_teams() to authenticated;
grant execute on function public.admin_find_players(text) to authenticated;
grant execute on function public.admin_possible_duplicates() to authenticated;
grant execute on function public.admin_set_captain(uuid, uuid) to authenticated;
grant execute on function public.admin_rename_team(uuid, text) to authenticated;
grant execute on function public.admin_fix_player(uuid, text, text) to authenticated;
grant execute on function public.admin_merge_players(uuid, uuid) to authenticated;
grant execute on function public.admin_refresh_grades() to authenticated;
