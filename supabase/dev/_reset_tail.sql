
-- ----------------------------------------------------------------------------
-- Recreate profiles for people who already logged in (their logins survive the
-- reset; without a profile the app would send them back to the login page).
-- ----------------------------------------------------------------------------
insert into public.profiles (auth_user_id, full_name, phone, verified_at)
select u.id,
       coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(btrim(u.raw_user_meta_data ->> 'name'), ''), 'Player'),
       case when u.phone_confirmed_at is not null then nullif(u.phone, '') end,
       now()
from auth.users u
where (u.phone_confirmed_at is not null or u.email_confirmed_at is not null)
  and not exists (select 1 from public.profiles p where p.auth_user_id = u.id)
on conflict do nothing;
