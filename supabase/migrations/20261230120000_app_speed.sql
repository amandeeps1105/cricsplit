-- =============================================================================
-- 30 Dec 2026 (owner: "a few pages are very slow"): fewer and faster questions. No amount changes, nobody sees anything new.
--  * team_payment_matches() and team_reverse_until(): worked out player by player (or payment by payment), adding up the team's
--    money again each time. Now once for the whole team. Same rules, same answers.
--  * team_roster(), match_pay_details(), match_proofs(): the same thing was looked up again for every player. Now once.
--  * app_screen(): what one app screen needs, in one answer instead of 10 to 20 separate ones. It runs with the player's own
--    rights (security invoker): it asks exactly what the app asked before, and every rule and refusal applies as before.
-- Changes no table, no data and no permission on anything that exists.
-- =============================================================================
begin;

create or replace function public.team_payment_matches(p_team uuid)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
  with sh as (
    select e.match_id as mid, s.player_id as pid, sum(s.amount_paise)::bigint as amt
      from public.matches m join public.expenses e on e.match_id = m.id join public.expense_shares s on s.expense_id = e.id
     where m.team_id = p_team and m.status = 'finalized' group by 1, 2
  ),
  up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
      from public.matches m join public.expenses e on e.match_id = m.id
     where m.team_id = p_team and m.status = 'finalized' group by 1, 2
  ),
  bal as materialized (select b.player_id as pid, b.owed_paise, b.balance_paise from public.balances_for(p_team, null) b),
  -- Money in: each player's matches in order, and how much of them something else (what he paid upfront, waivers) has covered.
  due as (
    select sh.pid, sh.mid, sh.amt - least(sh.amt, coalesce(up.amt, 0)) as amt
      from sh left join up on up.mid = sh.mid and up.pid = sh.pid
     where sh.amt > 0 and sh.amt - least(sh.amt, coalesce(up.amt, 0)) > 0
  ),
  due_slots as (
    select due.pid, m.opponent::text as opponent, m.match_date,
           sum(due.amt) over w - due.amt as lo, sum(due.amt) over w as hi
      from due join public.matches m on m.id = due.mid
    window w as (partition by due.pid order by m.match_date, m.created_at, m.id)
  ),
  own as (
    select sh.pid, sum(least(sh.amt, coalesce(up.amt, 0))) as amt
      from sh left join up on up.mid = sh.mid and up.pid = sh.pid where sh.amt > 0 group by 1
  ),
  pays as (
    select p.id, p.player_id as pid, p.direction, p.amount_paise,
           sum(p.amount_paise) over (partition by p.player_id, p.direction order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum,
           sum(p.amount_paise) over (partition by p.player_id, p.direction) as total
      from public.payments p
     where p.team_id = p_team and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  money_in as (
    select pays.id, pays.pid, pays.amount_paise, pays.cum
           + greatest(0, greatest(0, coalesce(greatest(0, bal.owed_paise - greatest(0, bal.balance_paise)), 0) - coalesce(own.amt, 0)) - pays.total) as upto
      from pays left join bal on bal.pid = pays.pid left join own on own.pid = pays.pid where pays.direction = 'in'
  ),
  -- Pay-backs: what the team owed him, match by match.
  surplus as (
    select up.pid, m.opponent::text as opponent, m.match_date, m.created_at, m.id as mid,
           coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin, (up.amt - coalesce(sh.amt, 0))::bigint as amt
      from up join public.matches m on m.id = up.mid left join sh on sh.mid = up.mid and sh.pid = up.pid
     where up.amt - coalesce(sh.amt, 0) > 0
  ),
  back_slots as (
    select s.pid, s.opponent, s.match_date, sum(s.amt) over w - s.amt as lo, sum(s.amt) over w as hi, sum(s.amt) over (partition by s.pid) as total
      from surplus s window w as (partition by s.pid order by s.fin, s.created_at, s.mid)
  ),
  money_out as (
    select pays.id, pays.pid, pays.amount_paise, pays.cum
           + greatest(0, coalesce((select max(b.total) from back_slots b where b.pid = pays.pid), 0)
                         - greatest(0, -coalesce(bal.balance_paise, 0)) - pays.total) as upto
      from pays left join bal on bal.pid = pays.pid where pays.direction = 'out'
  )
  select i.id, jsonb_agg(jsonb_build_object('opponent', s.opponent, 'match_date', s.match_date) order by s.match_date, s.lo)
    from money_in i join due_slots s on s.pid = i.pid and s.lo < i.upto and s.hi > i.upto - i.amount_paise group by i.id
  union all
  select o.id, jsonb_agg(jsonb_build_object('opponent', s.opponent, 'match_date', s.match_date) order by s.lo)
    from money_out o join back_slots s on s.pid = o.pid and s.lo < o.upto and s.hi > o.upto - o.amount_paise group by o.id;
end;
$$;

-- payment_reverse_until() (one payment, used when reversing) stays as it is; this is the same rule for a whole team at once.
create or replace function public.team_reverse_until(p_team uuid)
returns table (payment_id uuid, reverse_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can see this');
  end if;
  return query
  with sh as (
    select e.match_id as mid, s.player_id as pid, sum(s.amount_paise)::bigint as amt
      from public.matches m join public.expenses e on e.match_id = m.id join public.expense_shares s on s.expense_id = e.id
     where m.team_id = p_team and m.status = 'finalized' group by 1, 2
  ),
  up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
      from public.matches m join public.expenses e on e.match_id = m.id
     where m.team_id = p_team and m.status = 'finalized' group by 1, 2
  ),
  part as (
    select sh.pid, sh.mid, sh.amt, least(sh.amt, coalesce(up.amt, 0)) as own
      from sh left join up on up.mid = sh.mid and up.pid = sh.pid where sh.amt > 0
  ),
  slots as (
    select part.pid, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
           sum(part.amt - part.own) over w - (part.amt - part.own) as lo, sum(part.amt - part.own) over w as hi
      from part join public.matches m on m.id = part.mid where part.amt - part.own > 0
    window w as (partition by part.pid order by m.match_date, m.created_at, m.id)
  ),
  own as (select part.pid, sum(part.own) as amt from part group by 1),
  covered as materialized (
    select b.player_id as pid, greatest(0, coalesce(greatest(0, b.owed_paise - greatest(0, b.balance_paise)), 0) - coalesce(own.amt, 0)) as total
      from public.balances_for(p_team, null) b left join own on own.pid = b.player_id
  ),
  done as (
    select p.id, p.player_id as pid, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as at,
           p.direction = 'in' and p.method in ('upi', 'cash') as counts,
           sum(p.amount_paise) over (partition by p.player_id, p.direction = 'in' and p.method in ('upi', 'cash')
                                     order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum,
           sum(p.amount_paise) over (partition by p.player_id, p.direction = 'in' and p.method in ('upi', 'cash')) as every
      from public.payments p
     where p.team_id = p_team and p.status = 'confirmed' and p.method <> 'write_off'
  ),
  span as (
    select done.id, done.pid, done.at, done.counts, coalesce(c.total, 0) as total,
           greatest(0, coalesce(c.total, 0) - done.every) + done.cum - done.amount_paise as lo,
           greatest(0, coalesce(c.total, 0) - done.every) + done.cum as hi
      from done left join covered c on c.pid = done.pid
  )
  select span.id,
         greatest(coalesce(case when span.counts then (
                    select max(s.fin) from slots s where s.pid = span.pid and s.lo < span.hi and s.hi > span.lo and span.lo < span.total) end,
                  span.at) + interval '21 days', span.at + interval '7 days')
    from span;
end;
$$;

-- The player list: who's asking (and whether he's the admin) is worked out once, not again for every row. Same masks as before.
create or replace function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int, whatsapp_ok boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me      uuid := public.me();
  v_manager boolean := public.is_manager(p_team);
  v_admin   boolean := public.is_admin();
begin
  if not (public.is_member(p_team) or v_admin) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or v_admin or p.id in (t.captain_id, t.treasurer_id) or p.id = v_me
                then p.upi_id end,
           case when v_manager or p.id = v_me then p.phone
                when v_admin then public.mask_phone(p.phone) end,
           p.player_types, p.pay_grade, p.dues_count,
           case when v_manager or v_admin then p.whatsapp_unreachable_at is null end
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;

-- Who paid in a match: worked out once for the team, not twice for every player.
create or replace function public.match_pay_details(p_match uuid)
returns table (player_id uuid, status text, amt bigint, paid bigint, paid_dates date[], methods text[], review_since timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status text; v_collector uuid; v_all boolean;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  v_all := public.is_admin() or public.is_manager(v_team);
  if not (v_all or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = public.me())) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  -- Which payments reached this match: the rule of match_payments_for(), for the whole team at once.
  with sh as (
    select e.match_id as mid, s.player_id as pid, sum(s.amount_paise)::bigint as amt
      from public.matches m join public.expenses e on e.match_id = m.id join public.expense_shares s on s.expense_id = e.id
     where m.team_id = v_team and m.status = 'finalized' group by 1, 2
  ),
  up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
      from public.matches m join public.expenses e on e.match_id = m.id
     where m.team_id = v_team and m.status = 'finalized' group by 1, 2
  ),
  part as (
    select sh.pid, sh.mid, sh.amt, least(sh.amt, coalesce(up.amt, 0)) as own
      from sh left join up on up.mid = sh.mid and up.pid = sh.pid where sh.amt > 0
  ),
  slots as (
    select part.pid, part.mid, sum(part.amt - part.own) over w - (part.amt - part.own) as lo, sum(part.amt - part.own) over w as hi
      from part join public.matches m on m.id = part.mid where part.amt - part.own > 0
    window w as (partition by part.pid order by m.match_date, m.created_at, m.id)
  ),
  covered as materialized (
    select b.player_id as pid, greatest(0, coalesce(greatest(0, b.owed_paise - greatest(0, b.balance_paise)), 0) - coalesce(o.amt, 0)) as total
      from public.balances_for(v_team, null) b left join (select part.pid, sum(part.own) as amt from part group by 1) o on o.pid = b.player_id
  ),
  pays as (
    select p.player_id as pid, coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise, coalesce(p.pay_app, p.method::text) as how,
           sum(p.amount_paise) over (partition by p.player_id order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum,
           sum(p.amount_paise) over (partition by p.player_id) as every
      from public.payments p
     where p.team_id = v_team and p.direction = 'in' and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  found as (
    select pays.pid, array_agg(distinct (pays.ts at time zone 'Asia/Kolkata')::date order by (pays.ts at time zone 'Asia/Kolkata')::date) as dates,
           array_agg(distinct pays.how) as methods
      from pays join covered c on c.pid = pays.pid join slots s on s.pid = pays.pid and s.mid = p_match
     where greatest(0, c.total - pays.every) + pays.cum - pays.amount_paise < s.hi
       and greatest(0, c.total - pays.every) + pays.cum > s.lo
       and greatest(0, c.total - pays.every) + pays.cum - pays.amount_paise < c.total
     group by pays.pid
  )
  select a.player_id,
         case when a.player_id = v_collector then 'collector'
              when a.paid >= a.amt then 'paid'
              when a.paid_review >= a.amt then 'review'
              when a.paid > 0 then 'part'
              else 'unpaid' end,
         a.amt, a.paid,
         case when a.paid > 0 and a.player_id <> v_collector then coalesce(f.dates, '{}') end,
         case when v_all and a.paid > 0 and a.player_id <> v_collector then coalesce(f.methods, '{}') end,
         case when v_all and a.paid_review > a.paid then
           (select min(p.paid_at) from public.payments p
             where p.team_id = v_team and p.player_id = a.player_id and p.status = 'claimed' and p.direction = 'in') end
  from (select x.* from public.match_allocation(v_team) x where x.match_id = p_match) a
  left join found f on f.pid = a.player_id;
end;
$$;

-- Payment screenshots of a match: only players who have one kept are looked up. Who may see them: as before.
create or replace function public.match_proofs(p_match uuid) returns table (player_id uuid, payment_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_me uuid := public.me(); v_all boolean; v_who uuid[];
begin
  select m.team_id into v_team from public.matches m where m.id = p_match and m.status = 'finalized';
  if v_team is null or v_me is null then return; end if;
  v_all := public.is_manager(v_team);
  v_who := array(
    select mp.player_id from public.match_participants mp
     where mp.match_id = p_match and (mp.player_id = v_me or v_all)
       and exists (select 1 from public.payments p
                    where p.team_id = v_team and p.player_id = mp.player_id and p.proof_path is not null and p.proof_deleted_at is null));
  return query
    select w.id, f.payment_id
      from unnest(v_who) w(id) cross join lateral public.match_payment_ids_for(v_team, w.id, p_match) f
     where f.has_proof;
end;
$$;

-- One app screen in one answer: {"what the app asks for": its answer, ...}. A piece the player may not have is null, as its refusal
-- was before; a piece that isn't here, the app asks for by itself. Security INVOKER: tables through their read rules, functions
-- through their own checks. Real UPI IDs are never in it (upi_for_payment stays its own question).
create or replace function public.app_screen(p_screen text, p_id uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v_me      uuid := public.me();
  v_today   date := (now() at time zone 'Asia/Kolkata')::date;
  v_team    uuid;
  v_manager boolean;
  v_captain boolean;
  v_admin   boolean;
  v_open    boolean;
  v_done    boolean;
  v_dues    jsonb;
  v_ids     uuid[];
  v_run     uuid[];
  v_match   jsonb;
  v_out     jsonb;
begin
  if v_me is null or p_screen not in ('home', 'team', 'squad', 'payments', 'match') then return null; end if;

  -- On every screen: who I am and which switches are on.
  v_out := jsonb_build_object(
    'me', v_me,
    'is_admin_account', public.is_admin_account(),
    'can_i_create_teams', public.can_i_create_teams(),
    'one_team_stops_me', public.one_team_stops_me(),
    'team_start_approved', public.team_start_approved(),
    'app_settings', (select coalesce(jsonb_agg(jsonb_build_object('key', s.key, 'on_value', s.on_value)), '[]') from public.app_settings s));

  if p_screen = 'home' then
    v_dues := (select coalesce(jsonb_agg(to_jsonb(d) order by d.team_name), '[]') from public.player_dues() d);
    v_ids := array(select t.id from public.teams t);
    v_run := array(select t.id from public.teams t where v_me in (t.captain_id, t.treasurer_id) and t.closed_at is null);
    return v_out || jsonb_build_object(
      'teams', (select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]') from (
         select t.id, t.name, t.captain_id, t.treasurer_id, t.logo_url, t.closed_at from public.teams t) x),
      'profile', (select to_jsonb(x) from (select p.id, p.full_name, p.avatar_url, p.pay_grade, p.history_consent_at from public.profiles p where p.id = v_me) x),
      'player_dues', v_dues,
      'claimed', (select coalesce(jsonb_agg(jsonb_build_object('team_id', p.team_id)), '[]') from public.payments p where p.team_id = any(v_run) and p.status = 'claimed'),
      'my_questioned_adjustments', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from public.my_questioned_adjustments() q),
      'current_announcement', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.current_announcement('home') a),
      'my_activity', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.my_activity(6, true) a),
      'my_join_requests', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.my_join_requests() a),
      'my_availability', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.my_availability(null) a))
    || (with soon as (
          select m.id, m.team_id, m.match_date, m.opponent, m.venue, m.status, m.finalized_at, m.created_at from public.matches m
           where m.team_id = any(v_ids) and m.match_date >= v_today order by m.match_date, m.created_at desc limit 10),
        past as (
          select m.id, m.team_id, m.match_date, m.opponent, m.venue, m.status, m.finalized_at, m.created_at from public.matches m
           where m.team_id = any(v_ids) and m.match_date <= v_today order by m.match_date desc, m.created_at desc limit 10),
        who as (
          select mp.match_id, mp.player_id from public.match_participants mp
           where mp.match_id = any(array(select id from soon union select id from past))),
        -- Teams whose match-by-match progress Home shows: the last match's, and the first few he owes in.
        shown as (
          (select past.team_id from past where past.status = 'finalized'
             and (past.team_id = any(v_run) or exists (select 1 from who where who.match_id = past.id and who.player_id = v_me)) order by past.match_date desc, past.created_at desc limit 1)
          union
          (select (d.v ->> 'team_id')::uuid from jsonb_array_elements(v_dues) with ordinality d(v, n) join public.teams t on t.id = (d.v ->> 'team_id')::uuid
            where (d.v ->> 'net_paise')::bigint > 0 and coalesce(t.treasurer_id, t.captain_id) <> v_me order by d.n limit 4)),
        -- Teams whose players Home counts: the first few, and any that owes him.
        listed as (
          (select t.id from jsonb_array_elements(v_dues) with ordinality d(v, n) join public.teams t on t.id = (d.v ->> 'team_id')::uuid
            where d.v ->> 'member_status' = 'active' and t.closed_at is null order by d.n limit 4)
          union
          (select t.id from jsonb_array_elements(v_dues) d(v) join public.teams t on t.id = (d.v ->> 'team_id')::uuid
            where (d.v ->> 'net_paise')::bigint < 0 and coalesce(t.treasurer_id, t.captain_id) <> v_me))
        select jsonb_build_object(
            'matches_soon', (select coalesce(jsonb_agg(to_jsonb(soon) - 'created_at' order by soon.match_date, soon.created_at desc), '[]') from soon),
            'matches_past', (select coalesce(jsonb_agg(to_jsonb(past) - 'created_at' order by past.match_date desc, past.created_at desc), '[]') from past),
            'match_players', (select coalesce(jsonb_agg(to_jsonb(who)), '[]') from who))
          || coalesce((select jsonb_object_agg('team_match_progress:' || shown.team_id,
                (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_match_progress(shown.team_id) r)) from shown), '{}')
          || coalesce((select jsonb_object_agg('team_roster:' || listed.id,
                (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_roster(listed.id) r)) from listed), '{}')
          || coalesce((select jsonb_object_agg('team_dues:' || t.id,
                (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_dues(t.id) r)) from unnest(v_run) t(id) where public.is_manager(t.id)), '{}'));
  end if;

  if p_screen = 'match' then
    select to_jsonb(x) into v_match from (
      select m.id, m.team_id, m.match_date, m.opponent, m.venue, m.status, m.finalized_at, m.first_finalized_at, m.archived_at, m.short_id
        from public.matches m where m.id = p_id) x;
    if v_match is null then return null; end if;
    v_team := (v_match ->> 'team_id')::uuid;
    v_done := v_match ->> 'status' = 'finalized';
  else
    v_team := p_id;
  end if;

  -- Not his team, or no such team: the app asks the old way and says so itself.
  if not exists (select 1 from public.teams t where t.id = v_team) then return null; end if;
  select t.closed_at is null into v_open from public.teams t where t.id = v_team;
  v_manager := public.is_manager(v_team);
  v_captain := public.is_captain(v_team);
  v_admin := public.is_admin();
  if not (v_admin or public.is_member(v_team)) then return null; end if;

  v_out := v_out || jsonb_build_object(
    'is_admin', v_admin,
    'team', (select to_jsonb(x) from (select t.id, t.name, t.captain_id, t.treasurer_id, t.logo_url, t.closed_at, t.auto_reminders, t.short_id
               from public.teams t where t.id = v_team) x),
    'team_roster:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_roster(v_team) r));

  if p_screen = 'match' then
    v_done := v_done and (v_admin or v_manager or exists (select 1 from public.match_participants mp where mp.match_id = p_id and mp.player_id = v_me));
    return v_out || jsonb_build_object(
      'match', v_match,
      'participants', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
         select mp.player_id, mp.waived, mp.waive_reason, mp.unwaive_reason, mp.unwaived_at from public.match_participants mp where mp.match_id = p_id) x),
      'expenses', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from (
         select e.id, e.match_id, e.amount_paise, e.category, e.description, e.paid_by, e.split_type, e.created_at, e.adjustment_id
           from public.expenses e where e.match_id = p_id) x),
      'expense_shares', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
         select s.expense_id, s.player_id, s.amount_paise, s.adjustment, s.fixed_paise, s.adjustment_reason
           from public.expense_shares s where s.expense_id in (select e.id from public.expenses e where e.match_id = p_id)) x),
      'match_proofs:' || p_id, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.match_proofs(p_id) r),
      'match_log:' || p_id, case when v_admin or v_manager then (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.match_log(p_id) r) end)
    || case when v_match ->> 'status' <> 'finalized' then '{}'::jsonb else jsonb_build_object(
      'match_adjustment_list:' || p_id, public.match_adjustment_list(p_id),
      'team_match_progress:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_match_progress(v_team) r),
      'match_unpaid:' || p_id, case when v_manager then (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.match_unpaid(p_id) r) end)
      -- Those who didn't play have their own answer to these two; the app asks for it.
      || case when not v_done then '{}'::jsonb else jsonb_build_object(
        'match_pay_details:' || p_id, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.match_pay_details(p_id) r),
        'match_paybacks:' || p_id, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.match_paybacks(p_id) r)) end end;
  end if;

  if v_manager or v_admin then
    v_out := v_out || jsonb_build_object('team_dues:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_dues(v_team) r));
  end if;
  if v_manager then
    v_out := v_out || jsonb_build_object(
      'not_received', (select coalesce(jsonb_agg(jsonb_build_object('player_id', p.player_id)), '[]') from public.payments p where p.team_id = v_team and p.not_received));
    if p_screen in ('team', 'payments') then
      v_out := v_out || jsonb_build_object(
        'team_open_dues:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_open_dues(v_team) r),
        'team_owed_back_by_match:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_owed_back_by_match(v_team) r));
    end if;
  end if;
  if v_captain and v_open and p_screen in ('team', 'squad') then
    v_out := v_out || jsonb_build_object(
      'team_join_requests_list:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_join_requests_list(v_team) r));
  end if;

  if p_screen = 'team' then
    v_ids := array(select m.id from public.matches m where m.team_id = v_team);
    return v_out || jsonb_build_object(
      'player_dues', (select coalesce(jsonb_agg(to_jsonb(d) order by d.team_name), '[]') from public.player_dues() d),
      'matches', (select coalesce(jsonb_agg(to_jsonb(x) - 'created_at' order by x.match_date desc, x.created_at desc), '[]') from (
         select m.id, m.team_id, m.match_date, m.opponent, m.venue, m.status, m.finalized_at, m.first_finalized_at, m.archived_at, m.created_at
           from public.matches m where m.team_id = v_team) x),
      'expense_totals', (select coalesce(jsonb_agg(jsonb_build_object('match_id', x.match_id, 'amount_paise', x.amt)), '[]') from (
         select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.match_id = any(v_ids) group by 1) x),
      'my_shares', (select coalesce(jsonb_agg(jsonb_build_object('amount_paise', s.amount_paise, 'adjustment', s.adjustment, 'expenses', jsonb_build_object('match_id', e.match_id))), '[]')
         from public.expenses e join public.expense_shares s on s.expense_id = e.id and s.player_id = v_me where e.match_id = any(v_ids)),
      'my_matches', (select coalesce(jsonb_agg(jsonb_build_object('match_id', mp.match_id, 'waived', mp.waived)), '[]')
         from public.match_participants mp where mp.player_id = v_me and mp.match_id = any(v_ids)),
      'team_match_progress:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_match_progress(v_team) r),
      'my_availability:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.my_availability(v_team) r));
  end if;

  if p_screen = 'squad' then
    v_out := v_out || jsonb_build_object(
      'team_former_players:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_former_players(v_team) r));
    if v_manager then
      v_out := v_out || jsonb_build_object(
        'team_deletion_requests:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_deletion_requests(v_team) r),
        'team_last_seen:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_last_seen(v_team) r));
    end if;
    if v_captain then
      v_out := v_out || jsonb_build_object('team_lifecycle:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_lifecycle(v_team) r));
    end if;
    if v_captain and v_open then
      v_out := v_out || jsonb_build_object(
        'add_player_allowance:' || v_team, public.add_player_allowance(v_team),
        'team_join_link:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_join_link(v_team) r));
    end if;
    return v_out;
  end if;

  -- A team's Payments: the captain, treasurer or admin.
  if not (v_manager or v_admin) then return v_out; end if;
  v_out := v_out || jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.paid_at desc), '[]') from (
       select p.id, p.team_id, p.player_id, p.amount_paise, p.direction, p.method, p.write_off_kind, p.pay_app, p.utr, p.pay_ref, p.note, p.status, p.paid_at,
              p.rejected_reason, p.rejected_at, p.claimed_by_player, p.not_received, p.reject_kind, p.proof_added_at, p.proof_changes, p.proof_deleted_at
         from public.payments p where p.team_id = v_team order by p.paid_at desc limit 80) x),
    'not_received', (select coalesce(jsonb_agg(jsonb_build_object('player_id', p.player_id)), '[]') from public.payments p where p.team_id = v_team and p.not_received),
    'team_reverse_until:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_reverse_until(v_team) r),
    'team_payment_matches:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_payment_matches(v_team) r),
    'team_taken_back_counts:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_taken_back_counts(v_team) r));
  if v_manager then
    v_out := v_out || jsonb_build_object(
      'team_disputes:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.team_disputes(v_team) r),
      'report_matches:' || v_team, (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.report_matches(v_team) r));
  end if;
  return v_out;
end;
$$;
revoke execute on function public.app_screen(text, uuid) from public, anon;
grant execute on function public.app_screen(text, uuid) to authenticated;

commit;
