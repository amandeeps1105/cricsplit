-- =============================================================================
-- W3 (owner, 6–8 Dec 2026; docs/NEXT-BUILDS.md W3).
--
-- * waivers_for / my_waivers: a player's waived and reduced fees in finalized matches, with what he'd
--   normally have paid and the reason. For the Payments page. They change nothing he owes.
-- * my_activity(p_limit, p_waivers): Home → Activity can list those too ("Waived", "Reduced"), with the
--   reason in a new column `note`. Only when asked (p_waivers => true): app builds up to 0.5.2 don't know
--   these rows, so they keep getting the old list.
-- * player_card: the Profile card of a teammate (photo, name, player type, Form, matches, on time %, pay
--   time, on-time streak). Teammates (current or former members of that team) and admins only. Never phone,
--   UPI ID or email.
-- * The bell's "A cost was waived for you" / "Your fee was reduced" now carry the reason too.
-- =============================================================================

-- A player's even share of one cost: the cost split equally among everyone on it (no waivers).
create function public.even_share(p_expense uuid) returns bigint
language sql stable set search_path = public as $$
  select round(e.amount_paise::numeric / nullif(count(x.*), 0))::bigint
    from public.expenses e left join public.expense_shares x on x.expense_id = e.id
   where e.id = p_expense group by e.amount_paise
$$;
revoke execute on function public.even_share(uuid) from public, anon, authenticated;

-- One row per finalized match where the player was waived (pays nothing) or got a reduced fee.
-- saved_paise: his even share of the waived/reduced costs (everyone split equally) minus what he pays for them.
create function public.waivers_for(p_player uuid)
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  with lines as (
    select m.id as match_id, m.team_id, t.name as team_name, m.match_date, m.opponent, m.finalized_at,
           mp.waived as match_waived, mp.waive_reason, e.created_at, s.adjustment, s.adjustment_reason,
           s.amount_paise, public.even_share(e.id) as usual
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
         coalesce(sum(greatest(usual - amount_paise, 0))
                    filter (where match_waived or adjustment in ('waived', 'fixed')), 0)::bigint,
         coalesce(max(waive_reason) filter (where match_waived),
                  string_agg(distinct adjustment_reason, '; ') filter (where adjustment in ('waived', 'fixed')))
    from lines
   group by match_id, team_id, team_name, match_date, opponent, finalized_at
  having bool_or(match_waived) or bool_or(adjustment in ('waived', 'fixed'))
$$;
revoke execute on function public.waivers_for(uuid) from public, anon, authenticated;

create function public.my_waivers()
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  select * from public.waivers_for(public.me()) order by at desc
$$;
revoke execute on function public.my_waivers() from public, anon;
grant execute on function public.my_waivers() to authenticated;

-- Home → Activity, plus waived/reduced fees when asked. Same rows as before otherwise.
drop function public.my_activity(int);
create function public.my_activity(p_limit int default 12, p_waivers boolean default false)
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
  where x.at is not null
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30)
$$;
revoke execute on function public.my_activity(int, boolean) from public, anon;
grant execute on function public.my_activity(int, boolean) to authenticated;

-- A teammate's Profile card. Only for members (current or former) of p_team, about a current or former
-- member of p_team (or an admin). Same fields as the Profile page's card; nothing private.
create function public.player_card(p_team uuid, p_player uuid)
returns table (player_id uuid, full_name text, avatar_url text, player_types text[], pay_grade text,
               dues_count int, on_time_pct int, avg_days_to_pay numeric, streak int)
language plpgsql volatile security definer set search_path = public as $$
declare v_in record;
begin
  if not (public.is_admin()
          or exists (select 1 from public.team_members tm where tm.team_id = p_team and tm.player_id = public.me())) then
    perform public.deny('You are not in this team');
  end if;
  if not exists (select 1 from public.team_members tm where tm.team_id = p_team and tm.player_id = p_player) then
    perform public.deny('That player is not in this team');
  end if;
  select * into v_in from public.pay_grade_inputs(p_player);
  return query
    select p.id, p.full_name, p.avatar_url, p.player_types, p.pay_grade, p.dues_count, p.on_time_pct,
           p.avg_days_to_pay, public.on_time_streak_calc(v_in.dues, v_in.credits, v_in.marks, now())
      from public.profiles p where p.id = p_player;
end;
$$;
revoke execute on function public.player_card(uuid, uuid) from public, anon;
grant execute on function public.player_card(uuid, uuid) to authenticated;

-- The bell: per-cost waivers and reduced fees now carry their reason(s) too.
create or replace function public.notify_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; r record;
begin
  if not (old.status = 'draft' and new.status = 'finalized') then return null; end if;
  v_label := public.notif_match_label(new.id);
  for r in
    select mp.player_id, mp.waived, public.notif_text(mp.waive_reason) as waive_reason,
           coalesce(sum(s.amount_paise), 0)::bigint as share,
           bool_or(s.adjustment = 'fixed') as reduced,
           bool_or(s.adjustment = 'waived') as cost_waived,
           public.notif_text(string_agg(distinct s.adjustment_reason, '; ')
                               filter (where s.adjustment in ('waived', 'fixed'))) as cost_reason
      from public.match_participants mp
      left join public.expenses e on e.match_id = mp.match_id
      left join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.match_id = new.id
     group by mp.player_id, mp.waived, mp.waive_reason
  loop
    if r.share > 0 then
      perform public.notify(r.player_id, 'match_finalized', 'Match costs are in',
        v_label || ': your share is ' || public.notif_rupees(r.share) || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
    if r.waived or r.reduced or r.cost_waived then
      perform public.notify(r.player_id, 'fee_waived',
        case when r.waived then 'Your fee was waived' when r.reduced then 'Your fee was reduced' else 'A cost was waived for you' end,
        v_label || coalesce('. Reason: ' || case when r.waived then r.waive_reason else r.cost_reason end, '') || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
  end loop;
  return null;
end;
$$;
