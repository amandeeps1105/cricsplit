-- =============================================================================
-- Waiver reasons (owner, 6 Dec 2026; CricSplit-START-HERE "Agreed next" 1).
--
-- * Waive and Reduce fee (per cost and whole match) now need a real reason: 4+ letters,
--   2+ different letters, and not a junk word ("na", "test", "no reason"…). The quick picks
--   on the website and in the app all pass. Same rules as shared/waiver-reasons.ts.
--   Checked by triggers, so every way in (website, app, old app builds) is covered. Only new
--   or changed waivers are checked: old ones without a reason keep working and show "Waived".
-- * Undo waiver: a reason is optional (if given, same rules). Kept on the player's line
--   as "Waiver removed: …" (unwaive_reason, unwaived_at) until he is waived again.
-- * The match PDF gets the same lines as the match screen (waiver_notes).
-- =============================================================================

-- Why a reason isn't accepted, or null when it's fine. Mirror of waiverReasonProblem().
create function public.waiver_reason_problem(p text) returns text
language plpgsql immutable set search_path = public as $$
declare
  v_letters text := regexp_replace(lower(coalesce(p, '')), '[^a-z]', '', 'g');
  v_words   text := btrim(regexp_replace(lower(coalesce(p, '')), '[^a-z]+', ' ', 'g'));
  v_junk    text[] := array[
    'na', 'n a', 'nil', 'none', 'null', 'nothing', 'no', 'yes', 'ok', 'okay', 'test', 'testing', 'abc', 'abcd', 'asdf',
    'qwerty', 'xyz', 'idk', 'dunno', 'hmm', 'hmmm', 'no reason', 'reason', 'waive', 'waived', 'waiver', 'reduce',
    'reduced', 'fee', 'free', 'blah', 'aaaa', 'same', 'etc'];
begin
  if btrim(coalesce(p, '')) = '' then return 'Pick or type a reason'; end if;
  if length(v_letters) < 4
     or (select count(distinct c) from regexp_split_to_table(v_letters, '') as c) < 2 then
    return 'Write a real reason (at least 4 letters)';
  end if;
  if v_words = any (v_junk) or replace(v_words, ' ', '') = any (v_junk) then
    return 'Write a real reason, e.g. "Player of the match"';
  end if;
  return null;
end;
$$;

alter table public.match_participants
  add column unwaive_reason text check (length(unwaive_reason) <= 100),
  add column unwaived_at timestamptz;

-- Whole-match waiver: a reason for new or changed waivers; remember when (and why) one was removed.
-- Runs after a_clean_text (triggers run in name order), so it checks the cleaned text.
create function public.check_waive_reason() returns trigger language plpgsql set search_path = public as $$
declare v_problem text;
begin
  new.unwaive_reason := public.clean_free_text(new.unwaive_reason, 100);
  if new.waived and (tg_op = 'INSERT' or not old.waived or new.waive_reason is distinct from old.waive_reason) then
    v_problem := public.waiver_reason_problem(new.waive_reason);
    if v_problem is not null then raise exception '%', v_problem; end if;
  end if;
  if new.unwaive_reason is not null then
    v_problem := public.waiver_reason_problem(new.unwaive_reason);
    if v_problem is not null then raise exception '%', v_problem; end if;
  end if;
  if new.waived then
    new.unwaive_reason := null;
    new.unwaived_at := null;
  elsif tg_op = 'UPDATE' and old.waived then
    new.unwaived_at := now();
  end if;
  return new;
end $$;
create trigger b_waive_reason before insert or update of waived, waive_reason, unwaive_reason on public.match_participants
  for each row execute function public.check_waive_reason();

-- Per cost: Waive and Reduce fee need a reason when set or changed.
create function public.check_share_reason() returns trigger language plpgsql set search_path = public as $$
declare v_problem text;
begin
  if new.adjustment in ('waived', 'fixed')
     and (tg_op = 'INSERT' or new.adjustment is distinct from old.adjustment
          or new.adjustment_reason is distinct from old.adjustment_reason) then
    v_problem := public.waiver_reason_problem(new.adjustment_reason);
    if v_problem is not null then raise exception '%', v_problem; end if;
  end if;
  return new;
end $$;
create trigger b_share_reason before insert or update of adjustment, adjustment_reason on public.expense_shares
  for each row execute function public.check_share_reason();

-- Waive (or undo) a player's fee for the whole match. p_reason: why he's waived (required),
-- or, when undoing, why the waiver was removed (optional).
create or replace function public.set_participant_waiver(p_match uuid, p_player uuid, p_waived boolean, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_team   uuid := public.assert_manager_of_match(p_match);
  v_reason text := nullif(btrim(p_reason), '');
begin
  update public.match_participants
     set waived = p_waived,
         waive_reason = case when p_waived then v_reason end,
         unwaive_reason = case when p_waived then null else v_reason end
   where match_id = p_match and player_id = p_player;
  if not found then raise exception 'That player is not marked as playing in this match'; end if;
  perform public.resplit_match(p_match);
  update public.matches set updated_at = now() where id = p_match;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (v_team, public.me(), case when p_waived then 'waive' else 'unwaive' end, 'matches', p_match,
          jsonb_build_object('player_id', p_player, 'reason', v_reason));
end;
$$;

-- "Reduced from ₹510" style amounts, like the website (en-IN grouping, paise only when there are any).
create function public.rupees_text(p_paise bigint) returns text
language sql immutable set search_path = public as $$
  select '₹' || rtrim(rtrim(to_char(abs(p_paise) / 100.0, 'FM99,99,99,99,990.00'), '0'), '.')
$$;

-- The waiver lines of one player in one match, as the match screen shows them (shared/match-view.ts
-- whoOwes): "Waived: Birthday", "Waiver removed: Waived by mistake", "Waived (Ground): Injured",
-- "Reduced from ₹510 (Balls): Student / not earning". Old waivers without a reason: "Waived".
create function public.waiver_notes(p_match uuid, p_player uuid) returns text[]
language sql stable set search_path = public as $$
  with mp as (
    select waived, waive_reason, unwaive_reason, unwaived_at
    from public.match_participants where match_id = p_match and player_id = p_player
  ),
  costs as (
    select e.created_at, e.id, e.category, s.adjustment, s.adjustment_reason, s.amount_paise,
           (select x.amount_paise from public.expense_shares x
             where x.expense_id = e.id and x.adjustment = 'none' and x.amount_paise > 0
             group by x.amount_paise order by count(*) desc, x.amount_paise desc limit 1) as usual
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
           case when adjustment = 'waived' then 'Waived'
                when usual > amount_paise then 'Reduced from ' || public.rupees_text(usual)
                else 'Reduced fee' end
           || ' (' || initcap(category::text) || ')' || coalesce(': ' || adjustment_reason, '')
    from costs
  )
  select coalesce(array_agg(t order by o, at, id), '{}') from lines where t is not null
$$;
revoke execute on function public.waiver_notes(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.rupees_text(bigint) from public, anon, authenticated;

-- The match PDF: same as before, plus each player's waiver lines ('notes').
create or replace function public.admin_match_statement(p_match uuid) returns jsonb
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
    select pp.player_id, coalesce(pr.full_name, 'Former player') as name, pp.waived, pp.waive_reason,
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
           'notes', to_jsonb(public.waiver_notes(p_match, r.player_id)),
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
