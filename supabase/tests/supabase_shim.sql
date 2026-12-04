-- Minimal stand-in for the parts of Supabase the migration relies on, so the
-- schema can be tested on a plain local Postgres. NOT used in production.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  phone text unique,
  email character varying(255),   -- as in Supabase (not plain text)
  phone_confirmed_at timestamptz,
  email_confirmed_at timestamptz,
  email_change character varying(255),
  email_change_confirm_status smallint default 0,
  last_sign_in_at timestamptz default now(),
  raw_user_meta_data jsonb default '{}'::jsonb,
  -- As in Supabase: a new number waiting for its code, email-change tokens, sign-in provider.
  phone_change text default '',
  phone_change_token text default '',
  email_change_token_new text default '',
  email_change_token_current text default '',
  raw_app_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
-- As in Supabase: refreshed_at is a plain timestamp (UTC), ip an inet.
create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  refreshed_at timestamp without time zone,
  user_agent text,
  ip inet
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub'
  )::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Minimal stand-in for Supabase Storage.
create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid default nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated;
grant select on storage.buckets to anon, authenticated;

-- Minimal stand-ins for Supabase's "extensions" schema (pgcrypto) and Vault.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists vault;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret, description from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '')
returns uuid language sql as $$
  insert into vault.secrets (name, secret, description) values (new_name, new_secret, new_description) returning id
$$;
