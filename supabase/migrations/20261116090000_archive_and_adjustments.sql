-- =============================================================================
-- Archiving and adjustments (agreed 14-15 Nov 2026)
--
-- Archiving
--  * A finalized match is archived 14 days after it was first finalized
--    (hourly job), or earlier by the captain once everyone has paid for it.
--  * An archived match can't be reopened or edited.
--
-- Adjustments (on archived matches; before that the captain reopens and edits)
--  * Only the captain adds them, always with a reason players see.
--  * Extra cost (forgotten balls) or refund (ground refund), shared equally in
--    whole rupees by everyone who played (waived players don't share) or by the
--    players he picks; the extra rupee goes to the captain.
--  * Extra cost: whoever paid gets it back. Refund: whoever received the money
--    (the treasurer, or the captain) is shown holding it; a player who already
--    paid gets a credit that comes off his next dues by itself.
--  * A big extra cost (more than the match's original total) needs the captain
--    to confirm the amount, then waits 48 hours. Players who share it can
--    question it: it pauses until the question is withdrawn, or the captain
--    cancels it, or the admin settles it.
--  * Never deleted: "This was a mistake" adds a linked opposite correction;
--    a pending one is cancelled.
--  * Adjustments never affect Form. Reminders for an extra cost start from when
--    it counts.
--  * Players are told on WhatsApp (template cricsplit_amount_changed).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Archiving
-- ---------------------------------------------------------------------------
alter table public.matches add column archived_at timestamptz;
grant select (archived_at) on public.matches to authenticated;

create function public.archive_due_matches() returns int
language sql security definer set search_path = public as $$
  with done as (
    update public.matches set archived_at = now()
     where status = 'finalized' and archived_at is null
       and coalesce(first_finalized_at, finalized_at) <= now() - interval '14 days'
    returning 1)
  select count(*)::int from done
$$;
revoke execute on function public.archive_due_matches() from public, anon, authenticated;

-- Archived, or due to be (in case the hourly job hasn't run yet).
create function public.match_archived(p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select archived_at is not null
                          or (status = 'finalized' and coalesce(first_finalized_at, finalized_at) <= now() - interval '14 days')
                   from public.matches where id = p_match), false)
$$;
revoke execute on function public.match_archived(uuid) from public, anon;
grant execute on function public.match_archived(uuid) to authenticated;

-- The captain archives early, once every player has paid for this match.
create function public.archive_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.matches; v_collector uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not public.is_captain(m.team_id) then perform public.deny('Only the captain can archive a match'); end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first'; end if;
  if m.archived_at is not null then return; end if;
  select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = m.team_id;
  if exists (select 1 from public.match_allocation(m.team_id) a
             where a.match_id = p_match and a.player_id <> v_collector and a.paid < a.amt) then
    raise exception 'Everyone has to pay for this match first. It archives by itself 14 days after finalizing';
  end if;
  update public.matches set archived_at = now() where id = p_match;
end;
$$;
revoke execute on function public.archive_match(uuid) from public, anon;
grant execute on function public.archive_match(uuid) to authenticated;

create or replace function public.reopen_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can reopen a match'); end if;
  if exists (select 1 from public.teams where id = v_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen the team first';
  end if;
  if public.match_archived(p_match) then
    raise exception 'This match is archived and can''t be reopened. Add an adjustment instead';
  end if;
  update public.matches set status = 'draft', finalized_at = null, updated_at = now()
   where id = p_match and status = 'finalized';
  if not found then raise exception 'This match isn''t finalized'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Adjustments
-- ---------------------------------------------------------------------------
create table public.match_adjustments (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references public.matches (id) on delete cascade,
  team_id      uuid not null references public.teams (id) on delete cascade,
  kind         text not null check (kind in ('extra', 'refund')),
  amount_paise bigint not null check (amount_paise > 0),
  category     public.expense_category not null,
  reason       text not null check (length(btrim(reason)) between 3 and 200),
  -- Extra cost: who paid for it. Refund: who received the money.
  paid_by      uuid not null references public.profiles (id),
  -- Each player's part, worked out when added: [{"player_id": …, "amount_paise": …}], all positive.
  shares       jsonb not null,
  status       text not null check (status in ('pending', 'questioned', 'counted', 'cancelled', 'corrected')),
  counts_from  timestamptz not null default now(),
  counted_at   timestamptz,
  corrects     uuid references public.match_adjustments (id),
  closed_at    timestamptz,
  closed_by    uuid references public.profiles (id) on delete set null,
  closed_note  text check (length(closed_note) <= 300),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index on public.match_adjustments (match_id);
create index on public.match_adjustments (status, counts_from) where status in ('pending', 'questioned');

create table public.adjustment_questions (
  id            uuid primary key default gen_random_uuid(),
  adjustment_id uuid not null references public.match_adjustments (id) on delete cascade,
  team_id       uuid not null references public.teams (id) on delete cascade,
  player_id     uuid not null references public.profiles (id),
  reason        text not null check (length(btrim(reason)) between 3 and 300),
  answer        text check (length(answer) <= 300),
  answered_at   timestamptz,
  withdrawn_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.adjustment_questions (adjustment_id);

-- Read only through match_adjustment_list() (below): as with costs, a player sees
-- only his own part, and only his own questions; the captain, treasurer and admin see all.
alter table public.match_adjustments enable row level security;
alter table public.adjustment_questions enable row level security;
revoke all on public.match_adjustments, public.adjustment_questions from anon, authenticated;

create trigger audit_match_adjustments after insert or update or delete on public.match_adjustments
  for each row execute function public.audit();
create trigger audit_adjustment_questions after insert or update or delete on public.adjustment_questions
  for each row execute function public.audit();

-- A counted adjustment is a cost line on the match (negative for a refund), so
-- every balance, payment and reminder picks it up with no special case.
alter table public.expenses add column adjustment_id uuid references public.match_adjustments (id) on delete cascade;
grant select (adjustment_id) on public.expenses to authenticated;
alter table public.expenses drop constraint expenses_amount_paise_check;
alter table public.expenses add constraint expenses_amount_paise_check
  check (amount_paise > 0 or (adjustment_id is not null and amount_paise <> 0));
alter table public.expense_shares drop constraint expense_shares_amount_paise_check;

-- Negative shares only on a refund's own line.
create function public.guard_share_sign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.amount_paise < 0 and not exists (select 1 from public.expenses e
                                          where e.id = new.expense_id and e.adjustment_id is not null) then
    raise exception 'A share can''t be negative';
  end if;
  return new;
end;
$$;
create trigger guard_share_sign before insert or update of amount_paise on public.expense_shares
  for each row execute function public.guard_share_sign();

-- Form leaves adjustments out (decided 15 Nov).
create or replace view public.score_dues as
  select s.player_id, m.team_id, m.id as match_id, m.finalized_at, sum(s.amount_paise)::bigint as amount_paise
  from public.expense_shares s
  join public.expenses e on e.id = s.expense_id and e.cover_for is null and e.adjustment_id is null
  join public.matches m on m.id = e.match_id and m.status = 'finalized'
  group by s.player_id, m.team_id, m.id, m.finalized_at
  having sum(s.amount_paise) > 0;
create or replace view public.score_credits as
  select e.paid_by as player_id, e.team_id, m.finalized_at as at, e.amount_paise
  from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
  where e.cover_for is null and e.adjustment_id is null
  union all
  select player_id, team_id, paid_at,
         case direction when 'in' then amount_paise else -amount_paise end
  from public.payments where status = 'confirmed' and method <> 'write_off';

-- The match's original cost (what "big" is measured against).
create function public.match_original_total(p_match uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_paise), 0)::bigint from public.expenses
  where match_id = p_match and adjustment_id is null and cover_for is null
$$;
revoke execute on function public.match_original_total(uuid) from public, anon;
grant execute on function public.match_original_total(uuid) to authenticated;

-- Puts a counted adjustment on the match's books.
create function public.count_adjustment(p_adj uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments; v_sign int; v_exp uuid;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found or a.counted_at is not null or a.status not in ('pending', 'questioned') then return; end if;
  v_sign := case a.kind when 'extra' then 1 else -1 end;
  insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by, adjustment_id)
  values (a.match_id, a.team_id, v_sign * a.amount_paise, a.category, left(a.reason, 200), a.paid_by, 'selected', a.created_by, a.id)
  returning id into v_exp;
  insert into public.expense_shares (expense_id, player_id, amount_paise)
  select v_exp, (x ->> 'player_id')::uuid, v_sign * (x ->> 'amount_paise')::bigint
  from jsonb_array_elements(a.shares) x where (x ->> 'amount_paise')::bigint > 0;
  update public.match_adjustments set status = 'counted', counted_at = now() where id = p_adj;
end;
$$;
revoke execute on function public.count_adjustment(uuid) from public, anon, authenticated;

-- Big extra costs whose 48 hours are up and nobody is questioning: they count now.
create function public.promote_adjustments() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select a.id from public.match_adjustments a
           where a.status = 'pending' and a.counts_from <= now()
           order by a.counts_from for update skip locked loop
    perform public.count_adjustment(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.promote_adjustments() from public, anon, authenticated;

-- The captain adds an extra cost or a refund to an archived match.
create function public.add_adjustment(
  p_match uuid, p_kind text, p_amount_paise bigint, p_category public.expense_category, p_reason text,
  p_paid_by uuid, p_players uuid[] default null, p_confirm_big boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  t        public.teams;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_players uuid[];
  v_shares jsonb;
  v_big    boolean;
  v_id     uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  select * into t from public.teams where id = m.team_id;
  if not public.is_captain(m.team_id) then perform public.deny('Only the captain can add adjustments'); end if;
  if t.closed_at is not null then raise exception 'This team is closed. Reopen the team first'; end if;
  if not public.match_archived(p_match) then
    raise exception 'Adjustments are for archived matches. Reopen this match to fix it instead';
  end if;
  if m.archived_at is null then update public.matches set archived_at = now() where id = p_match; end if;
  if p_kind not in ('extra', 'refund') then raise exception 'Choose extra cost or refund'; end if;
  if coalesce(p_amount_paise, 0) <= 0 then raise exception 'Enter an amount'; end if;
  if p_amount_paise % 100 <> 0 then raise exception 'Use whole rupees'; end if;
  if length(v_reason) < 3 then raise exception 'Write a reason players will see'; end if;
  if length(v_reason) > 200 then raise exception 'Keep the reason under 200 characters'; end if;
  if not exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_paid_by) then
    raise exception 'Pick who paid or received the money from the team';
  end if;

  -- Who shares it: the players picked (from who played), or everyone who played and wasn't waived.
  if p_players is null or cardinality(p_players) = 0 then
    select array_agg(mp.player_id) into v_players from public.match_participants mp where mp.match_id = p_match and not mp.waived;
  else
    select array_agg(distinct mp.player_id) into v_players from public.match_participants mp
    where mp.match_id = p_match and mp.player_id = any (p_players);
    if coalesce(cardinality(v_players), 0) <> (select count(distinct x) from unnest(p_players) x) then
      raise exception 'Only players who played this match can share it';
    end if;
  end if;
  if coalesce(cardinality(v_players), 0) = 0 then raise exception 'Pick at least one player'; end if;

  select jsonb_agg(jsonb_build_object('player_id', c.player_id, 'amount_paise', c.amount_paise) order by c.player_id)
    into v_shares
  from public.compute_split(p_amount_paise,
         (select jsonb_agg(jsonb_build_object('player_id', x, 'mode', 'normal')) from unnest(v_players) x),
         array[t.captain_id, p_paid_by]) c;

  v_big := p_kind = 'extra' and p_amount_paise > public.match_original_total(p_match);
  if v_big and not coalesce(p_confirm_big, false) then
    raise exception 'Check the amount: it''s more than the whole match cost';
  end if;

  insert into public.match_adjustments (match_id, team_id, kind, amount_paise, category, reason, paid_by, shares,
                                        status, counts_from, created_by)
  values (p_match, m.team_id, p_kind, p_amount_paise, p_category, v_reason, p_paid_by, v_shares,
          'pending', case when v_big then now() + interval '48 hours' else now() end, public.me())
  returning id into v_id;
  if not v_big then perform public.count_adjustment(v_id); end if;
  return v_id;
end;
$$;
revoke execute on function public.add_adjustment(uuid, text, bigint, public.expense_category, text, uuid, uuid[], boolean) from public, anon;
grant execute on function public.add_adjustment(uuid, text, bigint, public.expense_category, text, uuid, uuid[], boolean) to authenticated;

-- Before it counts: the captain cancels it (players are told).
create function public.cancel_adjustment(p_adj uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if not public.is_captain(a.team_id) then perform public.deny('Only the captain can do this'); end if;
  if a.status not in ('pending', 'questioned') then raise exception 'It already counts. Use "This was a mistake" instead'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Say why, for the players'; end if;
  update public.match_adjustments set status = 'cancelled', closed_at = now(), closed_by = public.me(), closed_note = left(btrim(p_note), 300)
   where id = p_adj;
end;
$$;
revoke execute on function public.cancel_adjustment(uuid, text) from public, anon;
grant execute on function public.cancel_adjustment(uuid, text) to authenticated;

-- After it counts: "This was a mistake" adds the exact opposite, linked to it.
create function public.correct_adjustment(p_adj uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments; v_id uuid;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if not public.is_captain(a.team_id) then perform public.deny('Only the captain can do this'); end if;
  if a.status <> 'counted' or a.corrects is not null then raise exception 'Only an adjustment that counts can be corrected'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Say what was wrong, for the players'; end if;
  insert into public.match_adjustments (match_id, team_id, kind, amount_paise, category, reason, paid_by, shares,
                                        status, counts_from, corrects, created_by)
  values (a.match_id, a.team_id, case a.kind when 'extra' then 'refund' else 'extra' end, a.amount_paise, a.category,
          left('Correction: ' || btrim(p_note), 200), a.paid_by, a.shares, 'pending', now(), a.id, public.me())
  returning id into v_id;
  perform public.count_adjustment(v_id);
  update public.match_adjustments set status = 'corrected', closed_at = now(), closed_by = public.me(),
         closed_note = left(btrim(p_note), 300) where id = p_adj;
  return v_id;
end;
$$;
revoke execute on function public.correct_adjustment(uuid, text) from public, anon;
grant execute on function public.correct_adjustment(uuid, text) to authenticated;

-- A player who shares a pending big extra cost questions it: it pauses.
create function public.question_adjustment(p_adj uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments; v_me uuid := public.require_me(); v_id uuid;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if not (a.shares @> jsonb_build_array(jsonb_build_object('player_id', v_me))) then
    perform public.deny('Only players who share it can question it');
  end if;
  if a.status not in ('pending', 'questioned') or (a.status = 'pending' and a.counts_from <= now()) then
    raise exception 'It already counts. Talk to your captain';
  end if;
  if exists (select 1 from public.adjustment_questions where adjustment_id = p_adj and player_id = v_me and withdrawn_at is null) then
    raise exception 'You''ve already questioned it';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say what looks wrong'; end if;
  insert into public.adjustment_questions (adjustment_id, team_id, player_id, reason)
  values (p_adj, a.team_id, v_me, left(btrim(p_reason), 300)) returning id into v_id;
  update public.match_adjustments set status = 'questioned' where id = p_adj and status = 'pending';
  return v_id;
end;
$$;
revoke execute on function public.question_adjustment(uuid, text) from public, anon;
grant execute on function public.question_adjustment(uuid, text) to authenticated;

-- The captain explains (the question stays open until the player withdraws it).
create function public.answer_question(p_question uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare q public.adjustment_questions;
begin
  select * into q from public.adjustment_questions where id = p_question;
  if not found then raise exception 'Question not found'; end if;
  if not public.is_captain(q.team_id) then perform public.deny('Only the captain can answer'); end if;
  if length(btrim(coalesce(p_answer, ''))) < 3 then raise exception 'Write your answer'; end if;
  update public.adjustment_questions set answer = left(btrim(p_answer), 300), answered_at = now() where id = p_question;
end;
$$;
revoke execute on function public.answer_question(uuid, text) from public, anon;
grant execute on function public.answer_question(uuid, text) to authenticated;

-- The player withdraws his question; with none left open, the 48 hours carry on
-- (and if they're over, it counts now).
create function public.withdraw_question(p_question uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.adjustment_questions;
begin
  select * into q from public.adjustment_questions where id = p_question for update;
  if not found or q.player_id <> public.require_me() then perform public.deny('Only the player who asked can withdraw it'); end if;
  if q.withdrawn_at is not null then return; end if;
  update public.adjustment_questions set withdrawn_at = now() where id = p_question;
  if not exists (select 1 from public.adjustment_questions where adjustment_id = q.adjustment_id and withdrawn_at is null) then
    update public.match_adjustments set status = 'pending' where id = q.adjustment_id and status = 'questioned';
    perform public.promote_adjustments();
  end if;
end;
$$;
revoke execute on function public.withdraw_question(uuid) from public, anon;
grant execute on function public.withdraw_question(uuid) to authenticated;

-- Still disagreed after the 48 hours: the admin settles it, with a note.
create function public.admin_settle_adjustment(p_adj uuid, p_count boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found or a.status <> 'questioned' then raise exception 'Only a questioned extra cost can be settled'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Write a note for the team'; end if;
  update public.adjustment_questions set withdrawn_at = coalesce(withdrawn_at, now()) where adjustment_id = p_adj;
  if p_count then
    perform public.count_adjustment(p_adj);
    update public.match_adjustments set closed_note = left('Admin: ' || btrim(p_note), 300), closed_by = public.me() where id = p_adj;
  else
    update public.match_adjustments set status = 'cancelled', closed_at = now(), closed_by = public.me(),
           closed_note = left('Admin: ' || btrim(p_note), 300) where id = p_adj;
  end if;
  perform public.admin_log(a.team_id, 'admin_settle_adjustment', 'match_adjustments', p_adj,
    jsonb_build_object('counted', p_count, 'amount_paise', a.amount_paise));
end;
$$;
revoke execute on function public.admin_settle_adjustment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_settle_adjustment(uuid, boolean, text) to authenticated;

-- A match's adjustments for its page.
create function public.match_adjustment_list(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_me uuid := public.me(); v_all boolean;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not (public.is_member(v_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  v_all := public.is_manager(v_team) or public.is_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'amount_paise', a.amount_paise, 'category', a.category, 'reason', a.reason,
      'paid_by_name', coalesce(pb.full_name, 'Former player'), 'status', a.status, 'counts_from', a.counts_from,
      'counted_at', a.counted_at, 'corrects', a.corrects, 'closed_note', a.closed_note, 'created_at', a.created_at,
      'players', jsonb_array_length(a.shares),
      'my_part', (select (x ->> 'amount_paise')::bigint from jsonb_array_elements(a.shares) x where (x ->> 'player_id')::uuid = v_me),
      'shares', case when v_all then (select jsonb_agg(jsonb_build_object('name', coalesce(sp.full_name, 'Former player'),
                                                                         'amount_paise', (x ->> 'amount_paise')::bigint) order by sp.full_name)
                                       from jsonb_array_elements(a.shares) x left join public.profiles sp on sp.id = (x ->> 'player_id')::uuid) end,
      'questions', coalesce((select jsonb_agg(jsonb_build_object(
                     'id', q.id, 'mine', q.player_id = v_me, 'asker', coalesce(qp.full_name, 'Former player'),
                     'reason', q.reason, 'answer', q.answer, 'withdrawn', q.withdrawn_at is not null, 'created_at', q.created_at)
                     order by q.created_at)
                   from public.adjustment_questions q left join public.profiles qp on qp.id = q.player_id
                   where q.adjustment_id = a.id and (v_all or q.player_id = v_me)), '[]'::jsonb))
      order by a.created_at)
    from public.match_adjustments a left join public.profiles pb on pb.id = a.paid_by
    where a.match_id = p_match), '[]'::jsonb);
end;
$$;
revoke execute on function public.match_adjustment_list(uuid) from public, anon;
grant execute on function public.match_adjustment_list(uuid) to authenticated;

-- For the captain's Home: extra costs his players have questioned.
create function public.my_questioned_adjustments()
returns table (match_id uuid, team_name text, reason text)
language sql stable security definer set search_path = public as $$
  select a.match_id, t.name, a.reason
  from public.match_adjustments a join public.teams t on t.id = a.team_id
  where a.status = 'questioned' and t.captain_id = public.me()
  order by a.created_at
$$;
revoke execute on function public.my_questioned_adjustments() from public, anon;
grant execute on function public.my_questioned_adjustments() to authenticated;

-- ---------------------------------------------------------------------------
-- WhatsApp: "your captain updated a match"
-- ---------------------------------------------------------------------------
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed'));

-- Who to tell and what, after the captain adds, cancels or corrects an adjustment
-- (or the admin settles one). Everyone who shares it except whoever made the change.
create function public.adjustment_message_data(p_adj uuid)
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
    and pr.phone is not null and pr.deleted_at is null and (x ->> 'amount_paise')::bigint > 0;
end;
$$;
revoke execute on function public.adjustment_message_data(uuid) from public, anon;
grant execute on function public.adjustment_message_data(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reminders: an extra cost's reminders start from when it counted
-- ---------------------------------------------------------------------------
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
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.match_id = s.match_id and l.stage = s.stage and l.status = 'sent'
                      and l.created_at >= s.base_at)
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.created_at > now() - interval '20 hours')
  order by s.team_id, s.player_id;
$$;

-- ---------------------------------------------------------------------------
-- Admin: questioned extra costs still open after their 48 hours
-- ---------------------------------------------------------------------------
create or replace function public.admin_attention()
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
    union all
    select 'question', 'Extra cost questioned, still open', t.name || ': ' || a.reason || ', ₹' || (a.amount_paise / 100)::text,
           a.team_id, a.match_id, a.created_at
    from public.match_adjustments a join public.teams t on t.id = a.team_id
    where a.status = 'questioned' and a.counts_from <= now()
    order by 6;
end;
$$;

-- ---------------------------------------------------------------------------
-- Jobs: archive matches hourly; count big extra costs whose 48 hours are up
-- ---------------------------------------------------------------------------
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname in ('cricsplit-archive', 'cricsplit-adjustments');
  perform cron.schedule('cricsplit-archive', '7 * * * *', 'select public.archive_due_matches()');
  perform cron.schedule('cricsplit-adjustments', '*/10 * * * *', 'select public.promote_adjustments()');
exception when others then
  raise notice 'Archive and adjustment jobs not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- Matches already past 14 days are archived now.
select public.archive_due_matches();
