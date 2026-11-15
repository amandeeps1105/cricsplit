-- =============================================================================
-- Speed check (agreed 15 Nov 2026)
--
-- How long a tap takes on the admin's own phone, from the tap until the new
-- screen's content is there, so we can see real numbers (not guesses) before
-- and after making the app faster. Only the admin's taps are recorded, only the
-- kind of screen (e.g. "/teams/[id]", never which team) and the time. Kept 30 days.
-- =============================================================================

create table public.nav_timings (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  route      text not null check (route ~ '^/[a-z0-9/\[\]_-]{0,60}$'),
  ms         int not null check (ms between 0 and 60000)
);
alter table public.nav_timings enable row level security;   -- no policies: through the functions below
revoke all on public.nav_timings from anon, authenticated;

create function public.log_nav_timing(p_route text, p_ms int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin_account() then return; end if;   -- quietly ignore anyone else
  insert into public.nav_timings (route, ms) values (p_route, greatest(0, least(p_ms, 60000)));
end;
$$;
revoke execute on function public.log_nav_timing(text, int) from public, anon;
grant execute on function public.log_nav_timing(text, int) to authenticated;

-- Per screen, last 7 days: taps, the typical time and the slow end (1 tap in 10 is slower).
create function public.admin_nav_timings()
returns table (route text, taps int, typical_ms int, slow_ms int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.route, count(*)::int,
           (percentile_cont(0.5) within group (order by t.ms))::int,
           (percentile_cont(0.9) within group (order by t.ms))::int
    from public.nav_timings t
    where t.created_at > now() - interval '7 days'
    group by t.route
    order by count(*) desc, t.route;
end;
$$;
revoke execute on function public.admin_nav_timings() from public, anon;
grant execute on function public.admin_nav_timings() to authenticated;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-nav-timings';
  perform cron.schedule('cricsplit-nav-timings', '20 22 * * *',
    'delete from public.nav_timings where created_at < now() - interval ''30 days''');
exception when others then
  raise notice 'Speed check clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;
