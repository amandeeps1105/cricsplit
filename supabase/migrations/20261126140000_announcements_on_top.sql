-- Notifications: announcements a player hasn't seen yet sit at the top (owner, 26 Nov 2026, option B).
-- Seen is kept per player in the database (so it holds on every phone and browser):
-- profiles.announcements_seen_at = the newest announcement he has seen. Until he first
-- opens Notifications, anything posted after he joined counts as not seen.
-- Once seen, an announcement moves into the list by its date.

alter table public.profiles add column if not exists announcements_seen_at timestamptz;

-- Same as before (20261118130000_bell_and_activity.sql) plus "seen". Older apps ignore the extra column.
drop function if exists public.recent_announcements();
create function public.recent_announcements()
returns table (id uuid, title text, body text, created_at timestamptz, showing boolean, seen boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.title, a.body, a.created_at,
         a.ended_at is null and (a.ends_at is null or a.ends_at > now()),
         a.created_at <= coalesce(pr.announcements_seen_at, pr.created_at)
    from public.announcements a
    join public.profiles pr on pr.id = public.me()
   where a.place in ('both', 'home')
     and a.created_at > now() - interval '90 days'
   order by a.created_at desc
   limit 10
$$;
revoke execute on function public.recent_announcements() from public, anon;
grant execute on function public.recent_announcements() to authenticated;

-- Opening Notifications: everything up to the newest announcement shown counts as seen.
-- Never moves backwards, never past now.
create or replace function public.mark_announcements_seen(p_upto timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  update public.profiles
     set announcements_seen_at = greatest(coalesce(announcements_seen_at, '-infinity'), least(p_upto, now()))
   where id = v_me;
end;
$$;
revoke execute on function public.mark_announcements_seen(timestamptz) from public, anon;
grant execute on function public.mark_announcements_seen(timestamptz) to authenticated;
