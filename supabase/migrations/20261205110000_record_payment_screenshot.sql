-- =============================================================================
-- Screenshot when the captain/treasurer records a payment (owner, 5 Dec 2026; docs/NEXT-BUILDS.md T2).
--
--  1. Record a payment (money in) and Pay players back (money out), UPI only: an optional
--     screenshot, uploaded by the captain/treasurer for that player (WhatsApp screenshots from
--     lazy players). Same checks, storage, 30-day deletion and refusal of a reused screenshot.
--  2. Each file now knows who uploaded it (uploaded_by): only he may upload into, discard or
--     attach it; the player it belongs to (player_id) and his captain/treasurer see it.
--  3. match_proofs: the screenshots behind the approved payments that paid a match, for the
--     match screen (the player his own; captain/treasurer everyone's; never other players).
-- =============================================================================

alter table public.payment_proof_files add column uploaded_by uuid references public.profiles (id) on delete set null;
update public.payment_proof_files set uploaded_by = player_id where uploaded_by is null;

-- Upload: only the person the server gave the name to.
create or replace function public.can_upload_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.uploaded_by = public.me() and f.payment_id is null
                    and f.delete_marked_at is null and f.created_at > now() - interval '2 minutes')
$$;

-- See: unchanged for attached files; a fresh upload is seen by whoever uploaded it.
create or replace function public.can_see_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payments p
                  where p.proof_path = p_name and p.proof_deleted_at is null
                    and (p.player_id = public.me() or public.is_manager(p.team_id)))
      or exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.payment_id is null and f.delete_marked_at is null and f.uploaded_by = public.me())
      or (public.is_admin() and exists (select 1 from public.payment_proof_views v
                                          where v.path = p_name and v.viewer_id = public.me()
                                            and v.viewed_at > now() - interval '5 minutes'))
$$;

-- The server asks for a file name: for my own payment, or (captain/treasurer, or someone
-- holding team money paying a player back) for a player in the team.
drop function public.start_payment_proof(text, uuid, text);
create function public.start_payment_proof(p_key text, p_team uuid, p_hash text, p_player uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid; v_for uuid; v_path text;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if p_player is null or p_player = public.me() then
    v_me := public.require_me_to_pay();
    if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
    v_for := v_me;
  else
    v_me := public.require_me();
    if not (public.is_manager(p_team) or public.money_held(p_team, v_me) > 0) then
      perform public.deny('Only the captain or treasurer can add a screenshot for a player');
    end if;
    if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
      raise exception 'That player is not in this team';
    end if;
    v_for := p_player;
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Pick a PNG or JPG screenshot'; end if;
  if exists (select 1 from public.payments where proof_hash = p_hash and status <> 'rejected') then
    raise exception 'This screenshot was already used for another payment';
  end if;
  perform public.rate_limit('payment_proof');
  v_path := p_team || '/' || v_for || '/' || encode(extensions.gen_random_bytes(16), 'hex') || '.jpg';
  insert into public.payment_proof_files (path, player_id, team_id, hash, uploaded_by) values (v_path, v_for, p_team, p_hash, v_me);
  return v_path;
end;
$$;
revoke execute on function public.start_payment_proof(text, uuid, text, uuid) from public, anon;
grant execute on function public.start_payment_proof(text, uuid, text, uuid) to authenticated;

-- A just-uploaded file, uploaded by p_uploader for p_player in p_team, ready to attach. Its hash.
create function public.take_payment_proof_for(p_path text, p_team uuid, p_player uuid, p_uploader uuid, p_payment uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare f public.payment_proof_files;
begin
  select * into f from public.payment_proof_files where path = p_path for update;
  if not found or f.player_id is distinct from p_player or f.uploaded_by is distinct from p_uploader
     or f.team_id is distinct from p_team or f.payment_id is not null or f.delete_marked_at is not null then
    raise exception 'This screenshot can''t be used. Add it again' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'The screenshot didn''t finish uploading. Add it again';
  end if;
  if exists (select 1 from public.payments where proof_hash = f.hash and status <> 'rejected'
              and id is distinct from p_payment) then
    raise exception 'This screenshot was already used for another payment';
  end if;
  return f.hash;
end;
$$;
revoke execute on function public.take_payment_proof_for(text, uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- The player's own (claim_payment, replace_payment_proof): he is both the player and the uploader.
create or replace function public.take_payment_proof(p_path text, p_team uuid, p_me uuid, p_payment uuid default null) returns text
language sql security definer set search_path = public as $$
  select public.take_payment_proof_for(p_path, p_team, p_me, p_me, p_payment)
$$;

create or replace function public.discard_payment_proof(p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.payment_proof_files set delete_marked_at = now()
   where path = p_path and uploaded_by = public.me() and payment_id is null;
end;
$$;

-- Record a payment / Pay players back: now with an optional screenshot (UPI only).
drop function public.record_payment(uuid, uuid, bigint, public.payment_direction, public.payment_method, timestamptz, text);
create function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null, p_proof text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  if p_method <> 'upi' then v_proof := null; end if;
  if v_proof is not null then v_hash := public.take_payment_proof_for(v_proof, p_team, p_player, v_me); end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by,
     proof_path, proof_hash, proof_added_at)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me,
     v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;
revoke execute on function public.record_payment(uuid, uuid, bigint, public.payment_direction, public.payment_method, timestamptz, text, text)
  from public, anon;
grant execute on function public.record_payment(uuid, uuid, bigint, public.payment_direction, public.payment_method, timestamptz, text, text)
  to authenticated;

-- One player's approved payments that went to one match (the same oldest-match-first rule as
-- match_payments_for), with their ids and whether a screenshot is kept.
create function public.match_payment_ids_for(p_team uuid, p_player uuid, p_match uuid)
returns table (payment_id uuid, has_proof boolean)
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
    select p.id, p.amount_paise, p.proof_path is not null and p.proof_deleted_at is null as has_proof,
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
  select pays.id, pays.has_proof
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;
revoke execute on function public.match_payment_ids_for(uuid, uuid, uuid) from public, anon, authenticated;

-- The match screen: payments with a kept screenshot that paid this match. The player gets his
-- own; the captain/treasurer everyone's; nobody else anything.
create function public.match_proofs(p_match uuid)
returns table (player_id uuid, payment_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_me uuid := public.me();
begin
  select m.team_id into v_team from public.matches m where m.id = p_match and m.status = 'finalized';
  if v_team is null or v_me is null then return; end if;
  return query
    select mp.player_id, f.payment_id
      from public.match_participants mp
      cross join lateral public.match_payment_ids_for(v_team, mp.player_id, p_match) f
     where mp.match_id = p_match and f.has_proof
       and (mp.player_id = v_me or public.is_manager(v_team));
end;
$$;
revoke execute on function public.match_proofs(uuid) from public, anon;
grant execute on function public.match_proofs(uuid) to authenticated;
