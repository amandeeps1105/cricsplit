-- =============================================================================
-- Announcements (agreed 17 Nov 2026)
--
-- The admin posts a short notice: a title and a message. It shows on the
-- public landing page, on players' Home, or both, until the admin takes it
-- down or its end date passes. One shows at a time: posting a new one takes
-- the old one down. Plain text only (no links), so it can't be used to send
-- players anywhere unexpected.
--
-- Nobody reads the table directly: visitors and players get the current one
-- through current_announcement(), the admin manages them through the
-- admin_* functions (admin only, with a fresh WhatsApp code).
-- =============================================================================

create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 3 and 80),
  body       text not null check (char_length(body) between 3 and 400),
  place      text not null check (place in ('both', 'landing', 'home')),
  ends_at    timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  ended_at   timestamptz,
  ended_by   uuid references public.profiles (id) on delete set null
);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

-- The notice to show now. p_place: 'landing' (logged-out visitors) or 'home' (players).
create function public.current_announcement(p_place text)
returns table (id uuid, title text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.title, a.body, a.created_at
    from public.announcements a
   where a.ended_at is null
     and (a.ends_at is null or a.ends_at > now())
     and p_place in ('landing', 'home')
     and (a.place = 'both' or a.place = p_place)
   order by a.created_at desc
   limit 1
$$;
revoke execute on function public.current_announcement(text) from public;
grant execute on function public.current_announcement(text) to anon, authenticated;

create function public.admin_post_announcement(p_title text, p_body text, p_place text, p_ends_at timestamptz)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_place not in ('both', 'landing', 'home') then perform public.deny('Choose where it shows'); end if;
  if p_ends_at is not null and p_ends_at <= now() then perform public.deny('The end date must be in the future'); end if;
  -- One at a time: the new notice replaces whatever is showing.
  update public.announcements set ended_at = now(), ended_by = public.me() where ended_at is null;
  insert into public.announcements (title, body, place, ends_at, created_by)
  values (btrim(p_title), btrim(p_body), p_place, p_ends_at, public.me())
  returning id into v_id;
  perform public.admin_log(null, 'admin_post_announcement', 'announcements', v_id,
    jsonb_build_object('title', btrim(p_title), 'place', p_place, 'ends_at', p_ends_at));
  return v_id;
end;
$$;
revoke execute on function public.admin_post_announcement(text, text, text, timestamptz) from public, anon;
grant execute on function public.admin_post_announcement(text, text, text, timestamptz) to authenticated;

create function public.admin_end_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  update public.announcements set ended_at = now(), ended_by = public.me() where id = p_id and ended_at is null;
  perform public.admin_log(null, 'admin_end_announcement', 'announcements', p_id, '{}'::jsonb);
end;
$$;
revoke execute on function public.admin_end_announcement(uuid) from public, anon;
grant execute on function public.admin_end_announcement(uuid) to authenticated;

-- The admin's list: the latest 20, newest first, with whether each is showing.
create function public.admin_announcements()
returns table (id uuid, title text, body text, place text, ends_at timestamptz, created_at timestamptz,
               ended_at timestamptz, showing boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select a.id, a.title, a.body, a.place, a.ends_at, a.created_at, a.ended_at,
           a.ended_at is null and (a.ends_at is null or a.ends_at > now())
      from public.announcements a
     order by a.created_at desc
     limit 20;
end;
$$;
revoke execute on function public.admin_announcements() from public, anon;
grant execute on function public.admin_announcements() to authenticated;
