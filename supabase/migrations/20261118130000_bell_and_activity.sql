-- =============================================================================
-- Home: the bell and the Activity list (agreed 18 Nov 2026, Pavilion redesign)
--
-- Both read-only: nothing here changes money, payments, Form or announcements.
--
-- recent_announcements(): what the bell lists. The admin's announcements meant
-- for players (Home or both), from the last 90 days, newest first, at most 10,
-- with whether each is still showing. Read/unread is kept on each phone.
--
-- my_activity(): the signed-in player's latest money events, newest first:
--   due          a match's dues went live (finalized) and it has a share for you
--   in_review    a payment you submitted, waiting for approval
--   paid         a payment of yours that was approved
--   not_received a payment of yours marked Not received
--   paid_back    money the team paid back to you
--   to_approve   (if you collect a team's money) a player's payment waiting for you
-- Only your own events, plus payments waiting for you in teams you collect for,
-- which you can already see on that team's Payments screen.
-- =============================================================================

create function public.recent_announcements()
returns table (id uuid, title text, body text, created_at timestamptz, showing boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.title, a.body, a.created_at,
         a.ended_at is null and (a.ends_at is null or a.ends_at > now())
    from public.announcements a
   where public.me() is not null
     and a.place in ('both', 'home')
     and a.created_at > now() - interval '90 days'
   order by a.created_at desc
   limit 10
$$;
revoke execute on function public.recent_announcements() from public, anon;
grant execute on function public.recent_announcements() to authenticated;

create function public.my_activity(p_limit int default 12)
returns table (kind text, at timestamptz, team_id uuid, team_name text, match_id uuid, title text,
               amount_paise bigint, method text, pay_app text, who text)
language sql stable security definer set search_path = public as $$
  with me as (select public.me() as id),
  dues as (
    select 'due'::text as kind, m.finalized_at as at, m.team_id, t.name as team_name, m.id as match_id,
           coalesce('vs ' || nullif(btrim(m.opponent), ''), 'Match') as title,
           sum(s.amount_paise)::bigint as amount_paise, null::text as method, null::text as pay_app, null::text as who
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
           p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app, null::text
      from me
      join public.payments p on p.player_id = me.id and p.method <> 'write_off'
      join public.teams t on t.id = p.team_id
  ),
  waiting as (
    select 'to_approve', p.paid_at, p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app,
           pr.full_name
      from me
      join public.teams t on coalesce(t.treasurer_id, t.captain_id) = me.id and t.closed_at is null
      join public.payments p on p.team_id = t.id and p.status = 'claimed' and p.direction = 'in' and p.player_id <> me.id
      join public.profiles pr on pr.id = p.player_id
  )
  select * from (
    select * from dues
    union all select * from mine
    union all select * from waiting
  ) x
  where x.at is not null
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30)
$$;
revoke execute on function public.my_activity(int) from public, anon;
grant execute on function public.my_activity(int) to authenticated;
