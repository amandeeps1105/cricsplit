-- 13 Dec 2026 (owner): the bell said 2 when the Notifications list showed 1 new item.
-- The bell decided "announcement not seen yet" from a note in that one browser; the list asks the
-- database (profiles.announcements_seen_at). After a fresh login or in another browser the note was
-- missing, so the bell added 1 for an announcement already seen. Now the database answers for both.
-- Adds a column (unseen_announcement); unread and newest_announcement stay, so app 0.5.2 keeps working.
-- Read-only function, no data changes. Run on cricsplit-beta first, then cricsplit.

drop function if exists public.my_bell_status();

create function public.my_bell_status()
returns table (unread int, newest_announcement timestamptz, unseen_announcement boolean)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.notifications where player_id = pr.id and read_at is null),
         (select max(a.created_at) from public.announcements a
           where a.place in ('both', 'home') and a.created_at > now() - interval '90 days'),
         -- the same rule as recent_announcements().seen, so the bell and the list always agree
         exists (select 1 from public.announcements a
                  where a.place in ('both', 'home') and a.created_at > now() - interval '90 days'
                    and a.created_at > coalesce(pr.announcements_seen_at, pr.created_at))
    from public.profiles pr
   where pr.id = public.me()
$$;
revoke execute on function public.my_bell_status() from public, anon;
grant execute on function public.my_bell_status() to authenticated;
