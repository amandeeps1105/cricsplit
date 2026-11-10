-- =============================================================================
-- Admin dashboard, phase 1 (read-only)
--  * admin_overview():   headline numbers.
--  * admin_players():    every player with login status, masked email,
--                        teams, Form, last active; filters and paging.
--  * admin_team_list():  every team with captain, treasurer, counts, money.
--  * admin_matches():    every match; draft / finalized filter; old drafts.
--  * admin_attention():  things that need a look.
--  * admin_activity():   the audit log, newest first.
-- All check is_admin() themselves. Phone numbers and emails only ever leave
-- the database masked, admin included.
-- =============================================================================

-- "amandeep@gmail.com" -> "am••••@gmail.com"
create or replace function public.mask_email(p text) returns text
language sql immutable set search_path = public as $$
  select case when p is null or position('@' in p) = 0 then null
              else left(split_part(p, '@', 1), 2) || '••••@' || split_part(p, '@', 2) end
$$;

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select jsonb_build_object(
    'players_registered', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null),
    'players_not_registered', (select count(*) from public.profiles where auth_user_id is null and deleted_at is null),
    'players_deleted', (select count(*) from public.profiles where deleted_at is not null),
    'new_players_7d', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null and created_at > now() - interval '7 days'),
    'active_players_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'teams_active', (select count(*) from public.teams where closed_at is null),
    'teams_closed', (select count(*) from public.teams where closed_at is not null),
    'matches_draft', (select count(*) from public.matches where status = 'draft'),
    'matches_finalized', (select count(*) from public.matches where status = 'finalized'),
    'matches_7d', (select count(*) from public.matches where created_at > now() - interval '7 days'),
    'costs_paise', (select coalesce(sum(e.amount_paise), 0) from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'),
    'collected_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'confirmed' and direction = 'in' and method <> 'write_off'),
    'outstanding_paise', (select coalesce(sum(greatest(b.net_paise, 0)), 0) from public.teams t
                            cross join lateral public.balances_for(t.id, null) b
                            where b.player_id <> coalesce(t.treasurer_id, t.captain_id)),
    'in_review', (select count(*) from public.payments where status = 'claimed'),
    'in_review_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'claimed'),
    'deletion_pending', (select count(*) from public.profiles where deletion_requested_at is not null and deleted_at is null)
  ) into v;
  return v;
end;
$$;

create function public.admin_players(
  p_query text default null, p_filter text default 'all', p_grade text default null,
  p_limit int default 30, p_offset int default 0
)
returns table (
  player_id uuid, full_name text, avatar_url text, status text,
  phone text, phone_verified boolean, email text, email_verified boolean,
  teams text, team_count int, pay_grade text, dues_count int, owes_paise bigint,
  joined_at timestamptz, last_active timestamptz, total bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
  with base as (
    select p.*, u.phone as u_phone, u.phone_confirmed_at, u.email as u_email, u.email_confirmed_at, u.last_sign_in_at,
           case when p.deleted_at is not null then 'deleted'
                when p.deletion_requested_at is not null then 'deletion_pending'
                when p.auth_user_id is not null then 'registered'
                else 'not_registered' end as st
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
  ),
  filtered as (
    select * from base b
    where (p_filter is null or p_filter = 'all' and b.st <> 'deleted' or b.st = p_filter)
      and (p_grade is null or (p_grade = 'unrated' and b.pay_grade is null) or b.pay_grade = p_grade)
      and (v_q is null or b.full_name ilike '%' || v_q || '%'
           or (length(v_digits) >= 4 and coalesce(b.phone, b.u_phone, '') like '%' || v_digits || '%')
           or b.id::text = v_q)
  )
  select f.id, f.full_name, f.avatar_url, f.st,
         public.mask_phone(coalesce(nullif(f.u_phone, ''), f.phone)),
         f.phone_confirmed_at is not null and coalesce(f.u_phone, '') <> '',
         public.mask_email(f.u_email),
         f.email_confirmed_at is not null and f.u_email is not null,
         (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
            from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = f.id),
         (select count(*)::int from public.team_members tm where tm.player_id = f.id and tm.status = 'active'),
         f.pay_grade, f.dues_count,
         coalesce((select sum(greatest(b.balance_paise, 0))::bigint from public.balances_for(null, f.id) b), 0),
         f.created_at, f.last_sign_in_at,
         count(*) over ()
  from filtered f
  order by f.last_sign_in_at desc nulls last, f.full_name
  limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;

create function public.admin_team_list(p_filter text default 'active', p_query text default null)
returns table (
  team_id uuid, name text, logo_url text, created_at timestamptz, closed_at timestamptz,
  captain_id uuid, captain_name text, captain_can_login boolean, treasurer_name text,
  players int, unregistered int, matches int, finalized int, drafts int,
  costs_paise bigint, outstanding_paise bigint, in_review int, last_activity timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at, t.closed_at,
           t.captain_id, c.full_name, c.auth_user_id is not null and c.deleted_at is null, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'draft'),
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
                     where e.team_id = t.id), 0),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed'),
           greatest(t.created_at, (select max(a.created_at) from public.audit_log a where a.team_id = t.id))
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    where (p_filter = 'all' or (p_filter = 'closed') = (t.closed_at is not null))
      and (nullif(btrim(coalesce(p_query, '')), '') is null or t.name ilike '%' || btrim(p_query) || '%')
    order by 18 desc nulls last, t.name;
end;
$$;

create function public.admin_matches(
  p_status text default 'all', p_team uuid default null, p_query text default null,
  p_limit int default 30, p_offset int default 0
)
returns table (
  match_id uuid, team_id uuid, team_name text, opponent text, venue text, match_date date,
  status text, created_at timestamptz, finalized_at timestamptz,
  total_paise bigint, players int, waived int, costs int, old_draft boolean, total bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select m.id, m.team_id, t.name, m.opponent, m.venue, m.match_date, m.status::text, m.created_at, m.finalized_at,
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e where e.match_id = m.id), 0),
           (select count(*)::int from public.match_participants mp where mp.match_id = m.id),
           (select count(*)::int from public.match_participants mp where mp.match_id = m.id and mp.waived),
           (select count(*)::int from public.expenses e where e.match_id = m.id),
           m.status = 'draft' and m.created_at < now() - interval '7 days',
           count(*) over ()
    from public.matches m
    join public.teams t on t.id = m.team_id
    where (p_status = 'all' or (p_status = 'old_drafts' and m.status = 'draft' and m.created_at < now() - interval '7 days')
           or m.status::text = p_status)
      and (p_team is null or m.team_id = p_team)
      and (nullif(btrim(coalesce(p_query, '')), '') is null
           or coalesce(m.opponent, '') ilike '%' || btrim(p_query) || '%' or t.name ilike '%' || btrim(p_query) || '%')
    order by m.match_date desc, m.created_at desc
    limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;

-- Things worth a look, most urgent first.
create function public.admin_attention()
returns table (kind text, title text, detail text, team_id uuid, ref_id uuid, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select 'review'::text, 'Payment In Review for over 3 days', t.name || ': ' || p.full_name || ', ₹' || (pm.amount_paise / 100)::text,
           pm.team_id, pm.id, pm.created_at
    from public.payments pm join public.teams t on t.id = pm.team_id join public.profiles p on p.id = pm.player_id
    where pm.status = 'claimed' and pm.created_at < now() - interval '3 days'
    union all
    select 'captain', 'Captain can''t log in', t.name || ': ' || c.full_name || case when c.deleted_at is not null then ' (deleted)' else ' (not registered)' end,
           t.id, t.id, t.created_at
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and (c.auth_user_id is null or c.deleted_at is not null)
    union all
    select 'draft', 'Draft match not finalized for over 7 days', t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
           m.team_id, m.id, m.created_at
    from public.matches m join public.teams t on t.id = m.team_id
    where m.status = 'draft' and m.created_at < now() - interval '7 days'
    union all
    select 'deletion', 'Waiting to be deleted (still owes)', p.full_name, null::uuid, p.id, p.deletion_requested_at
    from public.profiles p
    where p.deletion_requested_at is not null and p.deleted_at is null
    order by 6;
end;
$$;

create function public.admin_activity(p_team uuid default null, p_limit int default 50, p_offset int default 0)
returns table (
  id bigint, created_at timestamptz, actor_name text, team_id uuid, team_name text,
  action text, entity text, entity_id uuid, details jsonb, total bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select a.id, a.created_at, coalesce(p.full_name, 'System'), a.team_id, t.name, a.action, a.entity, a.entity_id, a.details,
           count(*) over ()
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_id
    left join public.teams t on t.id = a.team_id
    where p_team is null or a.team_id = p_team
    order by a.created_at desc, a.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;

revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_players(text, text, text, int, int) from public, anon;
revoke execute on function public.admin_team_list(text, text) from public, anon;
revoke execute on function public.admin_matches(text, uuid, text, int, int) from public, anon;
revoke execute on function public.admin_attention() from public, anon;
revoke execute on function public.admin_activity(uuid, int, int) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_players(text, text, text, int, int) to authenticated;
grant execute on function public.admin_team_list(text, text) to authenticated;
grant execute on function public.admin_matches(text, uuid, text, int, int) to authenticated;
grant execute on function public.admin_attention() to authenticated;
grant execute on function public.admin_activity(uuid, int, int) to authenticated;
