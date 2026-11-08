-- =============================================================================
-- Team logos
--  * teams.logo_url: public image shown as the team's profile picture.
--  * Files live in a public Storage bucket "team-logos", one folder per team
--    (<team id>/<file>). Only that team's captain can upload or delete.
--  * set_team_logo only accepts a URL inside that team's own folder.
-- =============================================================================

alter table public.teams
  add column logo_url text check (logo_url is null or length(logo_url) <= 500);

create function public.set_team_logo(p_team uuid, p_logo_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can change the team logo'); end if;
  if p_logo_url is not null
     and position('/storage/v1/object/public/team-logos/' || p_team::text || '/' in p_logo_url) = 0 then
    raise exception 'That image isn''t in this team''s logo folder';
  end if;
  update public.teams set logo_url = nullif(btrim(p_logo_url), '') where id = p_team;
end;
$$;

-- Storage permissions check: is the first folder in the path a team I captain?
create function public.can_manage_team_logo(p_object_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid;
begin
  begin
    v_team := split_part(p_object_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  return public.is_captain(v_team);
end;
$$;

revoke execute on function public.set_team_logo(uuid, text) from public, anon;
grant execute on function public.set_team_logo(uuid, text) to authenticated;
revoke execute on function public.can_manage_team_logo(text) from public, anon;
grant execute on function public.can_manage_team_logo(text) to authenticated;

-- Public bucket: anyone with the link can view a logo; 500 KB max; images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-logos', 'team-logos', true, 524288, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "team logos: captain uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'team-logos' and public.can_manage_team_logo(name));

create policy "team logos: captain replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'team-logos' and public.can_manage_team_logo(name))
  with check (bucket_id = 'team-logos' and public.can_manage_team_logo(name));

create policy "team logos: captain deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'team-logos' and public.can_manage_team_logo(name));
