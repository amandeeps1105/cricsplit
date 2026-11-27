-- =============================================================================
-- Security round, group 3b: reports and money disputes (owner, 26-27 Nov 2026;
-- decisions in docs/NEXT-BUILDS.md section S, group 3).
--
--  1. "Report a problem" on a payment, a match or a teammate: a reason from a short
--     list + an optional note (200, the usual text rules). Money reasons on a payment
--     or a match are a dispute; the rest are reports.
--  2. 5 a day per player, one open report per item each; held players can't report.
--  3. Everything goes straight to the admin (Admin, Reports): Open → Looking into it →
--     Resolved (note) / Dismissed (note). The person who raised it gets a bell item
--     when it's closed. The team's captain and treasurer see their team's disputes
--     (and get a bell item when one is raised) but don't decide them.
--  4. A dispute never changes amounts; fixes go through the usual adjustments.
--  5. Reports about a player that the admin upheld show as a flag on him (nothing
--     happens by itself). Closed reports are deleted after 12 months.
-- =============================================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  kind text not null check (kind in ('report', 'dispute')),
  target_kind text not null check (target_kind in ('payment', 'match', 'player')),
  payment_id uuid references public.payments(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  player_id uuid references public.profiles(id) on delete cascade,
  reason text not null,
  note text check (length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'looking', 'resolved', 'dismissed', 'withdrawn')),
  resolution text check (length(resolution) <= 200),
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_one_target check (
    (target_kind = 'payment') = (payment_id is not null)
    and (target_kind = 'match') = (match_id is not null)
    and (target_kind = 'player') = (player_id is not null)),
  constraint reports_reason check (
    (target_kind = 'payment' and reason in ('paid_not_counted', 'wrong_amount', 'not_mine', 'other'))
    or (target_kind = 'match' and reason in ('did_not_play', 'wrong_share', 'wrong_details', 'other'))
    or (target_kind = 'player' and reason in ('fake_player', 'impersonation', 'abusive', 'other')))
);
create index reports_status_idx on public.reports (status, created_at desc);
create index reports_team_idx on public.reports (team_id) where kind = 'dispute';
create unique index reports_one_open on public.reports
  (reporter_id, target_kind, coalesce(payment_id, match_id, player_id))
  where status in ('open', 'looking');
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values ('report', 5, interval '1 day')
on conflict (action) do nothing;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed'));

-- Money reasons are disputes; the rest are reports.
create function public.report_kind(p_target_kind text, p_reason text) returns text
language sql immutable set search_path = public as $$
  select case when (p_target_kind = 'payment' and p_reason in ('paid_not_counted', 'wrong_amount', 'not_mine'))
                or (p_target_kind = 'match' and p_reason in ('did_not_play', 'wrong_share'))
              then 'dispute' else 'report' end
$$;
revoke execute on function public.report_kind(text, text) from public, anon, authenticated;

-- What a player may report, and where it belongs. Refuses anything he can't see.
create function public.report_target(p_target_kind text, p_target uuid)
returns table (team_id uuid, team_name text, label text, payment_id uuid, match_id uuid, player_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  if p_target_kind = 'payment' then
    return query
      select p.team_id, t.name,
             'Payment of ₹' || to_char(p.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
               || to_char(p.paid_at at time zone 'Asia/Kolkata', 'DD Mon') || ' (' || t.name || ')',
             p.id, null::uuid, null::uuid
      from public.payments p join public.teams t on t.id = p.team_id
      where p.id = p_target and (p.player_id = v_me or public.is_manager(p.team_id));
  elsif p_target_kind = 'match' then
    return query
      select m.team_id, t.name,
             t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
             null::uuid, m.id, null::uuid
      from public.matches m join public.teams t on t.id = m.team_id
      where m.id = p_target and public.is_member(m.team_id);
  elsif p_target_kind = 'player' then
    return query
      select t.id, t.name, x.full_name, null::uuid, null::uuid, x.id
      from public.profiles x
      join public.team_members them on them.player_id = x.id and them.status = 'active'
      join public.team_members us on us.team_id = them.team_id and us.player_id = v_me and us.status = 'active'
      join public.teams t on t.id = them.team_id
      where x.id = p_target and x.id <> v_me and x.deleted_at is null
      order by t.created_at
      limit 1;
  end if;
  if not found then raise exception 'You can''t report this' using errcode = '42501'; end if;
end;
$$;
revoke execute on function public.report_target(text, uuid) from public, anon;
grant execute on function public.report_target(text, uuid) to authenticated;

create function public.raise_report(p_target_kind text, p_target uuid, p_reason text, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); t record; v_note text := public.clean_free_text(p_note, 200);
  v_kind text; v_id uuid;
begin
  select * into t from public.report_target(p_target_kind, p_target);
  if p_reason is null or p_reason = '' then raise exception 'Pick what the problem is'; end if;
  if p_reason = 'other' and v_note is null then raise exception 'Say what the problem is in the note'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = v_me and r.status in ('open', 'looking')
             and r.target_kind = p_target_kind and coalesce(r.payment_id, r.match_id, r.player_id) = p_target) then
    raise exception 'You''ve already reported this. We''ll let you know when it''s looked at';
  end if;
  perform public.rate_limit('report');
  v_kind := public.report_kind(p_target_kind, p_reason);
  insert into public.reports (reporter_id, team_id, kind, target_kind, payment_id, match_id, player_id, reason, note)
  values (v_me, t.team_id, v_kind, p_target_kind, t.payment_id, t.match_id, t.player_id, p_reason, v_note)
  returning id into v_id;
  -- The captain and treasurer see their team's disputes (they don't decide them).
  if v_kind = 'dispute' then
    perform public.notify(x.id, 'dispute_raised', 'A player disputed ' || case p_target_kind when 'payment' then 'a payment' else 'a match' end,
      t.label || '. CricSplit will look into it; you''ll see the outcome here.', '/teams/' || t.team_id || '/payments', t.team_id)
    from (select captain_id as id from public.teams where id = t.team_id
          union select treasurer_id from public.teams where id = t.team_id and treasurer_id is not null) x
    where x.id <> v_me;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.raise_report(text, uuid, text, text) from public, anon;
grant execute on function public.raise_report(text, uuid, text, text) to authenticated;

-- Taking it back while it's still open.
create function public.withdraw_report(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.reports set status = 'withdrawn', closed_at = now(), closed_by = public.me()
   where id = p_id and reporter_id = public.me() and status in ('open', 'looking');
  if not found then raise exception 'This report can''t be taken back now'; end if;
end;
$$;
revoke execute on function public.withdraw_report(uuid) from public, anon;
grant execute on function public.withdraw_report(uuid) to authenticated;

-- A player's own reports (Profile, Your reports).
create function public.my_reports()
returns table (id uuid, kind text, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, label text)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at,
         case r.target_kind
           when 'payment' then (select '₹' || to_char(p.amount_paise / 100.0, 'FM999,99,99,990.00') || ', ' || t.name
                                from public.payments p join public.teams t on t.id = p.team_id where p.id = r.payment_id)
           when 'match' then (select t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
                              from public.matches m join public.teams t on t.id = m.team_id where m.id = r.match_id)
           else (select full_name from public.profiles where id = r.player_id) end
  from public.reports r
  where r.reporter_id = public.me() and r.status <> 'withdrawn'
  order by r.created_at desc
  limit 50
$$;
revoke execute on function public.my_reports() from public, anon;
grant execute on function public.my_reports() to authenticated;

-- The team's disputes, for its captain and treasurer (who raised it, about what, the outcome).
create function public.team_disputes(p_team uuid)
returns table (id uuid, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, reporter_name text, label text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    select r.id, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at, x.full_name,
           case r.target_kind
             when 'payment' then (select '₹' || to_char(p.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
                                    || to_char(p.paid_at at time zone 'Asia/Kolkata', 'DD Mon')
                                  from public.payments p where p.id = r.payment_id)
             else (select 'vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
                   from public.matches m where m.id = r.match_id) end
    from public.reports r join public.profiles x on x.id = r.reporter_id
    where r.team_id = p_team and r.kind = 'dispute' and r.status <> 'withdrawn'
      and (r.status in ('open', 'looking') or r.closed_at > now() - interval '90 days')
    order by (r.status in ('open', 'looking')) desc, r.created_at desc;
end;
$$;
revoke execute on function public.team_disputes(uuid) from public, anon;
grant execute on function public.team_disputes(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Admin, Reports.
-- -----------------------------------------------------------------------------
create function public.admin_reports(p_filter text default 'open')
returns table (id uuid, kind text, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, team_id uuid, team_name text, match_id uuid,
               reporter_id uuid, reporter_name text, about_id uuid, about_name text, label text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select r.id, r.kind, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at,
           r.team_id, t.name, coalesce(r.match_id, null), r.reporter_id, rp.full_name,
           coalesce(r.player_id, pay.player_id), ab.full_name,
           case r.target_kind
             when 'payment' then '₹' || to_char(pay.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
                                 || to_char(pay.paid_at at time zone 'Asia/Kolkata', 'DD Mon')
                                 || case when pay.utr is not null then ', UTR ••••' || right(pay.utr, 4) else '' end
             when 'match' then 'vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
             else ab.full_name end
    from public.reports r
    join public.teams t on t.id = r.team_id
    join public.profiles rp on rp.id = r.reporter_id
    left join public.payments pay on pay.id = r.payment_id
    left join public.matches m on m.id = r.match_id
    left join public.profiles ab on ab.id = coalesce(r.player_id, pay.player_id)
    where case p_filter when 'open' then r.status in ('open', 'looking')
                        when 'closed' then r.status in ('resolved', 'dismissed')
                        else r.status <> 'withdrawn' end
    order by (r.status in ('open', 'looking')) desc, r.created_at desc
    limit 200;
end;
$$;

-- Looking into it, Resolved (note) or Dismissed (note). The person who raised it hears when it's closed.
create function public.admin_set_report(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reports; v_note text := public.clean_free_text(p_note, 200);
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into r from public.reports where id = p_id for update;
  if not found then raise exception 'Report not found'; end if;
  if r.status not in ('open', 'looking') then raise exception 'This report is already closed'; end if;
  if p_status = 'looking' then
    update public.reports set status = 'looking' where id = p_id;
  elsif p_status in ('resolved', 'dismissed') then
    if v_note is null or length(v_note) < 5 then raise exception 'Add a short note (at least 5 characters); the player sees it'; end if;
    update public.reports set status = p_status, resolution = v_note, closed_by = public.me(), closed_at = now() where id = p_id;
    perform public.notify(r.reporter_id, 'report_closed',
      case when r.kind = 'dispute' then 'Your dispute was ' else 'Your report was ' end
        || case p_status when 'resolved' then 'resolved' else 'closed' end,
      v_note, '/profile/reports', r.team_id);
  else
    raise exception 'Pick looking, resolved or dismissed';
  end if;
  perform public.admin_log(r.team_id, 'admin_report_' || p_status, 'reports', p_id, jsonb_build_object('note', v_note));
end;
$$;
revoke execute on function public.admin_reports(text), public.admin_set_report(uuid, text, text) from public, anon;
grant execute on function public.admin_reports(text), public.admin_set_report(uuid, text, text) to authenticated;

-- Closed reports go after 12 months (the daily run).
create function public.cron_forget_reports(p_key text) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  delete from public.reports where status not in ('open', 'looking') and coalesce(closed_at, created_at) < now() - interval '12 months';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cron_forget_reports(text) from public;
grant execute on function public.cron_forget_reports(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Flags: reports about a player that the admin upheld (90 days). Nothing happens by itself.
-- -----------------------------------------------------------------------------
create or replace function public.standing_flags(p_player uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when public.adding_paused_until(p.id) > now() then 'Adding players paused' end,
    case when (select count(*) from public.profiles x
               where x.created_by = p.id and x.whatsapp_unreachable_at > now() - interval '7 days') >= 3
         then 'Added 3+ numbers not on WhatsApp (7 days)' end,
    case when p.phone is not null and (select count(*) from public.code_sends c
               where c.phone_hash = encode(extensions.digest('cricsplit-code:' || p.phone, 'sha256'), 'hex')) >= 10
         then 'Asked for 10+ login codes today' end,
    (select 'Reports about him upheld (90 days): ' || count(*) from public.reports r
      where r.player_id = p.id and r.status = 'resolved' and r.closed_at > now() - interval '90 days'
      having count(*) >= 1)
  ], null)
  from public.profiles p where p.id = p_player
$$;

-- Admin, Needs attention: open reports and disputes.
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
    select 'captain', 'Team needs a captain',
           t.name || ': ' || c.full_name || case when c.banned_at is not null then ' is banned' else ' is on hold' end,
           t.id, t.id, coalesce(c.banned_at, c.suspended_until - interval '14 days')
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and c.deleted_at is null and (c.banned_at is not null or c.suspended_until > now())
    union all
    select 'report', case r.kind when 'dispute' then 'Money dispute to look at' else 'Report to look at' end,
           t.name || ': from ' || rp.full_name, r.team_id, r.id, r.created_at
    from public.reports r join public.teams t on t.id = r.team_id join public.profiles rp on rp.id = r.reporter_id
    where r.status in ('open', 'looking')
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
