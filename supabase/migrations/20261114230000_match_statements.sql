-- =============================================================================
-- Match PDF (statement), agreed 14 Nov 2026
--
--  * The admin downloads a one-page statement for a completed match: costs,
--    each player's share, what they've paid, the dates of those payments and
--    what's left. Names only: no numbers, UPI IDs or UTRs.
--  * Each download gets its own reference number (CS-2026-00001) and a QR code.
--    Scanning it opens cricsplit.com/check/<code>, which anyone can open
--    without logging in. It shows only a summary: genuine or not, team, match,
--    total cost, number of players, when it was made, and whether the match's
--    costs or shares have changed since.
--  * The check code is long and random, so statements can't be found by
--    guessing; the reference number alone opens nothing.
--  * Admin only for now (a per-team switch comes later).
-- =============================================================================

create sequence public.match_statement_seq;

create table public.match_statements (
  id              bigint generated always as identity primary key,
  ref             text not null unique,
  token           text not null unique,
  match_id        uuid references public.matches (id) on delete set null,
  team_id         uuid references public.teams (id) on delete set null,
  issued_at       timestamptz not null default now(),
  issued_by       uuid references public.profiles (id) on delete set null,
  fingerprint     text not null,     -- costs and shares when issued
  team_name       text not null,
  match_label     text not null,     -- "9 Nov 2026 vs Infosys"
  total_paise     bigint not null,
  players         int not null,
  collected_paise bigint not null
);
alter table public.match_statements enable row level security;  -- no policies: read through the functions below
revoke all on public.match_statements from anon, authenticated;

-- A fingerprint of what the statement vouches for: the match, its costs and
-- who shares them. Payments aren't in it (they change as people pay; the
-- statement says "as on" its date).
create function public.match_fingerprint(p_match uuid) returns text
language sql stable security definer set search_path = public as $$
  select encode(extensions.digest(
    coalesce((select m.match_date::text || '|' || coalesce(m.opponent, '') || '|' || m.status::text
              from public.matches m where m.id = p_match), 'gone')
    || '#' || coalesce((select string_agg(e.id::text || ':' || e.amount_paise || ':' || e.category || ':' || e.paid_by::text, ',' order by e.id)
                        from public.expenses e where e.match_id = p_match), '')
    || '#' || coalesce((select string_agg(s.expense_id::text || ':' || s.player_id::text || ':' || s.amount_paise, ',' order by s.expense_id, s.player_id)
                        from public.expense_shares s join public.expenses e on e.id = s.expense_id where e.match_id = p_match), '')
    || '#' || coalesce((select string_agg(mp.player_id::text || ':' || mp.waived, ',' order by mp.player_id)
                        from public.match_participants mp where mp.match_id = p_match), ''),
    'sha256'), 'hex')
$$;
revoke execute on function public.match_fingerprint(uuid) from public, anon, authenticated;

-- For one player in one team: which approved payments went to which match,
-- by the same oldest-match-first rule as everywhere else. Credits that aren't
-- payments (costs he paid himself, forgiven amounts) count first.
create function public.match_payment_dates(p_team uuid, p_player uuid, p_match uuid) returns date[]
language sql stable security definer set search_path = public as $$
  with dues as (
    select m.id as mid, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3
    having sum(s.amount_paise) > 0
  ),
  this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from dues d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
    from public.balances_for(p_team, p_player) b
  ),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select coalesce(array_agg(distinct (pays.ts at time zone 'Asia/Kolkata')::date order by (pays.ts at time zone 'Asia/Kolkata')::date), '{}')
  from pays, slot, other
  -- this payment's slice of money overlaps this match's slice of dues
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;
revoke execute on function public.match_payment_dates(uuid, uuid, uuid) from public, anon, authenticated;

-- The admin makes a statement: records it and returns everything the PDF shows.
create function public.admin_match_statement(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  v_team   public.teams;
  v_ref    text;
  v_token  text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  v_label  text;
  v_costs  jsonb;
  v_rows   jsonb;
  v_total  bigint;
  v_paid   bigint;
  v_count  int;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first. A draft can still change'; end if;
  select * into v_team from public.teams where id = m.team_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'category', e.category, 'description', e.description, 'amount_paise', e.amount_paise,
           'paid_by', coalesce(pb.full_name, 'Former player')) order by e.created_at, e.id), '[]'::jsonb),
         coalesce(sum(e.amount_paise), 0)
    into v_costs, v_total
  from public.expenses e left join public.profiles pb on pb.id = e.paid_by and pb.deleted_at is null
  where e.match_id = p_match;

  with sh as (
    select s.player_id, sum(s.amount_paise)::bigint as share
    from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = p_match group by 1
  ),
  people as (
    select mp.player_id, mp.waived, mp.waive_reason from public.match_participants mp where mp.match_id = p_match
    union
    select sh.player_id, false, null from sh where not exists (select 1 from public.match_participants mp
                                                               where mp.match_id = p_match and mp.player_id = sh.player_id)
  ),
  alloc as (select a.player_id, a.paid from public.match_allocation(m.team_id) a where a.match_id = p_match),
  lines as (
    select coalesce(pr.full_name, 'Former player') as name, pp.waived, pp.waive_reason,
           coalesce(sh.share, 0) as share, coalesce(al.paid, 0) as paid,
           pp.player_id = coalesce(v_team.treasurer_id, v_team.captain_id) as collector,
           case when coalesce(al.paid, 0) > 0 then public.match_payment_dates(m.team_id, pp.player_id, p_match) else '{}'::date[] end as dates
    from people pp
    left join sh on sh.player_id = pp.player_id
    left join alloc al on al.player_id = pp.player_id
    left join public.profiles pr on pr.id = pp.player_id and pr.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', r.name, 'waived', r.waived, 'waive_reason', r.waive_reason, 'share_paise', r.share,
           'paid_paise', case when r.collector then r.share else r.paid end,
           'left_paise', case when r.collector then 0 else r.share - r.paid end,
           'collector', r.collector, 'paid_on', to_jsonb(r.dates)) order by r.waived, lower(r.name)), '[]'::jsonb),
         coalesce(sum(case when r.collector then r.share else r.paid end), 0), count(*)
    into v_rows, v_paid, v_count
  from lines r;

  v_ref := 'CS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.match_statement_seq')::text, 5, '0');
  v_label := to_char(m.match_date, 'FMDD Mon YYYY') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), '');
  insert into public.match_statements (ref, token, match_id, team_id, issued_by, fingerprint, team_name, match_label,
                                       total_paise, players, collected_paise)
  values (v_ref, v_token, p_match, m.team_id, public.me(), public.match_fingerprint(p_match), v_team.name, v_label,
          v_total, v_count, v_paid);
  perform public.admin_log(m.team_id, 'admin_match_statement', 'matches', p_match, jsonb_build_object('ref', v_ref));

  return jsonb_build_object(
    'ref', v_ref, 'token', v_token, 'issued_at', now(),
    'team_name', v_team.name, 'match_date', m.match_date, 'opponent', m.opponent, 'venue', m.venue,
    'finalized_at', m.finalized_at, 'match_label', v_label,
    'costs', v_costs, 'players', v_rows,
    'total_paise', v_total, 'collected_paise', v_paid, 'left_paise', v_total - v_paid);
end;
$$;
revoke execute on function public.admin_match_statement(uuid) from public, anon;
grant execute on function public.admin_match_statement(uuid) to authenticated;

-- The check page (anyone, no login): a summary only, never names or amounts per player.
create function public.check_statement(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object(
      'found', true, 'ref', s.ref, 'issued_at', s.issued_at, 'team_name', s.team_name, 'match_label', s.match_label,
      'total_paise', s.total_paise, 'players', s.players, 'collected_paise', s.collected_paise,
      'state', case when s.match_id is null or not exists (select 1 from public.matches where id = s.match_id) then 'gone'
                    when public.match_fingerprint(s.match_id) <> s.fingerprint then 'changed'
                    else 'same' end)
    from public.match_statements s
    where length(coalesce(p_token, '')) between 20 and 40 and s.token = p_token), jsonb_build_object('found', false))
$$;
revoke execute on function public.check_statement(text) from public;
grant execute on function public.check_statement(text) to anon, authenticated;
