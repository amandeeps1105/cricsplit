-- =============================================================================
-- Section T: payment screenshot on the Pay page (owner, 4 Dec 2026; docs/NEXT-BUILDS.md T).
--
--  1. A UPI payment needs a screenshot or a UTR (or both). Cash: no screenshot.
--  2. Screenshots go through CricSplit's server (PNG/JPG checked, re-drawn as a clean JPG
--     without hidden data or location), into the private bucket payment-proofs. Players
--     can't write to storage themselves: the server first asks start_payment_proof (with
--     the server key, CRON_SECRET, and the player's login) for a one-off file name; only
--     that name, for 2 minutes, can be uploaded.
--  3. Seen only by the player and his team's captain/treasurer (5-minute signed links),
--     and by the admin only in a dispute where the player or captain ticked "Let the
--     CricSplit admin see the payment screenshot" (each view logged, both told).
--  4. Changed up to 3 times while In Review (old file deleted); never after.
--  5. Deleted 30 days after the payment is approved or marked Not received (never while a
--     dispute about it is open), unattached uploads after a day, a deleted player's files.
--     The nightly run marks the files, deletes them through the Storage API, then records it.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Where screenshots live
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.payments
  add column proof_path text,
  add column proof_hash text check (proof_hash is null or proof_hash ~ '^[0-9a-f]{64}$'),
  add column proof_added_at timestamptz,
  add column proof_changes int not null default 0 check (proof_changes between 0 and 3),
  add column proof_changed_at timestamptz,
  add column proof_deleted_at timestamptz;
create unique index payments_proof_path on public.payments (proof_path) where proof_path is not null;
create index payments_proof_hash on public.payments (proof_hash) where proof_hash is not null;
-- Whether there is (or was) a screenshot; the file name itself stays server-side.
grant select (proof_added_at, proof_changes, proof_changed_at, proof_deleted_at) on public.payments to authenticated;

-- Every uploaded file, attached to a payment or not yet. Only the functions below touch it.
create table public.payment_proof_files (
  path text primary key,
  player_id uuid references public.profiles (id) on delete set null,
  team_id uuid references public.teams (id) on delete set null,
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  payment_id uuid references public.payments (id) on delete set null,
  -- Set just before the file is deleted (replaced, removed, or due); the Storage API may then delete it.
  delete_marked_at timestamptz
);
create index payment_proof_files_payment on public.payment_proof_files (payment_id);
alter table public.payment_proof_files enable row level security;
revoke all on public.payment_proof_files from anon, authenticated;

-- Each time the admin opened a screenshot in a dispute.
create table public.payment_proof_views (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.reports (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete cascade,
  path text not null,
  viewer_id uuid references public.profiles (id) on delete set null,
  viewed_at timestamptz not null default now()
);
create index payment_proof_views_path on public.payment_proof_views (path, viewed_at desc);
alter table public.payment_proof_views enable row level security;
revoke all on public.payment_proof_views from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values ('payment_proof', 10, interval '1 hour')
on conflict (action) do nothing;

alter table public.reports add column share_proof boolean not null default false;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed'));

-- -----------------------------------------------------------------------------
-- 2. Who may upload, see and delete a file (storage policies)
-- -----------------------------------------------------------------------------
-- The one-off name the server was just given for this player.
create function public.can_upload_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.player_id = public.me() and f.payment_id is null
                    and f.delete_marked_at is null and f.created_at > now() - interval '2 minutes')
$$;

-- The player himself and his team's captain/treasurer while it's kept; his own fresh upload;
-- the admin for 5 minutes after a logged view in a dispute.
create function public.can_see_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payments p
                  where p.proof_path = p_name and p.proof_deleted_at is null
                    and (p.player_id = public.me() or public.is_manager(p.team_id)))
      or exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.payment_id is null and f.delete_marked_at is null and f.player_id = public.me())
      or (public.is_admin() and exists (select 1 from public.payment_proof_views v
                                          where v.path = p_name and v.viewer_id = public.me()
                                            and v.viewed_at > now() - interval '5 minutes'))
$$;

-- Marked for deletion in the last 2 minutes: anyone may then delete it (nothing else is allowed
-- on it), so the nightly run can, without a key that bypasses the rules.
create function public.proof_marked_for_delete(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.delete_marked_at > now() - interval '2 minutes')
$$;
revoke execute on function public.can_upload_payment_proof(text), public.can_see_payment_proof(text),
  public.proof_marked_for_delete(text) from public;
grant execute on function public.can_upload_payment_proof(text), public.can_see_payment_proof(text) to authenticated;
grant execute on function public.proof_marked_for_delete(text) to anon, authenticated;

create policy "payment proofs: one-off upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-proofs' and public.can_upload_payment_proof(name));
create policy "payment proofs: who may see" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs' and (public.can_see_payment_proof(name) or public.proof_marked_for_delete(name)));
create policy "payment proofs: being deleted" on storage.objects
  for select to anon
  using (bucket_id = 'payment-proofs' and public.proof_marked_for_delete(name));
create policy "payment proofs: delete marked" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'payment-proofs' and public.proof_marked_for_delete(name));

-- -----------------------------------------------------------------------------
-- 3. Uploading, attaching, changing, removing
-- -----------------------------------------------------------------------------
-- Server only (the key) for the logged-in player: checks, the limit, and the file name to use.
create function public.start_payment_proof(p_key text, p_team uuid, p_hash text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid; v_path text;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  v_me := public.require_me_to_pay();
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Pick a PNG or JPG screenshot'; end if;
  if exists (select 1 from public.payments where proof_hash = p_hash and status <> 'rejected') then
    raise exception 'This screenshot was already used for another payment';
  end if;
  perform public.rate_limit('payment_proof');
  v_path := p_team || '/' || v_me || '/' || encode(extensions.gen_random_bytes(16), 'hex') || '.jpg';
  insert into public.payment_proof_files (path, player_id, team_id, hash) values (v_path, v_me, p_team, p_hash);
  return v_path;
end;
$$;
revoke execute on function public.start_payment_proof(text, uuid, text) from public, anon;
grant execute on function public.start_payment_proof(text, uuid, text) to authenticated;

-- A just-uploaded file of mine, ready to attach to a payment (not counting p_payment itself). Its hash.
create function public.take_payment_proof(p_path text, p_team uuid, p_me uuid, p_payment uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare f public.payment_proof_files;
begin
  select * into f from public.payment_proof_files where path = p_path for update;
  if not found or f.player_id is distinct from p_me or f.team_id is distinct from p_team
     or f.payment_id is not null or f.delete_marked_at is not null then
    raise exception 'This screenshot can''t be used. Add it again' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'Your screenshot didn''t finish uploading. Add it again';
  end if;
  if exists (select 1 from public.payments where proof_hash = f.hash and status <> 'rejected'
              and id is distinct from p_payment) then
    raise exception 'This screenshot was already used for another payment';
  end if;
  return f.hash;
end;
$$;
revoke execute on function public.take_payment_proof(text, uuid, uuid, uuid) from public, anon, authenticated;

-- "I've paid": now with the screenshot. Old app builds (no p_proof) still work by name.
drop function public.claim_payment(uuid, bigint, public.payment_method, text, text);
create function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text,
                                     p_utr text, p_proof text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is not null and v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if v_proof is null and v_utr is null then
      raise exception 'Add your payment screenshot, or the UTR if you can''t';
    end if;
    if v_utr is not null and exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
    if v_proof is not null then v_hash := public.take_payment_proof(v_proof, p_team, v_me); end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
    v_proof := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by,
     pay_ref, proof_path, proof_hash, proof_added_at)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end,
          v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;
revoke execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text, text) from public, anon;
grant execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text, text) to authenticated;

-- Change (or add) the screenshot of my own UPI payment while it's In Review. The payment keeps its
-- time; at most 3 changes. Returns the old file's name (now marked, for the server to delete).
create function public.replace_payment_proof(p_payment uuid, p_proof text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); p public.payments; v_hash text; v_new text := nullif(btrim(coalesce(p_proof, '')), '');
begin
  select * into p from public.payments where id = p_payment for update;
  if not found or p.player_id is distinct from v_me or not p.claimed_by_player then
    perform public.deny('You can only change your own payment');
  end if;
  if p.status <> 'claimed' then raise exception 'The screenshot can only be changed while the payment is In Review'; end if;
  if p.method <> 'upi' then raise exception 'Only UPI payments have a screenshot'; end if;
  if v_new is null then raise exception 'Add your payment screenshot'; end if;
  if p.proof_path is not null and p.proof_changes >= 3 then
    raise exception 'You''ve changed this screenshot 3 times already. Ask your captain if something''s wrong';
  end if;
  v_hash := public.take_payment_proof(v_new, p.team_id, v_me, p_payment);
  update public.payments
     set proof_path = v_new, proof_hash = v_hash, proof_added_at = coalesce(proof_added_at, now()),
         proof_changes = proof_changes + case when p.proof_path is null then 0 else 1 end,
         proof_changed_at = case when p.proof_path is null then proof_changed_at else now() end
   where id = p_payment;
  update public.payment_proof_files set payment_id = p_payment where path = v_new;
  update public.payment_proof_files set payment_id = null, delete_marked_at = now() where path = p.proof_path;
  return p.proof_path;
end;
$$;
revoke execute on function public.replace_payment_proof(uuid, text) from public, anon;
grant execute on function public.replace_payment_proof(uuid, text) to authenticated;

-- "Remove" on the Pay page, before submitting: my own unattached upload is marked for deletion.
create function public.discard_payment_proof(p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.payment_proof_files set delete_marked_at = now()
   where path = p_path and player_id = public.me() and payment_id is null;
end;
$$;
revoke execute on function public.discard_payment_proof(text) from public, anon;
grant execute on function public.discard_payment_proof(text) to authenticated;

-- The file names behind payments I may see (to make short signed links on the server).
create function public.payment_proof_paths(p_payments uuid[])
returns table (payment_id uuid, path text)
language sql stable security definer set search_path = public as $$
  select p.id, p.proof_path from public.payments p
   where p.id = any(p_payments) and p.proof_path is not null and p.proof_deleted_at is null
     and (p.player_id = public.me() or public.is_manager(p.team_id))
$$;
revoke execute on function public.payment_proof_paths(uuid[]) from public, anon;
grant execute on function public.payment_proof_paths(uuid[]) to authenticated;

-- The collector's bell says when there's a screenshot.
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

-- -----------------------------------------------------------------------------
-- 4. Disputes: "Let the CricSplit admin see the payment screenshot"
-- -----------------------------------------------------------------------------
drop function public.raise_report(text, uuid, text, text);
create function public.raise_report(p_target_kind text, p_target uuid, p_reason text, p_note text default null,
                                    p_share_proof boolean default false)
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
  insert into public.reports (reporter_id, team_id, kind, target_kind, payment_id, match_id, player_id, reason, note, share_proof)
  values (v_me, t.team_id, v_kind, p_target_kind, t.payment_id, t.match_id, t.player_id, p_reason, v_note,
          coalesce(p_share_proof, false) and v_kind = 'dispute' and p_target_kind = 'payment'
            and exists (select 1 from public.payments p where p.id = t.payment_id and p.proof_path is not null and p.proof_deleted_at is null))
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
revoke execute on function public.raise_report(text, uuid, text, text, boolean) from public, anon;
grant execute on function public.raise_report(text, uuid, text, text, boolean) to authenticated;

-- Whether the report form should offer the tick box (a payment of mine/my team with a screenshot).
create function public.payment_has_proof(p_payment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payments p
                  where p.id = p_payment and p.proof_path is not null and p.proof_deleted_at is null
                    and (p.player_id = public.me() or public.is_manager(p.team_id)))
$$;
revoke execute on function public.payment_has_proof(uuid) from public, anon;
grant execute on function public.payment_has_proof(uuid) to authenticated;

drop function public.admin_reports(text);
create function public.admin_reports(p_filter text default 'open')
returns table (id uuid, kind text, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, team_id uuid, team_name text, match_id uuid,
               reporter_id uuid, reporter_name text, about_id uuid, about_name text, label text,
               proof_shared boolean, proof_views int)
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
             else ab.full_name end,
           r.share_proof and pay.proof_path is not null and pay.proof_deleted_at is null,
           (select count(*)::int from public.payment_proof_views v where v.report_id = r.id)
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
revoke execute on function public.admin_reports(text) from public, anon;
grant execute on function public.admin_reports(text) to authenticated;

-- The admin opens the screenshot of an open dispute that allowed it: logged, the player and the
-- captain are told; returns the file name (signed for 5 minutes by the server).
create function public.admin_view_payment_proof(p_report uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.reports; p public.payments; v_label text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into r from public.reports where id = p_report;
  if not found or r.target_kind <> 'payment' or r.kind <> 'dispute' then raise exception 'Report not found'; end if;
  if r.status not in ('open', 'looking') then raise exception 'The dispute is closed, so the screenshot can''t be opened'; end if;
  if not r.share_proof then raise exception 'The screenshot wasn''t shared with CricSplit for this dispute'; end if;
  select * into p from public.payments where id = r.payment_id;
  if p.proof_path is null or p.proof_deleted_at is not null then raise exception 'There''s no screenshot for this payment'; end if;
  insert into public.payment_proof_views (report_id, payment_id, path, viewer_id) values (r.id, p.id, p.proof_path, public.me());
  perform public.admin_log(r.team_id, 'admin_view_proof', 'payments', p.id, jsonb_build_object('report', r.id));
  v_label := public.notif_rupees(p.amount_paise) || ', ' || to_char(p.paid_at at time zone 'Asia/Kolkata', 'DD Mon');
  perform public.notify(x.id, 'proof_viewed', 'Payment screenshot viewed',
    'The admin viewed the payment screenshot for your dispute (' || v_label || ').', '/profile/reports', r.team_id, null, p.id)
  from (select p.player_id as id union select captain_id from public.teams where id = r.team_id) x;
  return p.proof_path;
end;
$$;
revoke execute on function public.admin_view_payment_proof(uuid) from public, anon;
grant execute on function public.admin_view_payment_proof(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Clean-up (the nightly run, with the key)
-- -----------------------------------------------------------------------------
-- Marks the files due for deletion and returns their names; the run then deletes them through the
-- Storage API and calls cron_payment_proofs_deleted.
create function public.cron_payment_proofs_due(p_key text) returns setof text
language plpgsql security definer set search_path = public as $$
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  return query
  with due as (
    select f.path
      from public.payment_proof_files f
      left join public.payments p on p.id = f.payment_id
      left join public.profiles pr on pr.id = f.player_id
     where f.delete_marked_at is not null                                   -- changed, removed, or a run that failed
        or (f.payment_id is null and f.created_at < now() - interval '1 day') -- never attached
        or (not exists (select 1 from public.reports r where r.payment_id = f.payment_id and r.status in ('open', 'looking'))
            and (f.player_id is null or pr.deleted_at is not null             -- the player deleted his account
                 or (p.status = 'confirmed' and coalesce(p.confirmed_at, p.created_at) < now() - interval '30 days')
                 or (p.status = 'rejected' and coalesce(p.rejected_at, p.created_at) < now() - interval '30 days')))
     order by f.created_at
     limit 500
  )
  update public.payment_proof_files f set delete_marked_at = now() from due where f.path = due.path
  returning f.path;
end;
$$;

-- After the Storage API deleted them: forget the files that are really gone.
create function public.cron_payment_proofs_deleted(p_key text, p_paths text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  update public.payments p set proof_deleted_at = now()
   where p.proof_path = any(p_paths) and p.proof_deleted_at is null
     and not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p.proof_path);
  delete from public.payment_proof_files f
   where f.path = any(p_paths)
     and not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = f.path);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cron_payment_proofs_due(text), public.cron_payment_proofs_deleted(text, text[]) from public;
grant execute on function public.cron_payment_proofs_due(text), public.cron_payment_proofs_deleted(text, text[]) to anon, authenticated;
