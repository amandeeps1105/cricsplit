-- App-wide switches, set by the admin: whether anyone besides the admin may
-- start a new team or add a new match. Both start OFF (testing period): only the
-- admin can create teams and matches until they're switched on.
-- Checked by the database itself, so nothing gets round it.

create table public.app_settings (
  key        text primary key check (key in ('teams_open', 'matches_open')),
  on_value   boolean not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.app_settings (key, on_value) values ('teams_open', false), ('matches_open', false);

alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to authenticated using (true);
revoke all on public.app_settings from anon;
grant select on public.app_settings to authenticated;

create function public.app_open(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = p_key), true)
$$;

create function public.admin_set_switch(p_key text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  update public.app_settings set on_value = p_on, updated_at = now(), updated_by = public.me() where key = p_key;
  if not found then raise exception 'Unknown setting'; end if;
  perform public.admin_log(null, 'admin_set_switch', 'app_settings', null, jsonb_build_object('key', p_key, 'on', p_on));
end;
$$;
revoke execute on function public.admin_set_switch(text, boolean) from public, anon;
grant execute on function public.admin_set_switch(text, boolean) to authenticated;

-- The guard: runs before any new team or match is saved.
create function public.guard_creation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if tg_table_name = 'teams' and not public.app_open('teams_open') then
    perform public.deny('Starting new teams is paused while CricSplit is being tested. It opens soon');
  end if;
  if tg_table_name = 'matches' and not public.app_open('matches_open') then
    perform public.deny('Adding new matches is paused while CricSplit is being tested. It opens soon');
  end if;
  return new;
end;
$$;

create trigger guard_new_team before insert on public.teams
  for each row execute function public.guard_creation();
create trigger guard_new_match before insert on public.matches
  for each row execute function public.guard_creation();
