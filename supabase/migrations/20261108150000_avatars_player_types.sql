-- =============================================================================
-- Profile photos and multiple player types
--  * profiles.player_types: any of batsman, bowler, all_rounder, wicket_keeper
--    (replaces the single player_type).
--  * Profile photos live in a public Storage bucket "avatars", one folder per
--    player (<profile id>/<file>). Only that player can upload or delete there.
--  * set_my_avatar only accepts a URL inside the caller's own folder.
--    update_my_profile no longer takes an avatar URL at all.
-- =============================================================================

alter table public.profiles
  add column player_types text[] not null default '{}'
    check (player_types <@ array['batsman', 'bowler', 'all_rounder', 'wicket_keeper']::text[]
           and cardinality(player_types) <= 4),
  add constraint profiles_avatar_url_length check (avatar_url is null or length(avatar_url) <= 500);

update public.profiles set player_types = array[player_type] where player_type is not null;

drop function public.public_profile(uuid);
drop function public.team_roster(uuid);
drop function public.update_my_profile(text, text, text, text);

alter table public.profiles drop column player_type;

-- Public score card for one player (see the first migration for the rules).
create function public.public_profile(p_player uuid)
returns table (
  id uuid, full_name text, avatar_url text, verified boolean, player_types text[], pay_grade text,
  dues_count int, on_time_pct int, avg_days_to_pay numeric, score_updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_url, p.verified_at is not null, p.player_types, p.pay_grade,
         p.dues_count, p.on_time_pct, p.avg_days_to_pay, p.score_updated_at
  from public.profiles p
  where p.id = p_player and auth.uid() is not null
$$;

create function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int
)
language plpgsql stable security definer set search_path = public as $$
declare v_manager boolean := public.is_manager(p_team) or public.is_admin();
begin
  if not (public.is_member(p_team) or public.is_admin()) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or p.id in (t.captain_id, t.treasurer_id) or p.id = public.me()
                then p.upi_id end,
           case when v_manager or p.id = public.me() then p.phone end,
           p.player_types, p.pay_grade, p.dues_count
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;

-- p_player_types: null leaves them unchanged; an empty array clears them.
create function public.update_my_profile(
  p_full_name text, p_upi_id text, p_player_types text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = nullif(btrim(p_upi_id), ''),
         player_types = case
           when p_player_types is null then player_types
           else (select coalesce(array_agg(distinct t order by t), '{}') from unnest(p_player_types) t)
         end
   where id = public.require_me();
end;
$$;

create function public.set_my_avatar(p_avatar_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if p_avatar_url is not null
     and position('/storage/v1/object/public/avatars/' || v_me::text || '/' in p_avatar_url) = 0 then
    raise exception 'That image isn''t in your photo folder';
  end if;
  update public.profiles set avatar_url = nullif(btrim(p_avatar_url), '') where id = v_me;
end;
$$;

-- Storage permissions check: is the first folder in the path my own profile id?
create function public.can_manage_avatar(p_object_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid;
begin
  begin
    v_owner := split_part(p_object_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  return v_owner = public.me();
end;
$$;

grant select (player_types) on public.profiles to authenticated;

revoke execute on function public.public_profile(uuid) from public, anon;
revoke execute on function public.team_roster(uuid) from public, anon;
revoke execute on function public.update_my_profile(text, text, text[]) from public, anon;
revoke execute on function public.set_my_avatar(text) from public, anon;
revoke execute on function public.can_manage_avatar(text) from public, anon;
grant execute on function public.public_profile(uuid) to authenticated;
grant execute on function public.team_roster(uuid) to authenticated;
grant execute on function public.update_my_profile(text, text, text[]) to authenticated;
grant execute on function public.set_my_avatar(text) to authenticated;
grant execute on function public.can_manage_avatar(text) to authenticated;

-- Public bucket: photos are public (agreed: shown on the public card); 500 KB max; images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "avatars: owner uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and public.can_manage_avatar(name));

create policy "avatars: owner replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and public.can_manage_avatar(name))
  with check (bucket_id = 'avatars' and public.can_manage_avatar(name));

create policy "avatars: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and public.can_manage_avatar(name));
