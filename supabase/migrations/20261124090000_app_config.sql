-- Mobile app versions (M1a.4). One row per platform. The app reads its row when it
-- starts (even before anyone logs in): below min_supported_version it shows only
-- "Please update CricSplit" with a button to update_url. Only the admin changes
-- the rows, through admin_set_app_version (logged in Activity).
-- Database changes must stay backward-compatible with the oldest supported app;
-- raise min_supported_version only when an old app would break.

-- "1.4.10" -> {1,4,10}, so versions compare as numbers (1.10.0 is newer than 1.9.0).
create function public.version_parts(p text) returns int[]
language sql immutable parallel safe set search_path = public as $$
  select string_to_array(p, '.')::int[]
$$;

create table public.app_config (
  platform              text primary key check (platform in ('android', 'ios')),
  min_supported_version text not null default '0.0.0' check (min_supported_version ~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$'),
  latest_version        text not null default '0.0.0' check (latest_version ~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$'),
  update_message        text check (update_message is null or char_length(update_message) between 3 and 200),
  update_url            text check (update_url is null or (update_url ~ '^https://[^\s]+$' and char_length(update_url) <= 500)),
  updated_at            timestamptz not null default now(),
  updated_by            uuid references public.profiles (id) on delete set null,
  check (public.version_parts(min_supported_version) <= public.version_parts(latest_version))
);
insert into public.app_config (platform) values ('android'), ('ios');

alter table public.app_config enable row level security;
-- Anyone may read it, even logged out: an old app must be told to update before login.
create policy app_config_read on public.app_config for select to anon, authenticated using (true);
revoke all on public.app_config from anon, authenticated;
grant select (platform, min_supported_version, latest_version, update_message, update_url, updated_at)
  on public.app_config to anon, authenticated;

-- Is this app version too old to use? (Also usable by the API routes.)
create function public.app_update_required(p_platform text, p_version text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_version is null or p_version !~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$' then true
    else coalesce((select public.version_parts(p_version) < public.version_parts(min_supported_version)
                     from public.app_config where platform = p_platform), false)
  end
$$;
revoke execute on function public.app_update_required(text, text) from public;
grant execute on function public.app_update_required(text, text) to anon, authenticated;

create function public.admin_set_app_version(
  p_platform text, p_min text, p_latest text, p_message text, p_url text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_message text := nullif(public.clean_line(coalesce(p_message, '')), '');
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
  v_pattern constant text := '^\d{1,4}\.\d{1,4}\.\d{1,4}$';
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_platform is null or p_platform not in ('android', 'ios') then raise exception 'Choose Android or iPhone'; end if;
  if coalesce(p_min, '') !~ v_pattern or coalesce(p_latest, '') !~ v_pattern then
    raise exception 'Write versions like 1.2.0';
  end if;
  if public.version_parts(p_min) > public.version_parts(p_latest) then
    raise exception 'The oldest allowed version can''t be newer than the latest version';
  end if;
  if v_message is not null and char_length(v_message) not between 3 and 200 then
    raise exception 'Keep the update message between 3 and 200 characters';
  end if;
  if v_url is not null and (v_url !~ '^https://[^\s]+$' or char_length(v_url) > 500) then
    raise exception 'The update link must start with https://';
  end if;
  update public.app_config
     set min_supported_version = p_min, latest_version = p_latest, update_message = v_message,
         update_url = v_url, updated_at = now(), updated_by = public.me()
   where platform = p_platform;
  perform public.admin_log(null, 'admin_set_app_version', 'app_config', null,
    jsonb_build_object('platform', p_platform, 'min', p_min, 'latest', p_latest));
end;
$$;
revoke execute on function public.admin_set_app_version(text, text, text, text, text) from public, anon;
grant execute on function public.admin_set_app_version(text, text, text, text, text) to authenticated;
