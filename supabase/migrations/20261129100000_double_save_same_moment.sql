-- Double saves at the very same moment (29 Nov 2026).
-- refuse_repeat (20261126200000) skipped rows saved "now()" so that one action may save several
-- rows. But two separate taps that reach the database in the same microsecond also share now(),
-- so both were saved (seen in the double-tap browser test: two cash payments with identical
-- created_at). "The same action" is now the same transaction (its number, xmin), not the same time.
create or replace function public.refuse_repeat() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_cols text[]; v_key text; v_seen boolean;
begin
  if new.created_by is null then return new; end if;
  v_cols := case tg_table_name
    when 'payments' then array['team_id', 'player_id', 'amount_paise', 'direction', 'method', 'utr', 'note']
    when 'expenses' then array['match_id', 'amount_paise', 'category', 'paid_by', 'description', 'adjustment_id']
    when 'matches' then array['team_id', 'match_date', 'opponent']
    when 'match_adjustments' then array['match_id', 'kind', 'amount_paise', 'reason', 'corrects']
    when 'money_transfers' then array['team_id', 'from_player', 'to_player', 'amount_paise', 'method']
    when 'teams' then array['name']
    when 'announcements' then array['title']
  end;
  -- Upper/lower case doesn't make it a different thing.
  select lower(string_agg(coalesce(to_jsonb(new) ->> c, ''), '|' order by i)) into v_key
    from unnest(v_cols) with ordinality u(c, i);
  perform pg_advisory_xact_lock(hashtextextended(tg_table_name || '|' || new.created_by || '|' || v_key, 0));
  execute format(
    'select exists (select 1 from public.%I t
                     where t.created_by = $1 and t.created_at > now() - interval ''15 seconds'' and t.xmin::text::bigint <> txid_current() %% 4294967296
                       and (to_jsonb(t) ->> ''status'') is distinct from ''rejected''
                       and (select lower(string_agg(coalesce(to_jsonb(t) ->> c, ''''), ''|'' order by i))
                              from unnest($3::text[]) with ordinality u(c, i)) = $2)',
    tg_table_name)
    into v_seen using new.created_by, v_key, v_cols;
  if v_seen then raise exception 'That was already saved a moment ago' using errcode = '42501'; end if;
  return new;
end;
$$;
revoke execute on function public.refuse_repeat() from public, anon, authenticated;
