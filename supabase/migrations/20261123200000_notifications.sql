-- =============================================================================
-- Notifications: the bell (section H, agreed 23 Nov 2026)
--
--  * WhatsApp only for high-priority events; everything goes to the bell in the
--    app. Every event that has a WhatsApp message also gets a bell item.
--  * Bell items are written here, by triggers on the tables that change, in the
--    same transaction as the event: if the event happened, its item exists,
--    whatever WhatsApp does.
--  * A player reads only his own items. Nobody writes them directly.
--  * No item for something you did yourself (account-change notices excepted:
--    they're security notices). Only registered players get items.
--  * Plain text from cleaned names and amounts: no phone numbers, UPI IDs,
--    other players' totals or links. Free text (reasons, opponents) is left out
--    if it looks like a link.
--  * Kept 90 days (nightly job); deleted with the account.
--
-- Also: the new WhatsApp template cricsplit_payment_not_received (H3) for
-- "Not received" and "the money never arrived", never for "my mistake".
-- =============================================================================

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in (
               'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened',
               'match_finalized', 'fee_waived', 'dues_reminder',
               'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
               'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off',
               'amount_changed', 'adjustment_questioned', 'question_answered', 'account_changed')),
  team_id    uuid references public.teams (id) on delete cascade,
  match_id   uuid references public.matches (id) on delete cascade,
  payment_id uuid references public.payments (id) on delete cascade,
  title      text not null check (length(title) between 1 and 120),
  body       text not null default '' check (length(body) <= 300),
  link       text check (link ~ '^/[A-Za-z0-9/_-]*$'),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index on public.notifications (player_id, created_at desc);
create index notifications_unread on public.notifications (player_id) where read_at is null;
create index on public.notifications (created_at);
create index on public.notifications (payment_id) where payment_id is not null;

alter table public.notifications enable row level security;
create policy notifications_own on public.notifications for select to authenticated
  using (player_id = public.me());
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

-- How a rejection was meant: 'not_received' (In Review → Not received),
-- 'never_arrived' (approved, then the money never came) or 'mistake'.
alter table public.payments add column reject_kind text
  check (reject_kind in ('not_received', 'never_arrived', 'mistake'));

-- ---------------------------------------------------------------------------
-- Text helpers
-- ---------------------------------------------------------------------------

-- "₹1,20,000" or "₹409.50".
create function public.notif_rupees(p bigint) returns text
language plpgsql immutable set search_path = public as $$
declare r text := (abs(coalesce(p, 0)) / 100)::text; ps int := (abs(coalesce(p, 0)) % 100)::int; head text;
begin
  if length(r) > 3 then
    head := left(r, length(r) - 3);
    head := regexp_replace(head, '(\d)(?=(\d\d)+$)', '\1,', 'g');
    r := head || ',' || right(r, 3);
  end if;
  return '₹' || r || case when ps > 0 then '.' || lpad(ps::text, 2, '0') else '' end;
end;
$$;

-- Free text as it may appear in a bell item: one clean line, cut short, and
-- nothing at all if it looks like a link, email or UPI ID.
create function public.notif_text(p text, p_max int default 120) returns text
language sql immutable set search_path = public as $$
  select case when public.has_link(v) or v = '' then null
              when length(v) > p_max then rtrim(left(v, p_max - 1)) || '…' else v end
    from (select coalesce(public.clean_line(p), '') as v) x
$$;

create function public.notif_first_name(p_player uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'Someone')
    from public.profiles where id = p_player and deleted_at is null
$$;

-- "Sky Hawks vs Lions, 21 Nov".
create function public.notif_match_label(p_match uuid) returns text
language sql stable security definer set search_path = public as $$
  select t.name || coalesce(' vs ' || public.notif_text(m.opponent, 60), ' match') || ', ' || to_char(m.match_date, 'FMDD Mon')
    from public.matches m join public.teams t on t.id = m.team_id
   where m.id = p_match
$$;

-- ---------------------------------------------------------------------------
-- Writing an item (database only)
-- ---------------------------------------------------------------------------
create function public.notify(
  p_player uuid, p_kind text, p_title text, p_body text, p_link text,
  p_team uuid default null, p_match uuid default null, p_payment uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_player is null then return; end if;
  -- Not for something you did yourself (security notices always).
  if p_kind <> 'account_changed' and p_player = public.me() then return; end if;
  -- Only registered players, not deleted ones.
  if not exists (select 1 from public.profiles where id = p_player and auth_user_id is not null and deleted_at is null) then
    return;
  end if;
  insert into public.notifications (player_id, kind, team_id, match_id, payment_id, title, body, link)
  values (p_player, p_kind, p_team, p_match, p_payment,
          left(coalesce(public.clean_line(p_title), ''), 120), left(coalesce(public.clean_line(p_body), ''), 300), p_link);
end;
$$;
revoke execute on function public.notify(uuid, text, text, text, text, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.notif_first_name(uuid) from public, anon, authenticated;
revoke execute on function public.notif_match_label(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reading and marking read (the signed-in player)
-- ---------------------------------------------------------------------------

-- The bell's badge: unread items, and the newest announcement (for its dot).
create function public.my_bell_status()
returns table (unread int, newest_announcement timestamptz)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.notifications where player_id = public.me() and read_at is null),
         (select max(a.created_at) from public.announcements a
           where a.place in ('both', 'home') and a.created_at > now() - interval '90 days')
   where public.me() is not null
$$;
revoke execute on function public.my_bell_status() from public, anon;
grant execute on function public.my_bell_status() to authenticated;

-- Mark the given items read, or all of them (p_all).
create function public.mark_notifications_read(p_ids uuid[] default null, p_all boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); n int;
begin
  update public.notifications set read_at = now()
   where player_id = v_me and read_at is null
     and (coalesce(p_all, false) or id = any(coalesce(p_ids, '{}')));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.mark_notifications_read(uuid[], boolean) from public, anon;
grant execute on function public.mark_notifications_read(uuid[], boolean) to authenticated;

-- Tapping an item: mark it read and say where to go (null if it isn't yours).
create function public.open_notification(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_link text; v_found boolean;
begin
  update public.notifications set read_at = coalesce(read_at, now())
   where id = p_id and player_id = v_me
  returning link, true into v_link, v_found;
  if not coalesce(v_found, false) then return null; end if;
  return coalesce(v_link, '/notifications');
end;
$$;
revoke execute on function public.open_notification(uuid) from public, anon;
grant execute on function public.open_notification(uuid) to authenticated;

-- Older than 90 days: gone (nightly).
create function public.delete_old_notifications() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.notifications where created_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.delete_old_notifications() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Events: payments
-- ---------------------------------------------------------------------------
create function public.notify_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_team text := (select name from public.teams where id = new.team_id);
  v_amt text := public.notif_rupees(new.amount_paise);
  v_reason text := public.notif_text(new.rejected_reason);
  v_pay text := '/teams/' || new.team_id || '/pay';
  v_collector uuid;
begin
  if tg_op = 'INSERT' then
    if new.method = 'write_off' then
      perform public.notify(new.player_id, 'write_off',
        case when new.write_off_kind = 'forgive' then 'Dues forgiven' else 'Dues written off' end,
        case when new.write_off_kind = 'forgive'
             then v_team || ' let you off ' || v_amt || '. It doesn''t count against your Form.'
             else v_team || ' wrote off ' || v_amt || ' as not paid. It counts against your Form until it''s settled.' end
          || coalesce(' Reason: ' || public.notif_text(new.note), ''),
        '/teams/' || new.team_id, new.team_id, null, new.id);
    elsif new.status = 'claimed' and new.direction = 'in' then
      perform public.notify(new.player_id, 'payment_in_review', 'Your payment is In Review',
        v_amt || ' to ' || v_team || ' is waiting for approval.', v_pay, new.team_id, null, new.id);
      select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = new.team_id;
      if v_collector is distinct from new.player_id then
        perform public.notify(v_collector, 'payment_to_approve', 'Payment to approve',
          public.notif_first_name(new.player_id) || ' paid ' || v_amt || ' to ' || v_team || '. Check it arrived, then approve it.',
          '/teams/' || new.team_id || '/payments', new.team_id, null, new.id);
      end if;
    elsif new.status = 'confirmed' then
      perform public.notify(new.player_id, 'payment_recorded',
        case when new.direction = 'out' then 'Money paid back to you' else 'Payment recorded' end,
        case when new.direction = 'out'
             then v_team || ' paid you back ' || v_amt || ' (' || case when new.method = 'cash' then 'cash' else 'UPI' end || ').'
             else 'Your ' || case when new.method = 'cash' then 'cash ' else 'UPI ' end || 'payment of ' || v_amt
                  || ' to ' || v_team || ' was recorded.' end,
        '/payments', new.team_id, null, new.id);
    end if;
    return null;
  end if;

  -- Status changes. Write-offs that are settled or reversed are told elsewhere.
  if new.status is not distinct from old.status or new.method = 'write_off' then return null; end if;
  if old.status = 'claimed' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_approved', 'Payment approved',
      v_amt || ' to ' || v_team || ' was approved.', '/payments', new.team_id, null, new.id);
  elsif new.status = 'rejected' and (new.reject_kind in ('not_received', 'never_arrived')
                                     or (new.reject_kind is null and old.status = 'claimed')) then
    perform public.notify(new.player_id, 'payment_not_received', 'Payment not received',
      'Your payment of ' || v_amt || ' to ' || v_team || ' was marked as not received'
        || coalesce('. Reason: ' || v_reason, '') || '. This amount is still due.',
      v_pay, new.team_id, null, new.id);
  elsif new.status = 'rejected' then
    perform public.notify(new.player_id, 'payment_reversed', 'Payment reversed',
      v_amt || ' to ' || v_team || ' was taken off: it was recorded by mistake' || coalesce('. Reason: ' || v_reason, '') || '.',
      '/payments', new.team_id, null, new.id);
  elsif old.status = 'rejected' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_restored', 'Payment counts again',
      'The Not received on ' || v_amt || ' to ' || v_team || ' was undone. It counts as paid.',
      '/payments', new.team_id, null, new.id);
  end if;
  return null;
end;
$$;
create trigger notify_payment after insert or update of status on public.payments
  for each row execute function public.notify_payment();

-- "Not received" and reversals now remember how they were meant.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not (public.is_manager(v_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         reject_kind = case when status = 'claimed' then 'not_received'
                            when coalesce(p_never_arrived, false) then 'never_arrived' else 'mistake' end,
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- An undone rejection forgets how it was meant.
create function public.clear_reject_kind() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status <> 'rejected' then new.reject_kind := null; end if;
  return new;
end;
$$;
create trigger clear_reject_kind before update of status on public.payments
  for each row execute function public.clear_reject_kind();

-- ---------------------------------------------------------------------------
-- Events: a match is finalized (shares, waivers, reduced fees)
-- ---------------------------------------------------------------------------
create function public.notify_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; r record;
begin
  if not (old.status = 'draft' and new.status = 'finalized') then return null; end if;
  v_label := public.notif_match_label(new.id);
  for r in
    select mp.player_id, mp.waived, public.notif_text(mp.waive_reason) as waive_reason,
           coalesce(sum(s.amount_paise), 0)::bigint as share,
           bool_or(s.adjustment = 'fixed') as reduced,
           bool_or(s.adjustment = 'waived') as cost_waived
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
        v_label || case when r.waived then coalesce('. Reason: ' || r.waive_reason, '') else '' end || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
  end loop;
  return null;
end;
$$;
create trigger notify_match after update of status on public.matches
  for each row execute function public.notify_match();

-- ---------------------------------------------------------------------------
-- Events: team membership, roles, closing
-- ---------------------------------------------------------------------------
create function public.notify_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_team text := (select name from public.teams where id = new.team_id); v_by text;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'removed') then
    v_by := (select public.notif_first_name(public.me()));
    perform public.notify(new.player_id, 'team_added', 'Added to ' || v_team,
      coalesce(v_by || ' added you to the team.', 'You were added to the team.'),
      '/teams/' || new.team_id, new.team_id);
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'removed' then
    perform public.notify(new.player_id, 'team_removed', 'Removed from ' || v_team,
      'You''re no longer in this team. Anything you owe it still counts.', '/teams/' || new.team_id, new.team_id);
  end if;
  return null;
end;
$$;
create trigger notify_member after insert or update of status on public.team_members
  for each row execute function public.notify_member();

create function public.notify_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_link text := '/teams/' || new.id; m record;
begin
  if new.captain_id is distinct from old.captain_id then
    perform public.notify(new.captain_id, 'role_changed', 'You''re now captain of ' || new.name,
      'You run the team: players, matches and write-offs.', v_link, new.id);
  end if;
  if new.treasurer_id is distinct from old.treasurer_id then
    if new.treasurer_id is not null then
      perform public.notify(new.treasurer_id, 'role_changed', 'You''re now treasurer of ' || new.name,
        'Players'' payments now come to you to approve.', v_link, new.id);
    end if;
    if old.treasurer_id is not null and old.treasurer_id is distinct from new.captain_id then
      perform public.notify(old.treasurer_id, 'role_changed', 'You''re no longer treasurer of ' || new.name,
        'Payments now go to ' || coalesce(public.notif_first_name(coalesce(new.treasurer_id, new.captain_id)), 'the captain') || '.',
        v_link, new.id);
    end if;
  end if;
  if (new.closed_at is null) <> (old.closed_at is null) then
    for m in select player_id from public.team_members where team_id = new.id and status = 'active' loop
      if new.closed_at is not null then
        perform public.notify(m.player_id, 'team_closed', new.name || ' was closed',
          'Everything is settled. You''ll find it under Teams, Closed teams.', v_link, new.id);
      else
        perform public.notify(m.player_id, 'team_reopened', new.name || ' was reopened',
          'The team can have matches again.', v_link, new.id);
      end if;
    end loop;
  end if;
  return null;
end;
$$;
create trigger notify_team after update of captain_id, treasurer_id, closed_at on public.teams
  for each row execute function public.notify_team();

-- ---------------------------------------------------------------------------
-- Events: adjustments on locked matches, questions and answers
-- ---------------------------------------------------------------------------
create function public.notify_adjustment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; v_sign int; v_change text; x jsonb; v_amt bigint;
begin
  if tg_op = 'UPDATE' and not (new.status = 'cancelled' and old.status <> 'cancelled') then return null; end if;
  v_label := public.notif_match_label(new.match_id);
  v_sign := (case new.kind when 'extra' then 1 else -1 end) * (case when tg_op = 'UPDATE' then -1 else 1 end);
  v_change := case
    when tg_op = 'UPDATE' then 'Cancelled: ' || coalesce(public.notif_text(new.reason, 100), 'a change')
    when new.counts_from > now() + interval '1 minute'
      then coalesce(public.notif_text(new.reason, 100), 'Extra cost') || ', counts from '
           || to_char(new.counts_from at time zone 'Asia/Kolkata', 'FMDD Mon') || ' unless questioned'
    else coalesce(public.notif_text(new.reason, 100), case new.kind when 'extra' then 'Extra cost' else 'Refund' end) end;
  for x in select * from jsonb_array_elements(new.shares) loop
    v_amt := (x ->> 'amount_paise')::bigint;
    continue when coalesce(v_amt, 0) <= 0;
    perform public.notify((x ->> 'player_id')::uuid, 'amount_changed', 'Match amount changed',
      v_label || ': ' || v_change || '. Your share changed by ' || case when v_sign > 0 then '+' else '−' end
        || public.notif_rupees(v_amt) || '.',
      '/matches/' || new.match_id, new.team_id, new.match_id);
  end loop;
  return null;
end;
$$;
create trigger notify_adjustment after insert or update of status on public.match_adjustments
  for each row execute function public.notify_adjustment();

create function public.notify_question() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments;
begin
  select * into a from public.match_adjustments where id = new.adjustment_id;
  if tg_op = 'INSERT' then
    perform public.notify((select captain_id from public.teams where id = new.team_id), 'adjustment_questioned',
      public.notif_first_name(new.player_id) || ' questioned an extra cost',
      public.notif_match_label(a.match_id) || coalesce(': ' || public.notif_text(new.reason, 150), '') || '. It''s paused until you answer.',
      '/matches/' || a.match_id, new.team_id, a.match_id);
  elsif new.answered_at is not null and old.answered_at is null then
    perform public.notify(new.player_id, 'question_answered', 'Your captain answered',
      public.notif_match_label(a.match_id) || coalesce(': ' || public.notif_text(new.answer, 150), '') || '.',
      '/matches/' || a.match_id, new.team_id, a.match_id);
  end if;
  return null;
end;
$$;
create trigger notify_question after insert or update of answered_at on public.adjustment_questions
  for each row execute function public.notify_question();

-- ---------------------------------------------------------------------------
-- Events: number, email or UPI ID changed
-- ---------------------------------------------------------------------------
create function public.notify_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.player_id, 'account_changed',
    case new.kind
      when 'upi_changed' then 'Your UPI ID was changed'
      when 'upi_removed' then 'Your UPI ID was removed'
      when 'phone_changed' then 'Your login number was changed'
      when 'email_changed' then 'Your email was changed'
      else 'An email was added to your account' end,
    'If this wasn''t you, contact CricSplit straight away (Help, Contact us).', '/profile');
  return null;
end;
$$;
create trigger notify_account after insert on public.account_notices
  for each row execute function public.notify_account();

-- ---------------------------------------------------------------------------
-- Deleting an account deletes its bell items.
-- ---------------------------------------------------------------------------
create function public.forget_notifications() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.notifications where player_id = new.id;
  return null;
end;
$$;
create trigger forget_notifications after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.forget_notifications();

-- ---------------------------------------------------------------------------
-- Dues reminders: a bell item with each reminder (once per stage), and the new
-- WhatsApp template in the log.
-- ---------------------------------------------------------------------------
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received'));

create or replace function public.log_message(
  p_template text, p_player uuid, p_team uuid, p_status text, p_detail text default null,
  p_match uuid default null, p_stage int default null, p_amount_paise bigint default null, p_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.cron_key_ok(p_key) or public.is_admin() or (p_team is not null and public.is_manager(p_team))) then
    perform public.deny('Not allowed');
  end if;
  -- The bell gets the reminder too, the first time this stage comes round.
  if p_template = 'dues_reminder' and not exists (
       select 1 from public.message_log l where l.template = 'dues_reminder' and l.player_id = p_player
          and l.team_id = p_team and l.match_id is not distinct from p_match and l.stage is not distinct from p_stage) then
    perform public.notify(p_player, 'dues_reminder', 'Reminder: you owe ' || public.notif_rupees(p_amount_paise),
      'To ' || (select name from public.teams where id = p_team) || '. Tap to pay.',
      '/teams/' || p_team || '/pay', p_team, p_match);
  end if;
  insert into public.message_log (template, player_id, team_id, match_id, stage, amount_paise, status, detail)
  values (p_template, p_player, p_team, p_match, p_stage, p_amount_paise, p_status, left(p_detail, 300));
end;
$$;

-- What a "payment not received" message needs (captain/treasurer or admin, right
-- after marking it). Empty for "my mistake" reversals, write-offs, and players
-- who aren't registered or were deleted.
create function public.not_received_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, amount_paise bigint, team_name text,
               marked_by text, reason text)
language plpgsql stable security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment;
  if not found or not (public.is_manager(w.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can do this');
  end if;
  return query
    select w.player_id, w.team_id, p.phone, split_part(btrim(p.full_name), ' ', 1), w.amount_paise, t.name,
           coalesce(public.notif_first_name(public.me()), 'Your treasurer'),
           coalesce(public.notif_text(w.rejected_reason, 200), 'No reason given')
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and w.status = 'rejected' and w.reject_kind in ('not_received', 'never_arrived')
      and w.direction = 'in' and w.method in ('upi', 'cash')
      and p.auth_user_id is not null and p.phone is not null and p.deleted_at is null
      and w.player_id is distinct from public.me();
end;
$$;
revoke execute on function public.not_received_message_data(uuid) from public, anon;
grant execute on function public.not_received_message_data(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Clean-up: 90 days
-- ---------------------------------------------------------------------------
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-notifications';
  perform cron.schedule('cricsplit-notifications', '25 22 * * *', 'select public.delete_old_notifications()');
exception when others then
  raise notice 'Notification clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
