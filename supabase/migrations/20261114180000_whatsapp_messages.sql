-- =============================================================================
-- WhatsApp messages from CricSplit (agreed 14 Nov 2026)
--
--  * "Payment approved" to the player when the captain/treasurer approves it.
--  * "Team invite" to a player the captain adds who isn't registered yet
--    (once per player and team).
--  * Automatic reminders to players who still owe: 2 and 5 days after the
--    oldest unpaid match was finalized, then weekly up to 3 more (days 12, 19,
--    26), around 11 am India time. On by default; the captain or treasurer can
--    switch them off per team.
--  * Every message is logged (who, which template, when, result). Only the
--    admin can see the log. Message text isn't stored.
--
-- The daily reminder run (Vercel Cron) has no logged-in user, so it proves
-- itself with a secret key kept in Vault ('cricsplit_cron_key'), copied once
-- into Vercel as CRON_SECRET.
-- =============================================================================

alter table public.teams add column auto_reminders boolean not null default true;

create table public.message_log (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  template     text not null check (template in ('payment_approved', 'dues_reminder', 'team_invite')),
  player_id    uuid references public.profiles (id) on delete set null,
  team_id      uuid references public.teams (id) on delete cascade,
  match_id     uuid,
  stage        int,
  amount_paise bigint,
  status       text not null check (status in ('sent', 'failed', 'skipped')),
  detail       text check (length(detail) <= 300)
);
create index on public.message_log (player_id, team_id, template);
alter table public.message_log enable row level security;   -- no policies: read through admin_messages()
revoke all on public.message_log from anon, authenticated;

-- Secret for the daily run.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cricsplit_cron_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'cricsplit_cron_key',
      'Copy into Vercel (Production) as CRON_SECRET. Lets the daily reminder run read who to remind.');
  end if;
end $$;

create function public.cron_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_key, '') <> ''
     and p_key = (select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key')
$$;
revoke execute on function public.cron_key_ok(text) from public, anon, authenticated;

-- Captain or treasurer: automatic reminders on or off for the team.
create function public.set_auto_reminders(p_team uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can change this'); end if;
  update public.teams set auto_reminders = coalesce(p_on, true) where id = p_team;
end;
$$;
revoke execute on function public.set_auto_reminders(uuid, boolean) from public, anon;
grant execute on function public.set_auto_reminders(uuid, boolean) to authenticated;

-- Who should get a reminder now. One per player per team: based on his oldest
-- unpaid match. Stage 1 = day 2, 2 = day 5, then 3/4/5 = days 12/19/26.
-- Not twice for the same stage, and never twice on the same day.
create function public.due_reminders()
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
    select distinct on (o.team_id, o.player_id) o.*, a.match_id, m.finalized_at
    from owed o
    join lateral public.match_allocation(o.team_id) a on a.player_id = o.player_id and a.paid < a.amt
    join public.matches m on m.id = a.match_id
    order by o.team_id, o.player_id, m.match_date, m.created_at, a.match_id
  ),
  staged as (
    select x.*, (case when now() - x.finalized_at >= interval '26 days' then 5
                      when now() - x.finalized_at >= interval '19 days' then 4
                      when now() - x.finalized_at >= interval '12 days' then 3
                      when now() - x.finalized_at >= interval '5 days' then 2
                      when now() - x.finalized_at >= interval '2 days' then 1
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
                      and l.match_id = s.match_id and l.stage = s.stage and l.status = 'sent')
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.created_at > now() - interval '20 hours')
  order by s.team_id, s.player_id;
$$;
revoke execute on function public.due_reminders() from public, anon, authenticated;

-- The daily run (no user; proves itself with the key).
create function public.cron_due_reminders(p_key text)
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  return query select * from public.due_reminders();
end;
$$;
revoke execute on function public.cron_due_reminders(text) from public;
grant execute on function public.cron_due_reminders(text) to anon, authenticated;

-- The admin can run it by hand (and on Beta, where the daily run doesn't fire).
create function public.admin_due_reminders()
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query select * from public.due_reminders();
end;
$$;
revoke execute on function public.admin_due_reminders() from public, anon;
grant execute on function public.admin_due_reminders() to authenticated;

-- Logging a message: the daily run (with the key), the team's captain/treasurer
-- (approvals and invites) or the admin.
create function public.log_message(
  p_template text, p_player uuid, p_team uuid, p_status text, p_detail text default null,
  p_match uuid default null, p_stage int default null, p_amount_paise bigint default null, p_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.cron_key_ok(p_key) or public.is_admin() or (p_team is not null and public.is_manager(p_team))) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, player_id, team_id, match_id, stage, amount_paise, status, detail)
  values (p_template, p_player, p_team, p_match, p_stage, p_amount_paise, p_status, left(p_detail, 300));
end;
$$;
revoke execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text) from public;
grant execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text) to anon, authenticated;

-- What a "payment approved" message needs (captain/treasurer of that team).
create function public.payment_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, approver_name text, amount_paise bigint,
               team_name text, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment;
  if not found or not public.is_manager(w.team_id) then perform public.deny('Only the captain or treasurer can do this'); end if;
  return query
    select w.player_id, w.team_id, p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1),
           w.amount_paise, t.name,
           greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise
                                 from public.balances_for(w.team_id, w.player_id) b), 0))::bigint
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and w.status = 'confirmed' and w.direction = 'in' and w.method in ('upi', 'cash')
      and p.deleted_at is null;
end;
$$;
revoke execute on function public.payment_message_data(uuid) from public, anon;
grant execute on function public.payment_message_data(uuid) to authenticated;

-- What a "team invite" needs (captain only). Empty when he's registered or was
-- already invited to this team.
create function public.invite_message_data(p_team uuid, p_player uuid)
returns table (phone text, first_name text, captain_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can invite players'); end if;
  return query
    select p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1), t.name
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team and tm.status = 'active'
    join public.teams t on t.id = p_team
    where p.id = p_player and p.auth_user_id is null and p.phone is not null and p.deleted_at is null
      and not exists (select 1 from public.message_log l where l.template = 'team_invite'
                      and l.player_id = p_player and l.team_id = p_team and l.status = 'sent');
end;
$$;
revoke execute on function public.invite_message_data(uuid, uuid) from public, anon;
grant execute on function public.invite_message_data(uuid, uuid) to authenticated;

-- The admin's view of the log.
create function public.admin_messages(p_limit int default 50, p_offset int default 0)
returns table (id bigint, created_at timestamptz, template text, player_name text, team_name text, stage int,
               amount_paise bigint, status text, detail text, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select l.id, l.created_at, l.template, coalesce(p.full_name, 'Former player'), t.name, l.stage, l.amount_paise,
           l.status, l.detail, count(*) over ()
    from public.message_log l
    left join public.profiles p on p.id = l.player_id
    left join public.teams t on t.id = l.team_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_messages(int, int) from public, anon;
grant execute on function public.admin_messages(int, int) to authenticated;

-- Keep the log for a year.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-message-log';
  perform cron.schedule('cricsplit-message-log', '15 22 * * *',
    'delete from public.message_log where created_at < now() - interval ''12 months''');
exception when others then
  raise notice 'Message log clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
