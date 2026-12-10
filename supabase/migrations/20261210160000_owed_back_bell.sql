-- =============================================================================
-- "The team owes you" on the bell (owner, 10 Dec 2026).
--
-- When a match is finalized, a player who paid more upfront than his share gets a bell item saying how much the team
-- owes him and who pays him back (the collector: the treasurer, else the captain). Not for the collector himself.
-- New notification kind 'owed_back'. Links to the team page.
-- =============================================================================

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back'));

create or replace function public.notify_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; r record; v_collector uuid; v_collector_name text;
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
  -- Owed back (owner, 10 Dec 2026): whoever paid more upfront than his share is told who pays him back.
  -- Not the collector himself: he holds the team's money.
  select t.collector, split_part(p.full_name, ' ', 1) into v_collector, v_collector_name
    from (select coalesce(tt.treasurer_id, tt.captain_id) as collector from public.teams tt where tt.id = new.team_id) t
    left join public.profiles p on p.id = t.collector;
  for r in
    select e.paid_by as player_id, sum(e.amount_paise)::bigint as upfront,
           coalesce((select sum(s.amount_paise) from public.expense_shares s join public.expenses x on x.id = s.expense_id
                      where x.match_id = new.id and x.adjustment_id is null and s.player_id = e.paid_by), 0)::bigint as share
      from public.expenses e
     where e.match_id = new.id and e.adjustment_id is null
     group by e.paid_by
  loop
    if r.upfront > r.share and r.player_id is distinct from v_collector then
      perform public.notify(r.player_id, 'owed_back', 'The team owes you ' || public.notif_rupees(r.upfront - r.share),
        v_label || ': you paid ' || public.notif_rupees(r.upfront) || ' upfront and your share is ' || public.notif_rupees(r.share)
          || '. ' || coalesce(v_collector_name, 'The collector') || ' collects the team''s money and will pay you back once the others have paid.',
        '/teams/' || new.team_id, new.team_id, new.id);
    end if;
  end loop;
  return null;
end;
$$;
