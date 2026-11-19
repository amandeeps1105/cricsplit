-- =============================================================================
-- Automatic WhatsApp messages only for players who have logged in (agreed 19 Nov 2026)
--
-- A captain can add a player by name and number before that player has ever
-- used CricSplit. Such a player hasn't agreed to our Terms or privacy notice,
-- and WhatsApp's rules ask for people to opt in before a business messages
-- them. So from now on:
--  * automatic dues reminders go only to players who have logged in at least once;
--  * so do "amount changed" messages about extra costs and refunds.
-- The one team invite still goes to everyone a captain adds (it tells them
-- about the team), and a captain can still remind anyone from his own WhatsApp
-- with the Remind button. Nothing about money, dues or Form changes.
-- =============================================================================

create or replace function public.due_reminders()
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language sql stable security definer set search_path = public as $$
  with owed as (
    select t.id as team_id, t.name as team_name, b.player_id,
           (b.balance_paise - b.pending_claims_paise)::bigint as amt
    from public.teams t
    cross join lateral public.balances_for(t.id, null) b
    where t.auto_reminders and t.closed_at is null
      and b.player_id <> coalesce(t.treasurer_id, t.captain_id)
      and b.balance_paise - b.pending_claims_paise > 0
  ),
  oldest as (
    select distinct on (o.team_id, o.player_id) o.*, a.match_id,
           greatest(m.finalized_at,
                    coalesce((select max(ad.counted_at) from public.match_adjustments ad
                              where ad.match_id = m.id and ad.kind = 'extra' and ad.status = 'counted'
                                and ad.shares @> jsonb_build_array(jsonb_build_object('player_id', o.player_id))),
                             m.finalized_at)) as base_at
    from owed o
    join lateral public.match_allocation(o.team_id) a on a.player_id = o.player_id and a.paid < a.amt
    join public.matches m on m.id = a.match_id
    order by o.team_id, o.player_id, m.match_date, m.created_at, a.match_id
  ),
  staged as (
    select x.*, (case when now() - x.base_at >= interval '26 days' then 5
                      when now() - x.base_at >= interval '19 days' then 4
                      when now() - x.base_at >= interval '12 days' then 3
                      when now() - x.base_at >= interval '5 days' then 2
                      when now() - x.base_at >= interval '2 days' then 1
                      else 0 end) as stage
    from oldest x
  )
  select s.player_id, s.team_id, s.match_id, s.stage, s.amt, p.phone,
         split_part(btrim(p.full_name), ' ', 1), s.team_name
  from staged s
  join public.profiles p on p.id = s.player_id
  where s.stage > 0 and p.phone is not null and p.deleted_at is null
    and p.auth_user_id is not null   -- only players who have logged in (and so accepted the Terms)
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.match_id = s.match_id and l.stage = s.stage and l.status = 'sent'
                      and l.created_at >= s.base_at)
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.created_at > now() - interval '20 hours')
  order by s.team_id, s.player_id;
$$;

create or replace function public.adjustment_message_data(p_adj uuid)
returns table (player_id uuid, team_id uuid, match_id uuid, phone text, first_name text, match_text text,
               change_text text, delta_paise bigint, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare a public.match_adjustments; v_sign int;
begin
  select * into a from public.match_adjustments where id = p_adj;
  if not found then raise exception 'Adjustment not found'; end if;
  if not (public.is_captain(a.team_id) or public.is_admin()) then perform public.deny('Only the captain can do this'); end if;
  -- What it does to each share now: added (+/-), or taken back (cancelled / corrected).
  v_sign := (case a.kind when 'extra' then 1 else -1 end) * (case when a.status in ('cancelled', 'corrected') then -1 else 1 end);
  return query
  select pr.id, a.team_id, a.match_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1),
         t.name || ': ' || to_char(m.match_date, 'FMDD Mon') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), ''),
         left(case
           when a.status = 'cancelled' then 'Cancelled: ' || a.reason || coalesce(' (' || a.closed_note || ')', '')
           when a.status = 'corrected' then 'Taken back: ' || a.reason || coalesce(' (' || a.closed_note || ')', '')
           when a.status in ('pending', 'questioned') then a.reason || ', counts from '
                || to_char(a.counts_from at time zone 'Asia/Kolkata', 'FMDD Mon') || ' unless questioned'
           else a.reason end, 300),
         (v_sign * (x ->> 'amount_paise')::bigint)::bigint,
         greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(a.team_id, pr.id) b), 0)
                     + case when a.status in ('pending', 'questioned') then (x ->> 'amount_paise')::bigint else 0 end)::bigint
  from jsonb_array_elements(a.shares) x
  join public.profiles pr on pr.id = (x ->> 'player_id')::uuid
  join public.matches m on m.id = a.match_id
  join public.teams t on t.id = a.team_id
  where pr.id <> coalesce(public.me(), '00000000-0000-0000-0000-000000000000'::uuid)
    and pr.phone is not null and pr.deleted_at is null
    and pr.auth_user_id is not null   -- only players who have logged in (and so accepted the Terms)
    and (x ->> 'amount_paise')::bigint > 0;
end;
$$;
