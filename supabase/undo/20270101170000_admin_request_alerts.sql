-- Undo of 20270101170000_admin_request_alerts.sql.
-- Takes away: the email and WhatsApp to the admin about team requests (the bell stays), the next-day email, and CricSplit's own
-- "one email, one account" rule (the login system still refuses the very same email twice).
-- Data lost: messages to the admin that are still waiting, and when a request was last emailed. Requests themselves stay.
-- Website: works with either version, so nothing to roll back first.
-- Left as they are, harmless: the longer lists of message kinds (Admin -> Messages keeps its old lines).
begin;
drop trigger if exists guard_one_email on auth.users;
drop function if exists public.guard_one_email();
drop function if exists public.email_in_use(text);
drop function if exists public.email_on_other_account(text, uuid);
drop function if exists public.email_key(text);
drop trigger if exists team_request_alerts on public.team_start_requests;
drop function if exists public.team_request_alerts();
drop function if exists public.cron_remind_team_requests(text);
drop function if exists public.claim_admin_alerts(text);
drop function if exists public.team_request_line(public.team_start_requests);
delete from public.account_notices where kind in ('admin_team_request', 'admin_requests_waiting');
drop trigger if exists notify_account on public.account_notices;
create trigger notify_account after insert on public.account_notices
  for each row when (new.kind not like 'team\_request\_%') execute function public.notify_account();

create or replace function public.log_account_notice(p_notice bigint, p_channel text, p_status text, p_detail text default null,
  p_key text default null, p_meta_id text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid; v_kind text;
begin
  select player_id, kind into v_player, v_kind from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or coalesce(v_player = public.me(), false)) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values (case when v_kind like 'team\_request\_%' then v_kind else 'account_changed' end, p_channel, v_player, p_status,
          left(p_detail, 300), case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;

create or replace function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phones text[], emails text[],
               detail text)
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key); n record;
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  for n in
    select a.id, a.player_id, a.kind, a.created_at, a.phones, a.emails, a.detail,
           split_part(btrim(p.full_name), ' ', 1) as first_name, p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null) as email
    from public.account_notices a join public.profiles p on p.id = a.player_id
    where a.claimed_at is null and (v_all or a.player_id = v_me)
    order by a.id
    for update of a skip locked
  loop
    update public.account_notices set claimed_at = now(), phones = null, emails = null where account_notices.id = n.id;
    id := n.id; player_id := n.player_id; kind := n.kind; created_at := n.created_at; first_name := n.first_name;
    phones := coalesce(n.phones, case when n.phone is null then '{}' else array[n.phone] end);
    emails := coalesce(n.emails, case when n.email is null then '{}' else array[n.email::text] end);
    detail := n.detail;
    return next;
  end loop;
end;
$$;

create or replace function public.forget_team_start_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.team_start_requests where player_id = new.id;
    delete from public.account_notices where player_id = new.id and kind like 'team\_request\_%';
  end if;
  return null;
end;
$$;
create or replace function public.cron_forget_team_start_requests() returns void
language sql security definer set search_path = public as $$
  delete from public.team_start_requests
   where (status = 'declined' and decided_at < now() - interval '90 days') or used_at < now() - interval '90 days';
  delete from public.account_notices where kind like 'team\_request\_%' and claimed_at < now() - interval '90 days';
$$;

alter table public.team_start_requests drop column if exists admin_emailed_at, drop column if exists admin_reminded_at;
commit;
