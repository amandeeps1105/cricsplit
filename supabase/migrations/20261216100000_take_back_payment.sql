-- =============================================================================
-- "Take it back" (owner, 16 Dec 2026)
--
-- While his own payment is In Review, a player can take it back: a wrong amount, the wrong
-- app, or a UPI payment that failed after he'd submitted. Before, only the captain could clear
-- it, with "Not received", which gives an honest player a late mark.
--
-- * Only the player himself, only his own "I've paid" (not something the captain recorded),
--   only while In Review.
-- * The payment stays in the record (payments are never deleted): status 'rejected',
--   reject_kind 'withdrawn', not_received false, so no late mark and no effect on Form.
--   Its UTR is free to use again; the screenshot is deleted on the usual 30-day schedule.
-- * He can then send it again; the new one locks a new time, so taking it back never helps Form.
-- * The captain/treasurer is told in the bell; nobody can "undo" a taken-back payment.
-- * Editing a submitted payment stays impossible (it would let someone lock an early time).
-- =============================================================================

alter table public.payments drop constraint if exists payments_reject_kind_check;
alter table public.payments add constraint payments_reject_kind_check
  check (reject_kind in ('not_received', 'never_arrived', 'mistake', 'withdrawn'));
grant select (reject_kind) on public.payments to authenticated;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back'));

create function public.take_back_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.player_id is distinct from public.me() or not v.claimed_by_player or v.direction <> 'in' then
    perform public.deny('You can only take back your own payment');
  end if;
  if v.status <> 'claimed' then
    raise exception 'Only a payment that''s still In Review can be taken back';
  end if;
  update public.payments
     set status = 'rejected', reject_kind = 'withdrawn', not_received = false,
         rejected_at = now(), rejected_reason = 'Taken back by the player'
   where id = p_payment and status = 'claimed';
  if not found then raise exception 'Only a payment that''s still In Review can be taken back'; end if;
end;
$$;
revoke execute on function public.take_back_payment(uuid) from public, anon;
grant execute on function public.take_back_payment(uuid) to authenticated;

-- clear_reject_kind runs before the status change and keeps reject_kind only for 'rejected', so
-- the 'withdrawn' set above stays. The bell: tell the collector, not the player (he did it).
create or replace function public.notify_payment() returns trigger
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
          public.notif_first_name(new.player_id) || ' paid ' || v_amt || ' to ' || v_team
            || case when new.proof_path is not null then ' (screenshot added)' else '' end || '. Check it arrived, then approve it.',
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
  if old.status = 'claimed' and new.status = 'rejected' and new.reject_kind = 'withdrawn' then
    -- Taken back by the player (16 Dec 2026): his collector is told; the player did it himself.
    select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = new.team_id;
    if v_collector is distinct from new.player_id then
      perform public.notify(v_collector, 'payment_taken_back', 'Payment taken back',
        public.notif_first_name(new.player_id) || ' took back the ' || v_amt || ' payment to ' || v_team
          || '. There''s nothing to approve; he can send it again.',
        '/teams/' || new.team_id || '/payments', new.team_id, null, new.id);
    end if;
  elsif old.status = 'claimed' and new.status = 'confirmed' then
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

-- Nobody can undo a taken-back payment (it was the player's choice; he sends it again).
create or replace function public.restore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can undo this');
  end if;
  if v.status <> 'rejected' then raise exception 'Only a rejected or reversed payment can be undone'; end if;
  if v.reject_kind = 'withdrawn' then
    raise exception 'The player took this payment back, so it can''t be undone. He can send it again';
  end if;
  if v.method = 'write_off' then raise exception 'A write-off marked as paid can''t be undone. Reverse the payment instead'; end if;
  if v.rejected_at is null or v.rejected_at < now() - interval '7 days' then
    raise exception 'This can only be undone within 7 days';
  end if;
  begin
    update public.payments
       set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
           not_received = false, rejected_at = null,
           rejected_reason = null
     where id = p_payment;
  exception when unique_violation then
    raise exception 'The player has already submitted this UPI reference again. Approve that one instead';
  end;
end;
$$;

-- Home → Activity: a taken-back payment isn't news to the player (he did it) and isn't "Not received"; leave it out.
create or replace function public.my_activity(p_limit int default 12, p_waivers boolean default false, p_before timestamptz default null)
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
      join public.payments p on p.player_id = me.id and p.method <> 'write_off' and p.reject_kind is distinct from 'withdrawn'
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
