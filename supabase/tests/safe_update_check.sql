-- Supabase's API refuses DELETE/UPDATE without WHERE, even inside functions
-- (pg_safeupdate). Fail if any of our functions has such a statement.
do $$
declare r record;
begin
  for r in
    select p.proname, btrim(regexp_replace(stmt, '\s+', ' ', 'g')) as stmt
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
    cross join lateral regexp_split_to_table(p.prosrc, ';') as stmt
    where stmt ~* '^\s*(delete\s+from|update)\s'
      and stmt !~* '\mwhere\M'
  loop
    raise exception 'Unsafe statement in %(): % (add a WHERE clause)', r.proname, left(r.stmt, 120);
  end loop;
end $$;
\echo 'safe update check: every DELETE/UPDATE has a WHERE'
