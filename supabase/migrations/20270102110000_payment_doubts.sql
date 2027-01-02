-- =============================================================================
-- 2 Jan 2027 (owner, YES): the same payment used twice.
-- An exact copy of a screenshot is refused already (proof_hash). The same picture from another phone or through WhatsApp is a
-- different file, so it got past. Now CricSplit also notices, and only warns the captain or treasurer (two real receipts can look
-- almost the same):
--   picture   the screenshot looks like the one of another payment in this team (a small fingerprint, compared by our server)
--   utr       the UTR is on another payment, also when it was typed while recording
--   ref       the CricSplit code read from the picture (CS-7K2Q9A) is another payment's
--   ref_other the code is the one in another player's QR code
-- The fingerprint and the code are kept with the screenshot's file row and go when the screenshot is deleted.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================
begin;

alter table public.payment_proof_files
  add column look bytea check (octet_length(look) <= 20000),
  add column looks_like uuid references public.payments(id) on delete set null,
  add column seen_ref text check (seen_ref ~ '^CS-[0-9A-F]{6}$');
create index payment_proof_files_looks_like on public.payment_proof_files (looks_like) where looks_like is not null;

-- Server only (the key): the fingerprints to compare a just-uploaded screenshot with. This team's payments, newest first.
create function public.proof_looks(p_key text, p_path text) returns table (payment_id uuid, look bytea)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  select f.team_id into v_team from public.payment_proof_files f
   where f.path = p_path and f.uploaded_by = public.me() and f.payment_id is null and f.delete_marked_at is null;
  if v_team is null then perform public.deny('Not allowed'); end if;
  return query
  select f.payment_id, f.look
    from public.payment_proof_files f
    join public.payments p on p.id = f.payment_id
   where f.team_id = v_team and f.look is not null and f.delete_marked_at is null
     and p.status <> 'rejected' and p.direction = 'in'
   order by f.created_at desc
   limit 60;
end;
$$;

-- Server only (the key): what it found out about that screenshot.
create function public.note_proof(p_key text, p_path text, p_look bytea, p_like uuid, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  update public.payment_proof_files f
     set look = p_look,
         looks_like = (select p.id from public.payments p where p.id = p_like and p.team_id = f.team_id),
         seen_ref = case when p_ref ~ '^CS-[0-9A-F]{6}$' then p_ref end
   where f.path = p_path and f.uploaded_by = public.me() and f.payment_id is null and f.delete_marked_at is null;
end;
$$;

-- Other money-in payments of this team that this one may be the same as. Internal: the two functions below decide who may ask.
create function public.payment_doubts(p_team uuid, p_player uuid, p_path text, p_utr text, p_except uuid)
returns table (kind text, player_id uuid, full_name text, amount_paise bigint, paid_at timestamptz)
language sql stable security definer set search_path = public as $$
  with f as (select x.looks_like, x.seen_ref from public.payment_proof_files x where x.path = p_path and x.team_id = p_team),
  hits as (
    select 'utr' as kind, 1 as ord, p.id from public.payments p
     where p_utr ~ '^[0-9]{12}$' and p.team_id = p_team
       and (p.utr = p_utr or p.note ~ ('(^|[^0-9])' || p_utr || '([^0-9]|$)'))
    union all
    select 'ref', 2, p.id from f join public.payments p on p.team_id = p_team and p.pay_ref = f.seen_ref
    union all
    select 'picture', 3, p.id from f join public.payments p on p.id = f.looks_like
  ),
  best as (select distinct on (h.id) h.kind, h.id from hits h order by h.id, h.ord)
  (select b.kind, p.player_id, pr.full_name, p.amount_paise, p.paid_at
     from best b join public.payments p on p.id = b.id left join public.profiles pr on pr.id = p.player_id
    where p.team_id = p_team and p.direction = 'in' and p.status <> 'rejected' and p.id is distinct from p_except
    order by p.paid_at limit 3)
  union all
  (select 'ref_other', m.player_id, pr.full_name, null::bigint, null::timestamptz
     from f join public.team_members m on m.team_id = p_team and m.player_id <> p_player
     join public.profiles pr on pr.id = m.player_id
    where f.seen_ref is not null
      and not exists (select 1 from public.payments p where p.team_id = p_team and p.pay_ref = f.seen_ref)
      and f.seen_ref <> public.pay_ref_for(p_team, p_player)
      and f.seen_ref = public.pay_ref_for(p_team, m.player_id)
    limit 1)
$$;
revoke execute on function public.payment_doubts(uuid, uuid, text, text, uuid) from public, anon, authenticated;

-- Before the captain or treasurer records a payment: his just-uploaded screenshot and the UTR he typed.
create function public.record_doubts(p_team uuid, p_player uuid, p_proof text default null, p_note text default null)
returns table (kind text, player_id uuid, full_name text, amount_paise bigint, paid_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_path text;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can record payments'); end if;
  select f.path into v_path from public.payment_proof_files f
   where f.path = p_proof and f.team_id = p_team and f.uploaded_by = v_me and f.payment_id is null;
  return query select * from public.payment_doubts(p_team, p_player, v_path,
    (regexp_match(coalesce(p_note, ''), '(?:^|[^0-9])([0-9]{12})(?:[^0-9]|$)'))[1], null);
end;
$$;

-- For the payments In Review: shown to the captain or treasurer above Approve.
create function public.review_doubts(p_team uuid)
returns table (payment_id uuid, kind text, player_id uuid, full_name text, amount_paise bigint, paid_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_me();
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
  select p.id, d.kind, d.player_id, d.full_name, d.amount_paise, d.paid_at
    from public.payments p
    cross join lateral public.payment_doubts(p_team, p.player_id, p.proof_path, p.utr, p.id) d
   where p.team_id = p_team and p.status = 'claimed' and p.direction = 'in' and p.method = 'upi';
end;
$$;

revoke execute on function public.proof_looks(text, text), public.note_proof(text, text, bytea, uuid, text),
  public.record_doubts(uuid, uuid, text, text), public.review_doubts(uuid) from public, anon;
grant execute on function public.proof_looks(text, text), public.note_proof(text, text, bytea, uuid, text),
  public.record_doubts(uuid, uuid, text, text), public.review_doubts(uuid) to authenticated;

commit;
