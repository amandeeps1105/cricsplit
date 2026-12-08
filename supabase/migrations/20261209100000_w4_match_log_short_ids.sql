-- =============================================================================
-- W4 (owner, 9 Dec 2026).
--
-- * Short IDs: every team gets one like T-7KQ3P and every match one like M-4H9X2C (random, never
--   reused, no 0/O/1/I). Existing teams and matches get theirs now. Shown on the team and match pages,
--   searchable in Admin, printed on the match PDF.
-- * "Ground" is called "Ground Fee" everywhere (cat_label); other cost types keep their names.
-- * Waiver lines show the amount taken off, compared with what the others pay for that cost:
--   "Reduced ₹5 (Ground Fee): Birthday", "Waived ₹15 (Ground Fee): Injured". Payments and Home → Activity
--   use the same rule (usual_share), so every screen agrees.
-- * match_log: what happened in a match, newest first, in plain words (captain, treasurer and admin only).
-- * my_activity gets p_before, for the Activity page's "Show more" (up to 50 at a time).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Short IDs
-- ---------------------------------------------------------------------------
create function public.new_short_id(p_prefix text, p_len int) returns text
language plpgsql volatile set search_path = public as $$
declare
  v_abc text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_id  text;
begin
  loop
    v_id := p_prefix || '-' || (select string_agg(substr(v_abc, 1 + floor(random() * 32)::int, 1), '')
                                  from generate_series(1, p_len));
    exit when not exists (select 1 from public.teams where short_id = v_id)
          and not exists (select 1 from public.matches where short_id = v_id);
  end loop;
  return v_id;
end;
$$;
revoke execute on function public.new_short_id(text, int) from public, anon, authenticated;

-- Both columns first (new_short_id looks in both tables), then fill in existing teams and matches,
-- then every new one gets its own automatically.
alter table public.teams add column short_id text;
alter table public.matches add column short_id text;
update public.teams set short_id = public.new_short_id('T', 5) where short_id is null;
update public.matches set short_id = public.new_short_id('M', 6) where short_id is null;
alter table public.teams alter column short_id set default public.new_short_id('T', 5), alter column short_id set not null;
alter table public.matches alter column short_id set default public.new_short_id('M', 6), alter column short_id set not null;
alter table public.teams add constraint teams_short_id_key unique (short_id);
alter table public.matches add constraint matches_short_id_key unique (short_id);

-- ---------------------------------------------------------------------------
-- Cost type names ("Ground Fee") and the usual share of a cost
-- ---------------------------------------------------------------------------
create function public.cat_label(p public.expense_category) returns text
language sql immutable set search_path = public as $$
  select case p when 'ground' then 'Ground Fee' else initcap(p::text) end
$$;

-- What most of the players paying a cost in full pay (null when nobody pays it in full).
create function public.usual_share(p_expense uuid) returns bigint
language sql stable set search_path = public as $$
  select x.amount_paise from public.expense_shares x
   where x.expense_id = p_expense and x.adjustment = 'none' and x.amount_paise > 0
   group by x.amount_paise order by count(*) desc, x.amount_paise desc limit 1
$$;
revoke execute on function public.usual_share(uuid) from public, anon, authenticated;

-- The match screen's waiver lines (same as shared/match-view.ts whoOwes): "Waived: Birthday",
-- "Waiver removed: …", "Waived ₹15 (Ground Fee): Injured", "Reduced ₹5 (Balls): Student / not earning".
create or replace function public.waiver_notes(p_match uuid, p_player uuid) returns text[]
language sql stable set search_path = public as $$
  with mp as (
    select waived, waive_reason, unwaive_reason, unwaived_at
    from public.match_participants where match_id = p_match and player_id = p_player
  ),
  costs as (
    select e.created_at, e.id, e.category, s.adjustment, s.adjustment_reason, s.amount_paise,
           public.usual_share(e.id) as usual
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where e.match_id = p_match and e.adjustment_id is null and s.adjustment in ('waived', 'fixed')
  ),
  lines as (
    select 0 as o, null::timestamptz as at, null::uuid as id,
           case when waived then 'Waived' || coalesce(': ' || waive_reason, '')
                when unwaived_at is not null then 'Waiver removed' || coalesce(': ' || unwaive_reason, '') end as t
    from mp
    union all
    select 1, created_at, id,
           case when adjustment = 'waived' then 'Waived' else 'Reduced' end
           || case when usual > amount_paise then ' ' || public.rupees_text(usual - amount_paise)
                   when adjustment = 'fixed' then ' fee' else '' end
           || ' (' || public.cat_label(category) || ')' || coalesce(': ' || adjustment_reason, '')
    from costs
  )
  select coalesce(array_agg(t order by o, at, id), '{}') from lines where t is not null
$$;

-- Waived and reduced fees, now measured like the match screen: what the others pay minus what he pays.
create or replace function public.waivers_for(p_player uuid)
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  with lines as (
    select m.id as match_id, m.team_id, t.name as team_name, m.match_date, m.opponent, m.finalized_at,
           mp.waived as match_waived, mp.waive_reason, e.created_at, s.adjustment, s.adjustment_reason,
           s.amount_paise, public.usual_share(e.id) as usual
      from public.match_participants mp
      join public.matches m on m.id = mp.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
      join public.expenses e on e.match_id = m.id and e.adjustment_id is null
      join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.player_id = p_player
  )
  select match_id, team_id, team_name, match_date,
         coalesce('vs ' || nullif(btrim(opponent), ''), 'Match'), finalized_at,
         case when sum(amount_paise) = 0 then 'waived' else 'reduced' end,
         coalesce(sum(greatest(coalesce(usual, 0) - amount_paise, 0))
                    filter (where match_waived or adjustment in ('waived', 'fixed')), 0)::bigint,
         coalesce(max(waive_reason) filter (where match_waived),
                  string_agg(distinct adjustment_reason, '; ') filter (where adjustment in ('waived', 'fixed')))
    from lines
   group by match_id, team_id, team_name, match_date, opponent, finalized_at
  having bool_or(match_waived) or bool_or(adjustment in ('waived', 'fixed'))
$$;
drop function public.even_share(uuid);

-- ---------------------------------------------------------------------------
-- Match log: captain, treasurer (of that team) and admin only. Plain words, built here so the website
-- and the app say the same thing. Never phone numbers, UPI IDs or emails.
-- ---------------------------------------------------------------------------
create function public.match_log(p_match uuid)
returns table (at timestamptz, who text, what text, tone text)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid;
begin
  select m.team_id into v_team from public.matches m where m.id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not (public.is_admin() or public.is_manager(v_team)) then
    perform public.deny('Only the captain or treasurer can see the match log');
  end if;
  return query
  with a as (
    select l.id, l.created_at, l.actor_id, l.action, l.entity, l.entity_id, l.details,
           coalesce(l.details -> 'after', l.details) as cur, l.details -> 'before' as old
      from public.audit_log l
     where l.team_id = v_team and l.entity in ('matches', 'expenses', 'match_adjustments')
  ),
  my_costs as (   -- every cost this match ever had (also deleted ones), with its latest known details
    select distinct on (a.entity_id) a.entity_id as id, a.cur
      from a
     where a.entity = 'expenses' and a.action in ('insert', 'update', 'delete') and a.cur ->> 'match_id' = p_match::text
     order by a.entity_id, a.id desc
  ),
  name_of as (select p.id, p.full_name from public.profiles p),
  lines as (
    -- The match itself.
    select a.id, a.created_at, a.actor_id,
           case
             when a.action = 'insert' then 'created the match'
             when a.action = 'waive' then 'waived ' || coalesce((select full_name from name_of where id = (a.details ->> 'player_id')::uuid), 'a player')
                  || '''s fee for the match' || coalesce(': ' || (a.details ->> 'reason'), '')
             when a.action = 'unwaive' then 'removed ' || coalesce((select full_name from name_of where id = (a.details ->> 'player_id')::uuid), 'a player')
                  || '''s waiver' || coalesce(': ' || (a.details ->> 'reason'), '')
             when a.action = 'update' and a.old ->> 'status' = 'draft' and a.cur ->> 'status' = 'finalized' then 'finalized the match'
             when a.action = 'update' and a.old ->> 'status' = 'finalized' and a.cur ->> 'status' = 'draft' then 'reopened the match'
             when a.action = 'update' and a.old ->> 'archived_at' is null and a.cur ->> 'archived_at' is not null then 'archived the match'
             when a.action = 'update' and a.old ->> 'archived_at' is not null and a.cur ->> 'archived_at' is null then 'brought the match back from the archive'
             when a.action = 'update' and (a.old ->> 'match_date', a.old ->> 'opponent', a.old ->> 'venue')
                  is distinct from (a.cur ->> 'match_date', a.cur ->> 'opponent', a.cur ->> 'venue') then 'changed the match details'
           end as what,
           case when a.action in ('waive', 'unwaive') then 'gold'
                when a.cur ->> 'status' is distinct from a.old ->> 'status' then 'green' else 'neutral' end as tone
      from a
     where a.entity = 'matches' and a.entity_id = p_match
    union all
    -- Costs added, changed, removed.
    select a.id, a.created_at, a.actor_id,
           case a.action
             when 'insert' then 'added ' || public.cat_label((a.cur ->> 'category')::public.expense_category) || ' '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint)
                  || ', paid by ' || coalesce((select full_name from name_of where id = (a.cur ->> 'paid_by')::uuid), 'a former player')
             when 'delete' then 'removed ' || public.cat_label((a.cur ->> 'category')::public.expense_category) || ' '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint)
             else case when (a.old ->> 'amount_paise', a.old ->> 'category', a.old ->> 'paid_by', a.old ->> 'split_type', a.old ->> 'description')
                            is distinct from (a.cur ->> 'amount_paise', a.cur ->> 'category', a.cur ->> 'paid_by', a.cur ->> 'split_type', a.cur ->> 'description')
                       then 'changed ' || public.cat_label((a.cur ->> 'category')::public.expense_category)
                            || case when a.old ->> 'amount_paise' is distinct from a.cur ->> 'amount_paise'
                                    then ' from ' || public.rupees_text((a.old ->> 'amount_paise')::bigint) || ' to '
                                         || public.rupees_text((a.cur ->> 'amount_paise')::bigint) else '' end end
           end,
           case a.action when 'insert' then 'green' when 'delete' then 'red' else 'neutral' end
      from a
     where a.entity = 'expenses' and a.action in ('insert', 'update', 'delete') and a.cur ->> 'match_id' = p_match::text
       and a.cur ->> 'adjustment_id' is null
    union all
    -- Reduced, waived or charged-anyway players on a cost (saved with the cost).
    select a.id, a.created_at, a.actor_id,
           case x ->> 'adjustment'
             when 'waived' then 'waived '
             when 'fixed' then 'reduced '
             else 'charged ' end
           || coalesce((select full_name from name_of where id = (x ->> 'player_id')::uuid), 'a player') || '''s '
           || public.cat_label((c.cur ->> 'category')::public.expense_category)
           || case when x ->> 'adjustment' = 'fixed' and x ->> 'fixed_paise' is not null
                   then ' to ' || public.rupees_text((x ->> 'fixed_paise')::bigint) else '' end
           || case when x ->> 'adjustment' = 'charged' then ' anyway' else '' end
           || coalesce(': ' || nullif(x ->> 'reason', ''), ''),
           'gold'
      from a
      join my_costs c on c.id = a.entity_id
      cross join lateral jsonb_array_elements(case when jsonb_typeof(a.details) = 'array' then a.details else '[]'::jsonb end) x
     where a.entity = 'expenses' and a.action = 'adjust_shares'
    union all
    -- Extra costs and refunds after finalizing.
    select a.id, a.created_at, a.actor_id,
           case
             when a.action = 'insert' then 'added ' || case a.cur ->> 'kind' when 'refund' then 'a refund' else 'an extra cost' end
                  || ' (' || public.cat_label((a.cur ->> 'category')::public.expense_category) || ') '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint) || coalesce(': ' || (a.cur ->> 'reason'), '')
             when a.action = 'update' and a.old ->> 'status' is distinct from a.cur ->> 'status' then
                  case a.cur ->> 'status' when 'counted' then 'counted the ' when 'cancelled' then 'cancelled the '
                       when 'questioned' then 'questioned the ' when 'corrected' then 'corrected the ' else 'updated the ' end
                  || case a.cur ->> 'kind' when 'refund' then 'refund' else 'extra cost' end || ' of '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint)
           end,
           case when a.action = 'insert' then 'green' else 'neutral' end
      from a
     where a.entity = 'match_adjustments' and a.cur ->> 'match_id' = p_match::text
  )
  select l.created_at, coalesce((select full_name from name_of where id = l.actor_id), 'CricSplit'), l.what, l.tone
    from lines l
   where l.what is not null
   order by l.created_at desc, l.id desc
   limit 200;
end;
$$;
revoke execute on function public.match_log(uuid) from public, anon;
grant execute on function public.match_log(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Home → Activity and the Activity page: p_before pages back ("Show more"), up to 50 at a time.
drop function public.my_activity(int, boolean);
create function public.my_activity(p_limit int default 12, p_waivers boolean default false, p_before timestamptz default null)
returns table (kind text, at timestamptz, team_id uuid, team_name text, match_id uuid, title text,
               amount_paise bigint, method text, pay_app text, who text, note text)
language sql stable security definer set search_path = public as $$
  with me as (select public.me() as id),
  dues as (
    select 'due'::text as kind, m.finalized_at as at, m.team_id, t.name as team_name, m.id as match_id,
           coalesce('vs ' || nullif(btrim(m.opponent), ''), 'Match') as title,
           sum(s.amount_paise)::bigint as amount_paise, null::text as method, null::text as pay_app, null::text as who,
           null::text as note
      from me
      join public.expense_shares s on s.player_id = me.id
      join public.expenses e on e.id = s.expense_id
      join public.matches m on m.id = e.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
     group by m.id, m.finalized_at, m.team_id, t.name, m.opponent
    having sum(s.amount_paise) > 0
  ),
  mine as (
    select case
             when p.direction = 'out' then 'paid_back'
             when p.status = 'claimed' then 'in_review'
             when p.status = 'confirmed' then 'paid'
             else 'not_received'
           end,
           case
             when p.status = 'rejected' then coalesce(p.rejected_at, p.paid_at)
             when p.status = 'confirmed' and p.direction = 'in' then coalesce(p.confirmed_at, p.paid_at)
             else p.paid_at
           end,
           p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app, null::text, null::text
      from me
      join public.payments p on p.player_id = me.id and p.method <> 'write_off'
      join public.teams t on t.id = p.team_id
  ),
  waiting as (
    select 'to_approve', p.paid_at, p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app,
           pr.full_name, null::text
      from me
      join public.teams t on coalesce(t.treasurer_id, t.captain_id) = me.id and t.closed_at is null
      join public.payments p on p.team_id = t.id and p.status = 'claimed' and p.direction = 'in' and p.player_id <> me.id
      join public.profiles pr on pr.id = p.player_id
  ),
  waivers as (
    select w.kind, w.at, w.team_id, w.team_name, w.match_id, w.title, w.saved_paise, null::text, null::text,
           null::text, w.reason
      from me, public.waivers_for(me.id) w
     where coalesce(p_waivers, false)
  )
  select * from (
    select * from dues
    union all select * from mine
    union all select * from waiting
    union all select * from waivers
  ) x
  where x.at is not null and (p_before is null or x.at < p_before)
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;
revoke execute on function public.my_activity(int, boolean, timestamptz) from public, anon;
grant execute on function public.my_activity(int, boolean, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: search by short ID (T-…, M-…; a team's ID also finds its matches) and show it.
-- ---------------------------------------------------------------------------
drop function public.admin_matches(text, uuid, text, int, int);
create function public.admin_matches(
  p_status text default 'all', p_team uuid default null, p_query text default null,
  p_limit int default 30, p_offset int default 0
)
returns table (
  match_id uuid, team_id uuid, team_name text, opponent text, venue text, match_date date,
  status text, created_at timestamptz, finalized_at timestamptz,
  total_paise bigint, players int, waived int, costs int, old_draft boolean, total bigint, short_id text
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
           count(*) over (),
           m.short_id
    from public.matches m
    join public.teams t on t.id = m.team_id
    where (p_status = 'all' or (p_status = 'old_drafts' and m.status = 'draft' and m.created_at < now() - interval '7 days')
           or m.status::text = p_status)
      and (p_team is null or m.team_id = p_team)
      and (nullif(btrim(coalesce(p_query, '')), '') is null
           or coalesce(m.opponent, '') ilike '%' || btrim(p_query) || '%' or t.name ilike '%' || btrim(p_query) || '%'
           or upper(btrim(p_query)) in (m.short_id, t.short_id))
    order by m.match_date desc, m.created_at desc
    limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_matches(text, uuid, text, int, int) from public, anon;
grant execute on function public.admin_matches(text, uuid, text, int, int) to authenticated;

drop function public.admin_team_list(text, text);
create function public.admin_team_list(p_filter text default 'active', p_query text default null)
returns table (team_id uuid, name text, logo_url text, created_at timestamptz, closed_at timestamptz, captain_id uuid,
               captain_name text, captain_can_login boolean, treasurer_name text, players integer, unregistered integer,
               matches integer, finalized integer, drafts integer, costs_paise bigint, outstanding_paise bigint,
               in_review integer, last_activity timestamptz, captain_standing text, short_id text)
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
           greatest(t.created_at, (select max(a.created_at) from public.audit_log a where a.team_id = t.id)),
           nullif(public.standing_of(t.captain_id), 'ok'),
           t.short_id
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    where (p_filter = 'all' or (p_filter = 'closed') = (t.closed_at is not null))
      and (nullif(btrim(coalesce(p_query, '')), '') is null or t.name ilike '%' || btrim(p_query) || '%'
           or upper(btrim(p_query)) = t.short_id)
    order by 18 desc nulls last, t.name;
end;
$$;
revoke execute on function public.admin_team_list(text, text) from public, anon;
grant execute on function public.admin_team_list(text, text) to authenticated;
