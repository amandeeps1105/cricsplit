-- =============================================================================
-- DEVELOPMENT ONLY: removes every CricSplit table, function and type, then the
-- migration below recreates them. Deletes all CricSplit data. Use it only
-- while there's no real data (before your team starts using the app).
-- =============================================================================
drop trigger if exists on_auth_user_change on auth.users;
drop trigger if exists guard_signup on auth.users;
drop trigger if exists guard_contact_change on auth.users;
drop trigger if exists after_email_change on auth.users;
drop trigger if exists after_new_session on auth.sessions;
drop policy if exists "team logos: captain uploads" on storage.objects;
drop policy if exists "team logos: captain replaces" on storage.objects;
drop policy if exists "team logos: captain deletes" on storage.objects;
drop policy if exists "avatars: owner uploads" on storage.objects;
drop policy if exists "avatars: owner replaces" on storage.objects;
drop policy if exists "avatars: owner deletes" on storage.objects;
drop policy if exists "avatars: admin deletes" on storage.objects;
drop policy if exists "payment proofs: one-off upload" on storage.objects;
drop policy if exists "payment proofs: who may see" on storage.objects;
drop policy if exists "payment proofs: being deleted" on storage.objects;
drop policy if exists "payment proofs: delete marked" on storage.objects;
drop view if exists public.score_credits, public.score_dues, public.public_profiles cascade;
drop sequence if exists public.match_statement_seq;
drop table if exists public.push_tokens, public.save_keys, public.app_numbers, public.team_start_requests, public.availability_answers, public.availability_questions, public.team_join_requests, public.team_join_links, public.payment_proof_views, public.payment_proof_files, public.reports, public.account_actions, public.email_checks, public.session_logins, public.number_deletions, public.code_sends, public.app_config, public.notifications, public.contact_changes, public.held_numbers, public.contact_change_requests, public.login_security, public.account_notices, public.rate_events, public.rate_limits, public.announcements, public.adjustment_questions, public.match_adjustments, public.nav_timings, public.match_statements, public.message_log, public.former_numbers, public.app_settings, public.money_transfers, public.audit_log, public.payments, public.expense_shares, public.expenses,
  public.match_participants, public.matches, public.team_members, public.teams, public.profiles cascade;
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('me','is_admin','is_captain','is_manager','is_member','can_view_player','shares_team_with_me',
        'normalize_phone','require_me','deny','handle_auth_user','audit','update_my_profile','accept_history_visibility',
        'create_team','rename_team','add_player','fix_unverified_player','remove_player','set_treasurer','transfer_captaincy',
        'assert_manager_of_match','compute_split','resplit_expense','resplit_match','set_participants','set_participant_waiver',
        'create_match','update_match','delete_match','save_expense','delete_expense','finalize_match','claim_payment',
        'confirm_payment','take_back_payment','team_taken_back_counts','reject_payment','pay_ref_for','my_pay_ref','my_open_matches','match_due_message_data','payment_reverse_until','team_reverse_until','record_payment','balances_for','team_dues','player_dues','player_history',
        'try_complete_deletion','request_account_deletion','cancel_account_deletion','write_off_dues',
        'admin_request_deletion','public_profile','team_roster','set_team_logo','can_manage_team_logo','set_my_avatar','can_manage_avatar','pay_grade_calc','refresh_pay_grade','refresh_all_pay_grades',
        'pay_grade_on_payment','pay_grade_on_match','pay_grade_on_share','pay_grade_on_expense',
        'admin_log','admin_teams','admin_find_players','admin_possible_duplicates','admin_set_captain','admin_rename_team',
        'admin_fix_player','admin_merge_players','admin_refresh_grades','upi_key','mask_upi','mask_phone','profiles_upi_follow',
        'decrypt_upi','my_private_details','upi_for_payment','restore_payment','money_held','record_handover',
        'team_lifecycle','delete_team','close_team','reopen_team','players_owed','reopen_match','my_deletion_check','complete_pending_deletions','team_deletion_requests','recently_signed_in','mask_email','admin_overview','admin_players','admin_team_list','admin_matches','admin_attention','admin_activity','team_match_progress','match_allocation','match_unpaid','app_open','runs_open_team','one_team_stops_me','guard_one_team','default_team_max','give_up_allowed','admin_set_switch','guard_creation','refresh_hold','my_hold','settle_write_off','team_given_up','phone_fingerprint','merge_profiles','restore_former','forget_expired_numbers','write_off_portions','write_off_cover_options','cron_key_ok','set_auto_reminders','due_reminders','cron_due_reminders','admin_due_reminders','log_message','payment_message_data','invite_message_data','admin_messages','is_admin_account','admin_check','admin_set_can_create_teams','admin_blocked_from_teams','can_i_create_teams','signups_open','guard_signup','match_fingerprint','match_payment_dates','admin_match_statement','check_statement','team_former_players','log_nav_timing','admin_nav_timings','archive_due_matches','match_archived','archive_match','guard_share_sign','match_original_total','count_adjustment','promote_adjustments','add_adjustment','cancel_adjustment','correct_adjustment','question_adjustment','answer_question','withdraw_question','admin_settle_adjustment','adjustment_message_data','match_adjustment_list','my_questioned_adjustments','current_announcement','admin_post_announcement','admin_end_announcement','admin_announcements','pay_grade_inputs','on_time_streak_calc','my_on_time_streak','recent_announcements','my_activity','admin_weekly_money','match_paid_status','match_payments_for','match_pay_details','my_payment_matches','mark_announcements_seen','clean_team_name','clean_ground','clean_free_text','storage_url_ok','refuse_repeat','clean_line','clean_multiline','has_link','mixed_alphabets','clean_name','clean_message_text','clean_profile_text','clean_team_text','clean_match_text','clean_expense_text','clean_adjustment_text','clean_question_text','clean_waive_text','clean_share_text','clean_payment_text','clean_transfer_text','clean_announcement_text','rate_limit','limit_claims','limit_add_player','limit_create_team','limit_create_match','limit_question','my_upi_status','upi_recently_changed','claim_account_notices','log_account_notice','cricsplit_number','admin_undoing','check_new_number','email_state','guard_contact_change','after_number_change','after_email_change','my_number_change','request_number_change','confirm_contact_change','preview_contact_change','cancel_number_change','phone_code_allowed','cancel_email_change','my_email_trust','admin_contact_changes','admin_undo_contact_change','notif_rupees','notif_text','notif_first_name','notif_match_label','notify','my_bell_status','mark_notifications_read','open_notification','delete_old_notifications','notify_payment','clear_reject_kind','notify_match','notify_member','notify_team','notify_adjustment','notify_question','notify_account','forget_notifications','not_received_message_data','version_parts','app_update_required','admin_set_app_version','login_code_allowed','my_session_id','session_live','admin_email_ok','device_label','india_time','after_new_session','email_check_needed','claim_session','my_logins','log_out_everywhere','my_email_check','start_email_check','verify_email_check','admin_clear_email_check','junk_mobile','undeliverable_code','whatsapp_undeliverable','adding_paused_until','add_player_allowance','admin_set_team_max_players','deletion_allowed_from','standing_of','hold_message','me_active','require_me_to_pay','my_hold_message','guard_team_roles','standing_target','standing_notice','hand_over_teams','admin_warn','admin_hold','admin_ban','admin_lift','standing_flags','admin_standings','admin_player_standing','my_standing','cron_forget_account_actions','report_kind','report_target','raise_report','withdraw_report','my_reports','team_disputes','admin_reports','admin_set_report','cron_forget_reports','touch_last_seen','last_seen_shared','team_last_seen','whatsapp_status','admin_message_totals','can_upload_payment_proof','can_see_payment_proof','proof_marked_for_delete','start_payment_proof','take_payment_proof','replace_payment_proof','discard_payment_proof','payment_proof_paths','payment_has_proof','admin_view_payment_proof','cron_payment_proofs_due','cron_payment_proofs_deleted','take_payment_proof_for','match_payment_ids_for','match_proofs','team_open_dues','waiver_reason_problem','check_waive_reason','check_share_reason','rupees_text','waiver_notes','even_share','waivers_for','my_waivers','player_card','new_short_id','cat_label','usual_share','match_log','normal_share','advance_allowed','check_advance','recorded_payment_message_data','player_match_dues','player_covered_paise','team_owed_back_by_match','match_owed_message_data','team_payment_matches','reverse_allowed','match_paybacks_for','name_key','create_match_with_costs','team_join_link','share_join_link','stop_join_link','join_link_info','ask_to_join','my_join_requests','team_join_requests_list','answer_join_request','settle_join_request','forget_join_requests','cron_forget_join_requests','availability_allowed','require_availability','availability_when','check_availability','ask_availability','change_availability','cancel_availability','answer_availability','my_availability','availability_question','create_match_from_question','forget_availability','cron_forget_availability','team_start_problem','my_team_start','team_start_approved','ask_to_start_team','admin_team_requests','team_decline_text','admin_answer_team_request','forget_team_start_requests','cron_forget_team_start_requests','admin_set_default_team_max','start_admin_reconfirm','payment_match_ids','report_matches','my_team_ids','my_managed_team_ids','my_player_ids','save_key','saved_before','remember_save','tell_once','match_paybacks','push_group','register_push_token','forget_push_token','set_push_group','my_push_off','push_targets','push_notification')
  loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end $$;
drop type if exists public.member_status, public.match_status, public.split_type, public.share_adjustment,
  public.expense_category, public.payment_direction, public.payment_method, public.payment_status cascade;

-- ----------------------------------------------------------------------------
-- Fresh schema
-- ----------------------------------------------------------------------------
-- =============================================================================
-- CricSplit: initial schema
--
-- Design:
--  * Money is stored as integer paise (bigint). ₹1 = 100 paise.
--  * Signed-in users can only READ tables (row level security decides which
--    rows). Every change goes through a security-definer function below, which
--    checks the caller's role and validates the data. This keeps the rules in
--    one place and makes it impossible to bypass them from the browser.
--  * Profiles exist independently of logins, so a captain can add a player
--    who has never signed up ("unverified"). The player claims the profile
--    by verifying the same phone number.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.member_status as enum ('active', 'removed');
create type public.match_status as enum ('draft', 'finalized');
create type public.split_type as enum ('all', 'selected', 'single');
-- Per-player change to one expense:
--   none:    normal share (or waived, if the player is waived for the match)
--   fixed:   fee reduced to fixed_paise; the rest is split among the others
--   waived:  pays nothing for this expense
--   charged: pays a normal share of this expense even though waived for the match
create type public.share_adjustment as enum ('none', 'fixed', 'waived', 'charged');
create type public.expense_category as enum
  ('ground', 'balls', 'umpire', 'food', 'drinks', 'travel', 'equipment', 'other');
create type public.payment_direction as enum ('in', 'out'); -- in: player -> team, out: team -> player
-- write_off: captain cancels dues the player will never pay. Clears the balance
-- but never counts as a payment for the Pay Score.
create type public.payment_method as enum ('upi', 'cash', 'write_off');
create type public.payment_status as enum ('claimed', 'confirmed', 'rejected');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key default gen_random_uuid(),
  auth_user_id       uuid unique references auth.users (id) on delete set null,
  full_name          text not null check (length(btrim(full_name)) between 1 and 80),
  -- E.164 digits without '+', e.g. 919876543210 (same format Supabase Auth uses)
  phone              text unique check (phone ~ '^[1-9][0-9]{7,14}$'),
  upi_id             text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$'),
  avatar_url         text,
  is_admin           boolean not null default false,
  verified_at        timestamptz,          -- null = added by a captain, not yet claimed
  history_consent_at timestamptz,          -- accepted "captains can see my payment history"
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  -- Pay Score cache, refreshed by the scoring job
  player_type        text check (player_type in ('batsman', 'bowler', 'all_rounder', 'wicket_keeper')),
  -- Pay Grade cache (A+ best, E worst), refreshed by the scoring job
  pay_grade          text check (pay_grade in ('A+', 'A', 'B', 'C', 'D', 'E')),
  pay_points         int check (pay_points between 0 and 100),  -- for sorting; not shown
  dues_count         int not null default 0,
  on_time_pct        int,
  avg_days_to_pay    numeric(6, 1),
  score_updated_at   timestamptz,
  -- Account deletion (see docs/SECURITY.md section 7)
  deletion_requested_at timestamptz,
  deleted_at         timestamptz           -- personal details erased; row kept so totals add up
);

create table public.teams (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 1 and 60),
  captain_id   uuid not null references public.profiles (id),
  treasurer_id uuid references public.profiles (id),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create table public.team_members (
  team_id   uuid not null references public.teams (id) on delete cascade,
  player_id uuid not null references public.profiles (id),
  status    public.member_status not null default 'active',
  joined_at timestamptz not null default now(),
  left_at   timestamptz,
  primary key (team_id, player_id),
  check ((status = 'removed') = (left_at is not null))
);
create index on public.team_members (player_id);

create table public.matches (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  match_date   date not null,
  opponent     text check (length(opponent) <= 80),
  venue        text check (length(venue) <= 120),
  status       public.match_status not null default 'draft',
  finalized_at timestamptz,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((status = 'finalized') = (finalized_at is not null))
);
create index on public.matches (team_id, match_date desc);

create table public.match_participants (
  match_id     uuid not null references public.matches (id) on delete cascade,
  player_id    uuid not null references public.profiles (id),
  -- Waived for the whole match: pays nothing for shared expenses. The bill is
  -- split among the others. Personal (single-player) extras still apply.
  waived       boolean not null default false,
  waive_reason text check (length(waive_reason) <= 100),
  primary key (match_id, player_id)
);
create index on public.match_participants (player_id);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references public.matches (id) on delete cascade,
  team_id      uuid not null references public.teams (id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  category     public.expense_category not null,
  description  text check (length(description) <= 200),
  paid_by      uuid not null references public.profiles (id),
  split_type   public.split_type not null,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on public.expenses (match_id);
create index on public.expenses (team_id);
create index on public.expenses (paid_by);

create table public.expense_shares (
  expense_id        uuid not null references public.expenses (id) on delete cascade,
  player_id         uuid not null references public.profiles (id),
  -- Worked out by resplit_expense() from the adjustments below. Never set directly.
  amount_paise      bigint not null default 0 check (amount_paise >= 0),
  adjustment        public.share_adjustment not null default 'none',
  fixed_paise       bigint check (fixed_paise >= 0),
  adjustment_reason text check (length(adjustment_reason) <= 100),
  primary key (expense_id, player_id),
  check ((adjustment = 'fixed') = (fixed_paise is not null))
);
create index on public.expense_shares (player_id);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  team_id         uuid not null references public.teams (id) on delete cascade,
  player_id       uuid not null references public.profiles (id),
  amount_paise    bigint not null check (amount_paise > 0),
  direction       public.payment_direction not null,
  method          public.payment_method not null,
  utr             text check (utr is null or utr ~ '^[A-Za-z0-9]{6,35}$'),
  note            text check (length(note) <= 200),
  status          public.payment_status not null,
  paid_at         timestamptz not null,   -- when the money moved (claim time or cash date)
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  confirmed_at    timestamptz,
  confirmed_by    uuid references public.profiles (id) on delete set null,
  rejected_reason text check (length(rejected_reason) <= 200)
);
create index on public.payments (team_id, status);
create index on public.payments (player_id);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  team_id    uuid references public.teams (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  action     text not null,
  entity     text not null,
  entity_id  uuid,
  details    jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (team_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Identity helpers
-- ---------------------------------------------------------------------------
create function public.me() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.profiles where auth_user_id = auth.uid()
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where auth_user_id = auth.uid()), false)
$$;

create function public.is_captain(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teams where id = p_team and captain_id = public.me())
$$;

-- Captain or treasurer: the people who run a team's money.
create function public.is_manager(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.teams
    where id = p_team and public.me() in (captain_id, treasurer_id)
  )
$$;

-- Current or former member.
create function public.is_member(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = p_team and player_id = public.me())
$$;

-- Who may see a player's full payment history across all teams:
-- the player, an admin, or a captain/treasurer of any team the player is
-- (or was) in.
create function public.can_view_player(p_player uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_player = public.me()
      or public.is_admin()
      or exists (
        select 1
        from public.team_members tm
        join public.teams t on t.id = tm.team_id
        where tm.player_id = p_player
          and public.me() in (t.captain_id, t.treasurer_id)
      )
$$;

-- Normalizes "98765 43210", "+91-9876543210" or "09876543210" to 919876543210.
create function public.normalize_phone(p_phone text) returns text
language plpgsql immutable as $$
declare
  v text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if length(v) = 11 and left(v, 1) = '0' then v := substr(v, 2); end if;
  if length(v) = 10 then v := '91' || v; end if;
  if v !~ '^[1-9][0-9]{7,14}$' then
    raise exception 'Enter a valid mobile number' using errcode = '22023';
  end if;
  return v;
end;
$$;

create function public.require_me() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.me();
begin
  if v is null then raise exception 'Please sign in first' using errcode = '42501'; end if;
  return v;
end;
$$;

create function public.deny(p_message text) returns void
language plpgsql as $$
begin
  raise exception '%', p_message using errcode = '42501';
end;
$$;

-- ---------------------------------------------------------------------------
-- Login <-> profile linking
-- Runs when Supabase Auth creates or updates a user. A profile is linked only
-- once the phone (or email, for Google) is confirmed, so nobody can claim
-- someone else's history just by requesting an OTP for their number.
-- ---------------------------------------------------------------------------
create function public.handle_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone     text := nullif(new.phone, '');
  v_confirmed boolean := new.phone_confirmed_at is not null or new.email_confirmed_at is not null;
  v_current   uuid;
  v_claimable uuid;
  v_name      text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    'Player');
begin
  if not v_confirmed then return new; end if;
  if new.phone_confirmed_at is null then v_phone := null; end if;

  select id into v_current from public.profiles where auth_user_id = new.id;
  if v_phone is not null then
    select id into v_claimable from public.profiles
    where phone = v_phone and auth_user_id is null;
  end if;

  if v_current is null then
    if v_claimable is not null then
      -- Claim the profile a captain created for this number.
      update public.profiles
         set auth_user_id = new.id, verified_at = now()
       where id = v_claimable;
    else
      insert into public.profiles (auth_user_id, full_name, phone, verified_at)
      values (new.id, v_name, v_phone, now())
      on conflict (phone) do nothing;
    end if;
    return new;
  end if;

  -- Existing login (e.g. a Google user) has just verified a phone number.
  if v_phone is not null then
    if v_claimable is not null then
      -- Move the login onto the captain-created profile if the current one is
      -- still empty (no teams, no money). Otherwise leave both alone; an admin
      -- can merge them.
      if not exists (select 1 from public.team_members where player_id = v_current)
         and not exists (select 1 from public.payments where player_id = v_current)
         and not exists (select 1 from public.expenses where paid_by = v_current) then
        delete from public.profiles where id = v_current;
        update public.profiles
           set auth_user_id = new.id, verified_at = now()
         where id = v_claimable;
      end if;
    else
      update public.profiles set phone = v_phone
       where id = v_current and (phone is null or phone <> v_phone)
         and not exists (select 1 from public.profiles where phone = v_phone);
    end if;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_change
after insert or update of phone, phone_confirmed_at, email_confirmed_at on auth.users
for each row execute function public.handle_auth_user();

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_row  jsonb := to_jsonb(coalesce(new, old));
  v_team uuid;
begin
  v_team := case tg_table_name
    when 'teams' then (v_row ->> 'id')::uuid
    else (v_row ->> 'team_id')::uuid
  end;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (
    v_team,
    public.me(),
    lower(tg_op),
    tg_table_name,
    coalesce((v_row ->> 'id')::uuid, (v_row ->> 'player_id')::uuid),
    case tg_op
      when 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
      else v_row
    end
  );
  return coalesce(new, old);
end;
$$;

create trigger audit_teams after insert or update on public.teams
  for each row execute function public.audit();
create trigger audit_team_members after insert or update on public.team_members
  for each row execute function public.audit();
create trigger audit_matches after insert or update or delete on public.matches
  for each row execute function public.audit();
create trigger audit_expenses after insert or update or delete on public.expenses
  for each row execute function public.audit();
create trigger audit_payments after insert or update on public.payments
  for each row execute function public.audit();

-- ---------------------------------------------------------------------------
-- Row level security (read access only; writes go through functions)
-- ---------------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.teams              enable row level security;
alter table public.team_members       enable row level security;
alter table public.matches            enable row level security;
alter table public.match_participants enable row level security;
alter table public.expenses           enable row level security;
alter table public.expense_shares     enable row level security;
alter table public.payments           enable row level security;
alter table public.audit_log          enable row level security;

-- Full profile rows (phone, UPI ID): only yourself, admins, and captains or
-- treasurers of a team the player is or was in. Teammates get names via
-- team_roster(); everyone else only sees the public score card.
create policy profiles_read on public.profiles for select to authenticated
  using (public.can_view_player(id));

create policy teams_read on public.teams for select to authenticated
  using (public.is_member(id) or public.is_admin());

create policy team_members_read on public.team_members for select to authenticated
  using (public.is_member(team_id) or public.is_admin());

create policy matches_read on public.matches for select to authenticated
  using (public.is_member(team_id) or public.is_admin());

create policy match_participants_read on public.match_participants for select to authenticated
  using (exists (select 1 from public.matches m where m.id = match_id
                 and (public.is_member(m.team_id) or public.is_admin())));

create policy expenses_read on public.expenses for select to authenticated
  using (public.is_member(team_id) or public.is_admin());

-- Players see only their own shares; captains/treasurers see their team's,
-- plus the full history of anyone who is or was in their team.
create policy expense_shares_read on public.expense_shares for select to authenticated
  using (
    public.can_view_player(player_id)
    or exists (select 1 from public.expenses e where e.id = expense_id and public.is_manager(e.team_id))
  );

create policy payments_read on public.payments for select to authenticated
  using (public.can_view_player(player_id) or public.is_manager(team_id));

create policy audit_read on public.audit_log for select to authenticated
  using (
    public.is_admin()
    or public.is_manager(team_id)
    or (public.is_member(team_id) and entity in ('matches', 'expenses'))
  );

-- Public score card for one player: score and stats only. Never phone, UPI,
-- amounts or teams. Deliberately a single-player lookup, not a list, so
-- nobody can download the whole player directory.
create function public.public_profile(p_player uuid)
returns table (
  id uuid, full_name text, avatar_url text, verified boolean, player_type text, pay_grade text,
  dues_count int, on_time_pct int, avg_days_to_pay numeric, score_updated_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_url, p.verified_at is not null, p.player_type, p.pay_grade,
         p.dues_count, p.on_time_pct, p.avg_days_to_pay, p.score_updated_at
  from public.profiles p
  where p.id = p_player and auth.uid() is not null
$$;

-- Team list for any current or former member. Shows only what teammates
-- need: names, roles and scores. The captain's and treasurer's UPI IDs are
-- shown so people can pay them. Phone numbers and other players' UPI IDs
-- are shown only to the captain and treasurer (for reminders and refunds).
create function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_type text, pay_grade text, dues_count int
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
           p.player_type, p.pay_grade, p.dues_count
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile actions
-- ---------------------------------------------------------------------------
create function public.update_my_profile(
  p_full_name text, p_upi_id text, p_avatar_url text default null, p_player_type text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = nullif(btrim(p_upi_id), ''),
         avatar_url = coalesce(p_avatar_url, avatar_url),
         player_type = coalesce(nullif(p_player_type, ''), player_type)
   where id = public.require_me();
end;
$$;

create function public.accept_history_visibility() returns void
language sql security definer set search_path = public as $$
  update public.profiles set history_consent_at = coalesce(history_consent_at, now())
  where id = public.require_me();
$$;

-- ---------------------------------------------------------------------------
-- Team actions
-- ---------------------------------------------------------------------------
create function public.create_team(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me   uuid := public.require_me();
  v_team uuid;
begin
  insert into public.teams (name, captain_id, created_by) values (btrim(p_name), v_me, v_me)
  returning id into v_team;
  insert into public.team_members (team_id, player_id) values (v_team, v_me);
  return v_team;
end;
$$;

create function public.rename_team(p_team uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can rename the team'); end if;
  update public.teams set name = btrim(p_name) where id = p_team;
end;
$$;

-- Adds a player by phone. Creates an unverified profile if the number is new.
create function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me     uuid := public.require_me();
  v_phone  text := public.normalize_phone(p_phone);
  v_player uuid;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can add players'); end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return v_player;
end;
$$;

-- Captains can correct the name or number of a player who hasn't signed up yet.
create function public.fix_unverified_player(p_player uuid, p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.team_members tm join public.teams t on t.id = tm.team_id
    where tm.player_id = p_player and t.captain_id = public.me()
  ) then
    perform public.deny('Only a captain of this player''s team can edit them');
  end if;
  if exists (select 1 from public.profiles where id = p_player and verified_at is not null) then
    perform public.deny('This player has verified their account; only they can change their details');
  end if;
  update public.profiles
     set full_name = btrim(p_full_name), phone = public.normalize_phone(p_phone)
   where id = p_player;
end;
$$;

create function public.remove_player(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can remove players'); end if;
  if exists (select 1 from public.teams where id = p_team and captain_id = p_player) then
    perform public.deny('Hand over captaincy before leaving the team');
  end if;
  update public.teams set treasurer_id = null where id = p_team and treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where team_id = p_team and player_id = p_player and status = 'active';
  if not found then raise exception 'Player is not an active member of this team'; end if;
end;
$$;

create function public.set_treasurer(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can appoint the treasurer'); end if;
  if p_player is not null and not exists (
    select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active'
  ) then
    raise exception 'The treasurer must be an active member of the team';
  end if;
  update public.teams set treasurer_id = p_player where id = p_team;
end;
$$;

create function public.transfer_captaincy(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can hand over captaincy'); end if;
  if not exists (
    select 1 from public.team_members tm join public.profiles p on p.id = tm.player_id
    where tm.team_id = p_team and tm.player_id = p_player and tm.status = 'active' and p.verified_at is not null
  ) then
    raise exception 'The new captain must be an active member who has signed in at least once';
  end if;
  update public.teams
     set captain_id = p_player,
         treasurer_id = case when treasurer_id = p_player then null else treasurer_id end
   where id = p_team;
end;
$$;

-- ---------------------------------------------------------------------------
-- Match & expense actions (captain or treasurer)
-- ---------------------------------------------------------------------------
create function public.assert_manager_of_match(p_match uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can do this'); end if;
  return v_team;
end;
$$;

-- ---------------------------------------------------------------------------
-- Splitting. compute_split must stay identical to allocate() in
-- src/lib/money/split.ts (supabase/tests/split_parity.mjs checks this).
--   p_sharers: [{"player_id": "...", "mode": "normal"|"fixed"|"waived", "fixed_paise": 30000}]
--   p_absorbers: who takes the rounding difference, in order of preference.
-- ---------------------------------------------------------------------------
create function public.compute_split(p_amount bigint, p_sharers jsonb, p_absorbers uuid[])
returns table (player_id uuid, amount_paise bigint)
language plpgsql immutable set search_path = public as $$
declare
  v_fixed bigint;
  v_n     bigint;
  v_rem   bigint;
  v_per   bigint := 0;
  v_diff  bigint := 0;
  v_abs   text;
begin
  if (select count(*) from jsonb_array_elements(p_sharers) x where x ->> 'mode' = 'fixed'
        and coalesce((x ->> 'fixed_paise')::bigint, -1) < 0) > 0 then
    raise exception 'A reduced fee must be zero or more';
  end if;
  select coalesce(sum((x ->> 'fixed_paise')::bigint) filter (where x ->> 'mode' = 'fixed'), 0),
         count(*) filter (where x ->> 'mode' = 'normal')
    into v_fixed, v_n
  from jsonb_array_elements(p_sharers) x;

  v_rem := p_amount - v_fixed;
  if v_rem < 0 then raise exception 'The reduced fees add up to more than the bill'; end if;
  if v_n = 0 and v_rem > 0 then raise exception 'At least one player has to pay the rest of this bill'; end if;

  if v_n > 0 then
    -- Nearest rupee per head, halves rounding up (integer maths only).
    v_per := ((2 * v_rem + v_n * 100) / (2 * v_n * 100)) * 100;
    if v_rem - v_per * (v_n - 1) < 0 then
      v_per := (v_rem / (v_n * 100)) * 100;
    end if;
    v_diff := v_rem - v_per * v_n;

    select a::text into v_abs
    from unnest(p_absorbers) with ordinality as u(a, ord)
    where a is not null and exists (
      select 1 from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' and x ->> 'player_id' = a::text)
    order by ord limit 1;
    if v_abs is null then
      select x ->> 'player_id' into v_abs from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' order by (x ->> 'player_id') collate "C" limit 1;
    end if;
  end if;

  return query
    select (x ->> 'player_id')::uuid,
           case x ->> 'mode'
             when 'fixed'  then (x ->> 'fixed_paise')::bigint
             when 'waived' then 0::bigint
             else v_per + case when x ->> 'player_id' = v_abs then v_diff else 0 end
           end
    from jsonb_array_elements(p_sharers) x;
end;
$$;

-- Recalculates every share of one expense from its stored inputs: who plays,
-- match waivers, and per-player reductions. Runs automatically whenever any
-- of those change, so shares are always up to date.
create function public.resplit_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e           record;
  v_treasurer uuid;
  v_sharers   jsonb;
begin
  select ex.id, ex.match_id, ex.amount_paise, ex.paid_by, ex.split_type, t.treasurer_id
    into e
  from public.expenses ex join public.teams t on t.id = ex.team_id
  where ex.id = p_expense;
  if e.id is null then raise exception 'Expense not found'; end if;

  if e.split_type = 'all' then
    -- "Everyone" means everyone currently marked as playing.
    delete from public.expense_shares s
     where s.expense_id = p_expense
       and not exists (select 1 from public.match_participants mp
                       where mp.match_id = e.match_id and mp.player_id = s.player_id);
    insert into public.expense_shares (expense_id, player_id)
    select p_expense, mp.player_id from public.match_participants mp where mp.match_id = e.match_id
    on conflict do nothing;
  end if;

  select jsonb_agg(jsonb_build_object(
           'player_id', s.player_id,
           'mode', case
             when s.adjustment = 'fixed'  then 'fixed'
             when s.adjustment = 'waived' then 'waived'
             when s.adjustment = 'none' and mp.waived and e.split_type <> 'single' then 'waived'
             else 'normal' end,
           'fixed_paise', s.fixed_paise))
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.treasurer_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

create function public.resplit_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  for v_id in select id from public.expenses where match_id = p_match order by created_at loop
    perform public.resplit_expense(v_id);
  end loop;
end;
$$;

create function public.set_participants(p_match uuid, p_players uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_team uuid := public.assert_manager_of_match(p_match);
  v_bad  int;
begin
  -- Newly added participants must be active members.
  select count(*) into v_bad from unnest(p_players) as x(pid)
  where not exists (select 1 from public.match_participants where match_id = p_match and player_id = x.pid)
    and not exists (select 1 from public.team_members
                    where team_id = v_team and player_id = x.pid and status = 'active');
  if v_bad > 0 then raise exception 'Only active team members can be added to a match'; end if;

  -- "Everyone" expenses re-split on their own; picked-player expenses need a
  -- deliberate change.
  if exists (
    select 1 from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = p_match and e.split_type <> 'all' and s.player_id <> all (p_players)
  ) then
    raise exception 'Someone you unticked is in an expense split among selected players. Update that expense first.';
  end if;

  delete from public.match_participants where match_id = p_match and player_id <> all (p_players);
  insert into public.match_participants (match_id, player_id)
  select p_match, pid from unnest(p_players) as x(pid)
  on conflict do nothing;
  perform public.resplit_match(p_match);
  update public.matches set updated_at = now() where id = p_match;
end;
$$;

-- Waive (or un-waive) a player's fees for a whole match, e.g. man of the
-- match. Captain or treasurer. Logged.
create function public.set_participant_waiver(p_match uuid, p_player uuid, p_waived boolean, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid := public.assert_manager_of_match(p_match);
begin
  update public.match_participants
     set waived = p_waived, waive_reason = case when p_waived then nullif(btrim(p_reason), '') end
   where match_id = p_match and player_id = p_player;
  if not found then raise exception 'That player is not marked as playing in this match'; end if;
  perform public.resplit_match(p_match);
  update public.matches set updated_at = now() where id = p_match;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (v_team, public.me(), case when p_waived then 'waive' else 'unwaive' end, 'matches', p_match,
          jsonb_build_object('player_id', p_player, 'reason', nullif(btrim(p_reason), '')));
end;
$$;

create function public.create_match(
  p_team uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_match uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can create matches'); end if;
  insert into public.matches (team_id, match_date, opponent, venue, created_by)
  values (p_team, p_match_date, nullif(btrim(p_opponent), ''), nullif(btrim(p_venue), ''), public.me())
  returning id into v_match;
  perform public.set_participants(v_match, coalesce(p_players, '{}'));
  return v_match;
end;
$$;

create function public.update_match(p_match uuid, p_match_date date, p_opponent text, p_venue text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_manager_of_match(p_match);
  update public.matches
     set match_date = p_match_date, opponent = nullif(btrim(p_opponent), ''),
         venue = nullif(btrim(p_venue), ''), updated_at = now()
   where id = p_match;
end;
$$;

create function public.delete_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_manager_of_match(p_match);
  delete from public.matches where id = p_match and status = 'draft';
  if not found then raise exception 'Only draft matches can be deleted'; end if;
end;
$$;

-- Creates or updates an expense. The database works out the shares.
-- p_sharers:
--   "all":      only players with a change need listing (others pay a normal share)
--   "selected": every player sharing it
--   "single":   exactly one player
--   [{"player_id": "...", "adjustment": "none"|"fixed"|"waived"|"charged",
--     "fixed_paise": 30000, "reason": "Short this week"}]
create function public.save_expense(
  p_expense uuid, p_match uuid, p_amount_paise bigint, p_category public.expense_category,
  p_description text, p_paid_by uuid, p_split_type public.split_type, p_sharers jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_team  uuid := public.assert_manager_of_match(p_match);
  v_id    uuid := p_expense;
  v_count int;
  v_parts int;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be more than zero'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and player_id = p_paid_by) then
    raise exception 'The person who paid must be in the team';
  end if;

  create temp table if not exists _sharers (
    player_id uuid, adjustment public.share_adjustment, fixed_paise bigint, reason text
  ) on commit drop;
  delete from _sharers;
  insert into _sharers
    select (x ->> 'player_id')::uuid,
           coalesce(nullif(x ->> 'adjustment', ''), 'none')::public.share_adjustment,
           (x ->> 'fixed_paise')::bigint,
           nullif(btrim(x ->> 'reason'), '')
    from jsonb_array_elements(coalesce(p_sharers, '[]'::jsonb)) as x;

  select count(*), count(distinct player_id) into v_count, v_parts from _sharers;
  if v_count <> v_parts then raise exception 'A player appears twice in this expense'; end if;
  if exists (select 1 from _sharers s where not exists (
    select 1 from public.match_participants where match_id = p_match and player_id = s.player_id)) then
    raise exception 'Only players marked as playing can share an expense';
  end if;
  if p_split_type <> 'all' and v_count = 0 then raise exception 'Pick at least one player for this expense'; end if;
  if p_split_type = 'single' and v_count <> 1 then
    raise exception 'A single-player expense needs exactly one player';
  end if;
  if exists (select 1 from _sharers where adjustment = 'fixed' and (fixed_paise is null or fixed_paise < 0)) then
    raise exception 'A reduced fee must be zero or more';
  end if;

  if v_id is null then
    insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by)
    values (p_match, v_team, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type, public.me())
    returning id into v_id;
  else
    update public.expenses
       set amount_paise = p_amount_paise, category = p_category, description = nullif(btrim(p_description), ''),
           paid_by = p_paid_by, split_type = p_split_type, updated_at = now()
     where id = v_id and match_id = p_match;
    if not found then raise exception 'Expense not found in this match'; end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, player_id, adjustment, fixed_paise, adjustment_reason)
  select v_id, player_id, adjustment,
         case when adjustment = 'fixed' then fixed_paise end,
         case when adjustment <> 'none' then reason end
  from _sharers;
  perform public.resplit_expense(v_id);
  update public.matches set updated_at = now() where id = p_match;

  -- Log reductions and waivers with the reason, so everyone can see who changed what.
  if exists (select 1 from _sharers where adjustment <> 'none') then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    select v_team, public.me(), 'adjust_shares', 'expenses', v_id,
           jsonb_agg(jsonb_build_object('player_id', player_id, 'adjustment', adjustment,
                                        'fixed_paise', fixed_paise, 'reason', reason))
    from _sharers where adjustment <> 'none';
  end if;
  return v_id;
end;
$$;

create function public.delete_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_match uuid;
begin
  select match_id into v_match from public.expenses where id = p_expense;
  if v_match is null then raise exception 'Expense not found'; end if;
  perform public.assert_manager_of_match(v_match);
  delete from public.expenses where id = p_expense;
  update public.matches set updated_at = now() where id = v_match;
end;
$$;

-- Makes dues live and starts the Pay Score clock.
create function public.finalize_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_manager_of_match(p_match);
  if not exists (select 1 from public.expenses where match_id = p_match) then
    raise exception 'Add at least one expense before finalizing';
  end if;
  update public.matches set status = 'finalized', finalized_at = now(), updated_at = now()
   where id = p_match and status = 'draft';
  if not found then raise exception 'This match is already finalized'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment actions
-- ---------------------------------------------------------------------------

-- Player: "I paid" via UPI. Current and former members can pay.
create function public.claim_payment(p_team uuid, p_amount_paise bigint, p_utr text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  insert into public.payments (team_id, player_id, amount_paise, direction, method, utr, status, paid_at, created_by)
  values (p_team, v_me, p_amount_paise, 'in', 'upi', nullif(btrim(p_utr), ''), 'claimed', now(), v_me)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.confirm_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_player uuid;
begin
  select team_id, player_id into v_team, v_player from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can confirm payments');
  end if;
  update public.payments set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me()
   where id = p_payment and status = 'claimed';
  if not found then raise exception 'Only pending payments can be confirmed'; end if;
  perform public.try_complete_deletion(v_player);
end;
$$;

-- Rejects a pending claim, or reverses a confirmed payment entered by mistake.
create function public.reject_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments set status = 'rejected', rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
end;
$$;

create function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_id uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can record payments'); end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me)
  returning id into v_id;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dues
-- Must match src/lib/money/balance.ts:
--   balance = shares (finalized matches) - paid upfront (finalized matches)
--           - confirmed payments in - written off + confirmed reimbursements out
-- Positive: player owes the team.
--
-- Money players pay is collected by the team's collector: the treasurer, or
-- the captain if there's no treasurer. held_paise is the team money that
-- person is holding (confirmed payments in, minus refunds paid out). Their
-- real position is net_paise = balance_paise + held_paise: what they collect
-- first pays them back for anything they fronted, so a collector never has
-- to "pay himself". For everyone else held_paise is 0 and net = balance.
-- Across a team, net positions always add up to zero.
-- ---------------------------------------------------------------------------
create function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off') as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  cash as (
    select team_id,
      sum(case direction when 'in' then amount_paise else -amount_paise end)
        filter (where status = 'confirmed' and method <> 'write_off') as held
    from public.payments group by 1
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           case when p.player_id = coalesce(t.treasurer_id, t.captain_id) then coalesce(c.held, 0) else 0 end::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal
$$;
revoke execute on function public.balances_for(uuid, uuid) from public, anon, authenticated;

-- Captain/treasurer: every member's dues in their team.
create function public.team_dues(p_team uuid)
returns table (
  player_id uuid, full_name text, member_status public.member_status, verified boolean,
  owed_paise bigint, paid_upfront_paise bigint, paid_in_paise bigint, written_off_paise bigint,
  reimbursed_paise bigint, pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can see team dues');
  end if;
  return query
    select b.player_id, pr.full_name, tm.status, pr.verified_at is not null,
           b.owed_paise, b.paid_upfront_paise, b.paid_in_paise, b.written_off_paise, b.reimbursed_paise,
           b.pending_claims_paise, b.balance_paise, b.held_paise, b.net_paise
    from public.balances_for(p_team, null) b
    join public.profiles pr on pr.id = b.player_id
    join public.team_members tm on tm.team_id = b.team_id and tm.player_id = b.player_id
    order by b.net_paise desc, pr.full_name;
end;
$$;

-- A player's dues in every team they are or were in. Defaults to yourself;
-- captains/treasurers of the player's teams and admins can look anyone up.
create function public.player_dues(p_player uuid default null)
returns table (
  team_id uuid, team_name text, member_status public.member_status,
  owed_paise bigint, paid_in_paise bigint, written_off_paise bigint, pending_claims_paise bigint,
  balance_paise bigint, held_paise bigint, net_paise bigint
)
language plpgsql stable security definer set search_path = public as $$
declare v_player uuid := coalesce(p_player, public.require_me());
begin
  if not public.can_view_player(v_player) then perform public.deny('You cannot see this player''s dues'); end if;
  return query
    select b.team_id, t.name, tm.status, b.owed_paise, b.paid_in_paise, b.written_off_paise,
           b.pending_claims_paise, b.balance_paise, b.held_paise, b.net_paise
    from public.balances_for(null, v_player) b
    join public.teams t on t.id = b.team_id
    join public.team_members tm on tm.team_id = b.team_id and tm.player_id = b.player_id
    order by t.name;
end;
$$;

-- A player's match-by-match history across all their teams.
create function public.player_history(p_player uuid default null)
returns table (
  team_id uuid, team_name text, match_id uuid, match_date date, opponent text,
  finalized_at timestamptz, share_paise bigint
)
language plpgsql stable security definer set search_path = public as $$
declare v_player uuid := coalesce(p_player, public.require_me());
begin
  if not public.can_view_player(v_player) then perform public.deny('You cannot see this player''s history'); end if;
  return query
    select m.team_id, t.name, m.id, m.match_date, m.opponent, m.finalized_at, sum(s.amount_paise)::bigint
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    join public.teams t on t.id = m.team_id
    where s.player_id = v_player
    group by m.team_id, t.name, m.id, m.match_date, m.opponent, m.finalized_at
    order by m.match_date desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Account deletion (docs/SECURITY.md section 7)
--  * Owes nothing in any team: personal details are erased straight away.
--  * Still owes money: the request waits, and completes automatically once
--    the dues are paid or the captain writes them off.
-- The row is kept as "Former player" so match totals still add up.
-- The app's server also deletes the login from Supabase Auth afterwards.
-- ---------------------------------------------------------------------------
create function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = p_player and deletion_requested_at is not null and deleted_at is null
  ) then
    return false;
  end if;
  if exists (select 1 from public.balances_for(null, p_player) where balance_paise > 0) then
    return false;
  end if;

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, avatar_url = null,
         auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;
  return true;
end;
$$;

-- Player asks to delete their account. Returns 'deleted' or 'pending'.
create function public.request_account_deletion() returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if exists (select 1 from public.teams where captain_id = v_me) then
    perform public.deny('Hand over captaincy of your teams before deleting your account');
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = v_me;
  return case when public.try_complete_deletion(v_me) then 'deleted' else 'pending' end;
end;
$$;

create function public.cancel_account_deletion() returns void
language sql security definer set search_path = public as $$
  update public.profiles set deletion_requested_at = null
  where id = public.require_me() and deleted_at is null;
$$;

-- Captain cancels what a player owes the team (e.g. he left and won't pay).
-- Kept as a record, never counted as paid for the Pay Score.
create function public.write_off_dues(p_team uuid, p_player uuid, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_balance bigint;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me());
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;

-- Admin: handle a deletion request received by email (e.g. from someone a
-- captain added who never signed up). Same rules as above.
create function public.admin_request_deletion(p_player uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if exists (select 1 from public.teams where captain_id = p_player) then
    raise exception 'This player is a captain; captaincy must be handed over first';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = p_player;
  return case when public.try_complete_deletion(p_player) then 'deleted' else 'pending' end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pay Score inputs (used by the scoring job with the service role)
-- ---------------------------------------------------------------------------
create view public.score_dues as
  select s.player_id, m.team_id, m.id as match_id, m.finalized_at, sum(s.amount_paise)::bigint as amount_paise
  from public.expense_shares s
  join public.expenses e on e.id = s.expense_id
  join public.matches m on m.id = e.match_id and m.status = 'finalized'
  group by s.player_id, m.team_id, m.id, m.finalized_at
  having sum(s.amount_paise) > 0;

create view public.score_credits as
  select e.paid_by as player_id, e.team_id, m.finalized_at as at, e.amount_paise
  from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
  union all
  select player_id, team_id, paid_at,
         case direction when 'in' then amount_paise else -amount_paise end
  from public.payments where status = 'confirmed' and method <> 'write_off';


-- ---------------------------------------------------------------------------
-- Table permissions: signed-in users read (rows filtered by the policies
-- above); nobody writes directly. The scoring job uses the service role.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
grant select on
  public.teams, public.team_members, public.matches, public.match_participants,
  public.expenses, public.expense_shares, public.payments, public.audit_log
to authenticated;
-- Internal columns (login id, admin flag, who created the row) stay hidden.
grant select (id, full_name, phone, upi_id, avatar_url, verified_at, history_consent_at, created_at,
              player_type, pay_grade, dues_count, on_time_pct, avg_days_to_pay, score_updated_at,
              deletion_requested_at, deleted_at)
  on public.profiles to authenticated;
grant select on all tables in schema public to service_role;
grant update (pay_grade, pay_points, dues_count, on_time_pct, avg_days_to_pay, score_updated_at)
  on public.profiles to service_role;

-- ---------------------------------------------------------------------------
-- Function permissions: only signed-in users may call actions; helpers that
-- bypass checks are not callable from the browser.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.balances_for(uuid, uuid) from authenticated;
revoke execute on function public.handle_auth_user() from authenticated;
revoke execute on function public.audit() from authenticated;
revoke execute on function public.try_complete_deletion(uuid) from authenticated;
revoke execute on function public.resplit_expense(uuid) from authenticated;
revoke execute on function public.resplit_match(uuid) from authenticated;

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

-- =============================================================================
-- "In Review" payments and Pay Grade calculation
--  * A player says "I've paid": picks the app (or cash) and, for UPI, enters
--    the 12-digit UTR. The time is locked and the payment is In Review until
--    the captain or treasurer approves it or marks it "Not received".
--  * The same UTR can't be used twice (unless the earlier one was rejected).
--  * "Not received" on a player's own claim leaves a late mark on his grade.
--  * Grades are calculated in the database (mirrors src/lib/money/payScore.ts),
--    from the first match, whenever a payment or finalized match changes, and
--    every night (unpaid dues get later as days pass).
-- =============================================================================

alter table public.payments
  add column pay_app text check (pay_app in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi')),
  add column claimed_by_player boolean not null default false,
  add column not_received boolean not null default false,
  add column rejected_at timestamptz;

-- Old claims (before this migration) were all made by players.
update public.payments set claimed_by_player = true where status = 'claimed' or (created_by = player_id and confirmed_by is distinct from player_id);

create unique index payments_utr_once on public.payments (upper(utr)) where utr is not null and status <> 'rejected';
create index payments_not_received on public.payments (player_id) where not_received;

-- ---------------------------------------------------------------------------
-- Player says "I've paid"
-- ---------------------------------------------------------------------------
drop function public.claim_payment(uuid, bigint, text);

create function public.claim_payment(
  p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text, p_utr text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;

-- Rejects a payment In Review ("Not received"), or reverses a confirmed
-- payment entered by mistake. Only a player's own claim that was never
-- received leaves a late mark.
drop function public.reject_payment(uuid, text);

create function public.reject_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments
     set not_received = (status = 'claimed' and claimed_by_player),
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pay Grade. pay_grade_calc is the pure calculation (tested against the
-- app's TypeScript on thousands of random cases); refresh_pay_grade feeds it
-- one player's data and saves the result.
--   p_dues:    [{team, match, at, amount}]   finalized matches with a share > 0
--   p_credits: [{team, at, amount, review}]  upfront spends, payments in (+),
--                                            refunds (-); review = In Review
--   p_marks:   [at, ...]                     "Not received" times
-- ---------------------------------------------------------------------------
create function public.pay_grade_calc(p_dues jsonb, p_credits jsonb, p_marks jsonb, p_now timestamptz)
returns jsonb
language plpgsql volatile set search_path = public as $$
declare
  r record;
  v_i int := 0;
  v_weighted float8 := 0;
  v_weights float8 := 0;
  v_w float8;
  v_never_late boolean := true;
  v_count int;
  v_paid int;
  v_decided int;
  v_on_time int;
  v_sum_days bigint;
  v_avg float8;
begin
  create temp table if not exists pg_resolved (
    at timestamptz, unpaid boolean, in_review boolean, days int, points float8
  ) on commit drop;
  delete from pg_resolved;

  insert into pg_resolved
  with d as (
    select x->>'team' as team, x->>'match' as match, (x->>'at')::timestamptz as at, (x->>'amount')::bigint as amount
    from jsonb_array_elements(coalesce(p_dues, '[]')) x
    where (x->>'amount')::bigint > 0
  ), dc as (
    select d.*, sum(amount) over (partition by team order by at, match rows unbounded preceding) as cum
    from d
  ), c as (
    select x->>'team' as team, (x->>'at')::timestamptz as at, (x->>'amount')::bigint as amount,
           coalesce((x->>'review')::boolean, false) as review, ord
    from jsonb_array_elements(coalesce(p_credits, '[]')) with ordinality as t(x, ord)
  ), tl as (
    select team, at, review,
           sum(amount) over (partition by team order by at, ord rows unbounded preceding) as total_all,
           sum(case when review then 0 else amount end) over (partition by team order by at, ord rows unbounded preceding) as total_ok
    from c
  ), res as (
    select dc.at as due_at,
           (select min(tl.at) from tl where tl.team = dc.team and not tl.review and tl.total_ok >= dc.cum) as covered,
           exists (select 1 from tl where tl.team = dc.team and tl.total_all >= dc.cum) as any_cover
    from dc
  ), res2 as (
    select due_at,
           case when covered is null then null else greatest(covered, due_at) end as paid_at,
           covered is null and any_cover as in_review
    from res
  )
  select due_at, paid_at is null, in_review,
         greatest(0, floor(extract(epoch from (coalesce(paid_at, p_now) - due_at)) / 86400))::int,
         0
  from res2;

  update pg_resolved set points = case
    when days <= 1 then 1 when days <= 3 then 0.85 when days <= 7 then 0.65
    when days <= 14 then 0.35 when days <= 30 then 0.1 else 0 end;

  select count(*), count(*) filter (where not unpaid),
         count(*) filter (where not unpaid or days > 3),
         count(*) filter (where not unpaid and days <= 3),
         coalesce(sum(days) filter (where not unpaid), 0)
    into v_count, v_paid, v_decided, v_on_time, v_sum_days
  from pg_resolved where not in_review;

  if v_count < 1 then
    return jsonb_build_object('grade', null, 'points', null, 'dues_count', v_count,
      'on_time_pct', case when v_decided > 0 then floor(100.0 * v_on_time / v_decided + 0.5)::int end,
      'avg_days', case when v_paid > 0 then floor(10.0 * v_sum_days / v_paid + 0.5) / 10 end);
  end if;

  for r in
    select * from (
      select at, unpaid, days > 3 as late, points from pg_resolved where not in_review
      union all
      select m::text::timestamptz, false, true, 0::float8
      from jsonb_array_elements_text(coalesce(p_marks, '[]')) m
    ) items
    order by at desc
  loop
    if v_i >= 20 and not r.unpaid then
      v_i := v_i + 1;
      continue;
    end if;
    if r.late then v_never_late := false; end if;
    v_w := case when r.unpaid then 1 else power(0.9::float8, v_i) end;
    v_weighted := v_weighted + v_w * r.points;
    v_weights := v_weights + v_w;
    v_i := v_i + 1;
  end loop;

  v_avg := v_weighted / v_weights;
  return jsonb_build_object(
    'grade', case when v_never_late then 'A+' when v_avg >= 0.8 then 'A' when v_avg >= 0.6 then 'B'
                  when v_avg >= 0.4 then 'C' when v_avg >= 0.2 then 'D' else 'E' end,
    'points', floor(100 * v_avg + 0.5)::int,
    'dues_count', v_count,
    'on_time_pct', case when v_decided > 0 then floor(100.0 * v_on_time / v_decided + 0.5)::int end,
    'avg_days', case when v_paid > 0 then floor(10.0 * v_sum_days / v_paid + 0.5) / 10 end);
end;
$$;

create function public.refresh_pay_grade(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_player is null then return; end if;
  v := public.pay_grade_calc(
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at, 'amount', amount_paise)), '[]')
       from public.score_dues where player_id = p_player),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player
         union all
         select team_id, paid_at, case direction when 'in' then amount_paise else -amount_paise end, status = 'claimed'
         from public.payments
         where player_id = p_player and status in ('confirmed', 'claimed') and method <> 'write_off'
       ) c),
    (select coalesce(jsonb_agg(rejected_at order by rejected_at), '[]')
       from public.payments where player_id = p_player and not_received),
    now());
  update public.profiles
     set pay_grade = v->>'grade',
         pay_points = (v->>'points')::int,
         dues_count = (v->>'dues_count')::int,
         on_time_pct = (v->>'on_time_pct')::int,
         avg_days_to_pay = (v->>'avg_days')::numeric,
         score_updated_at = now()
   where id = p_player;
end;
$$;

create function public.refresh_all_pay_grades() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select distinct player_id from public.score_dues
           union select distinct player_id from public.payments where not_received
  loop
    perform public.refresh_pay_grade(r.player_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Recalculate whenever something that feeds the grade changes.
create function public.pay_grade_on_payment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_pay_grade(coalesce(new.player_id, old.player_id));
  return null;
end;
$$;

create function public.pay_grade_on_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.finalized_at is not distinct from old.finalized_at then
    return null;
  end if;
  for r in
    select s.player_id from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = coalesce(new.id, old.id)
    union
    select e.paid_by from public.expenses e where e.match_id = coalesce(new.id, old.id)
  loop
    perform public.refresh_pay_grade(r.player_id);
  end loop;
  return null;
end;
$$;

-- Shares or upfront spends edited on an already finalized match.
create function public.pay_grade_on_share() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_finalized boolean;
begin
  select m.status = 'finalized' into v_finalized
  from public.expenses e join public.matches m on m.id = e.match_id
  where e.id = coalesce(new.expense_id, old.expense_id);
  if v_finalized then perform public.refresh_pay_grade(coalesce(new.player_id, old.player_id)); end if;
  return null;
end;
$$;

create function public.pay_grade_on_expense() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_finalized boolean;
begin
  select status = 'finalized' into v_finalized from public.matches where id = coalesce(new.match_id, old.match_id);
  if v_finalized then
    perform public.refresh_pay_grade(old.paid_by);
    if tg_op <> 'DELETE' and new.paid_by is distinct from old.paid_by then perform public.refresh_pay_grade(new.paid_by); end if;
    if tg_op = 'INSERT' then perform public.refresh_pay_grade(new.paid_by); end if;
  end if;
  return null;
end;
$$;

create trigger pay_grade_payments after insert or update or delete on public.payments
  for each row execute function public.pay_grade_on_payment();
create trigger pay_grade_matches after update or delete on public.matches
  for each row execute function public.pay_grade_on_match();
create trigger pay_grade_shares after insert or update or delete on public.expense_shares
  for each row execute function public.pay_grade_on_share();
create trigger pay_grade_expenses after insert or update or delete on public.expenses
  for each row execute function public.pay_grade_on_expense();

-- Permissions: players call claim/reject through the app; the grade helpers
-- are internal only.
revoke execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text) from public, anon;
revoke execute on function public.reject_payment(uuid, text) from public, anon;
grant execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text) to authenticated;
grant execute on function public.reject_payment(uuid, text) to authenticated;
revoke execute on function public.pay_grade_calc(jsonb, jsonb, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.refresh_pay_grade(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_all_pay_grades() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_payment() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_match() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_share() from public, anon, authenticated;
revoke execute on function public.pay_grade_on_expense() from public, anon, authenticated;
grant select (pay_app, claimed_by_player, not_received, rejected_at) on public.payments to authenticated;

-- Nightly refresh at 03:00 India time (21:30 UTC), using Supabase's pg_cron.
-- If pg_cron isn't available the rest still works; grades then refresh only
-- when payments or matches change.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-pay-grades';
  perform cron.schedule('cricsplit-pay-grades', '30 21 * * *', 'select public.refresh_all_pay_grades()');
exception when others then
  raise notice 'Nightly grade refresh not scheduled (pg_cron unavailable): %', sqlerrm;
end $$;

-- Work out everyone's grade now.
select public.refresh_all_pay_grades();

-- =============================================================================
-- Admin tools (only profiles with is_admin = true)
--  * admin_teams: every team at a glance
--  * admin_find_players / admin_possible_duplicates: look players up
--  * admin_set_captain, admin_rename_team, admin_fix_player: fix mistakes
--  * admin_merge_players: fold a duplicate account into the real one
--  * admin_refresh_grades: recalculate every Pay Grade now
-- Every change is written to the audit log.
-- =============================================================================

create function public.admin_log(p_team uuid, p_action text, p_entity text, p_entity_id uuid, p_details jsonb)
returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (p_team, public.me(), p_action, p_entity, p_entity_id, p_details);
$$;

create function public.admin_teams()
returns table (
  team_id uuid, name text, logo_url text, created_at timestamptz,
  captain_id uuid, captain_name text, treasurer_name text,
  players int, unregistered int, matches int, finalized int,
  outstanding_paise bigint, in_review int
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at,
           t.captain_id, c.full_name, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed')
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    order by t.name;
end;
$$;

create function public.admin_find_players(p_query text)
returns table (
  player_id uuid, full_name text, phone text, verified boolean, login text,
  avatar_url text, pay_grade text, teams text, created_at timestamptz, deleted boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(v_q, '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if length(v_q) < 2 then return; end if;
  return query
    select p.id, p.full_name, p.phone, p.verified_at is not null,
           case when p.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone'
                else 'google' end,
           p.avatar_url, p.pay_grade,
           (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = p.id),
           p.created_at, p.deleted_at is not null
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
    where p.full_name ilike '%' || v_q || '%'
       or (length(v_digits) >= 4 and p.phone like '%' || v_digits || '%')
       or p.id::text = v_q
    order by p.full_name
    limit 25;
end;
$$;

-- Players who share a name (ignoring case and spaces): likely duplicates.
create function public.admin_possible_duplicates()
returns table (group_name text, player_id uuid, full_name text, phone text, verified boolean, login text, teams text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    with live as (
      select p.*, lower(regexp_replace(btrim(p.full_name), '\s+', ' ', 'g')) as key
      from public.profiles p where p.deleted_at is null
    ), dup as (select key from live group by key having count(*) > 1)
    select l.key, l.id, l.full_name, l.phone, l.verified_at is not null,
           case when l.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone' else 'google' end,
           (select string_agg(t.name, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = l.id)
    from live l join dup d on d.key = l.key
    left join auth.users u on u.id = l.auth_user_id
    order by l.key, l.created_at;
end;
$$;

create function public.admin_set_captain(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_old uuid;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active') then
    raise exception 'The new captain must be an active member of the team';
  end if;
  select captain_id into v_old from public.teams where id = p_team;
  update public.teams
     set captain_id = p_player,
         treasurer_id = case when treasurer_id = p_player then null else treasurer_id end
   where id = p_team;
  perform public.admin_log(p_team, 'admin_set_captain', 'team', p_team, jsonb_build_object('from', v_old, 'to', p_player));
end;
$$;

create function public.admin_rename_team(p_team uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Team names are 1 to 60 characters'; end if;
  update public.teams set name = btrim(p_name) where id = p_team;
  if not found then raise exception 'Team not found'; end if;
  perform public.admin_log(p_team, 'admin_rename_team', 'team', p_team, jsonb_build_object('name', btrim(p_name)));
end;
$$;

-- Fix a name, or the number of a player who hasn't registered yet (a
-- registered player's number is tied to his login and can't be changed here).
create function public.admin_fix_player(p_player uuid, p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v public.profiles;
  v_phone text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into v from public.profiles where id = p_player;
  if not found then raise exception 'Player not found'; end if;
  if length(btrim(coalesce(p_full_name, ''))) not between 1 and 80 then raise exception 'Names are 1 to 80 characters'; end if;
  v_phone := case when nullif(btrim(coalesce(p_phone, '')), '') is null then v.phone else public.normalize_phone(p_phone) end;
  if v_phone is distinct from v.phone then
    if v.auth_user_id is not null then
      raise exception 'This player has registered; only he can change his number';
    end if;
    if exists (select 1 from public.profiles where phone = v_phone and id <> p_player) then
      raise exception 'Another player already has this number. Merge the two instead';
    end if;
  end if;
  update public.profiles set full_name = btrim(p_full_name), phone = v_phone where id = p_player;
  perform public.admin_log(null, 'admin_fix_player', 'profile', p_player,
    jsonb_build_object('name', btrim(p_full_name), 'phone_changed', v_phone is distinct from v.phone));
end;
$$;

-- Fold p_remove into p_keep: teams, matches, shares, spends, payments and
-- history all move to p_keep, then p_remove is deleted. Refuses when it
-- can't be done cleanly.
create function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_keep is null or p_remove is null or p_keep = p_remove then raise exception 'Pick two different players'; end if;
  select * into k from public.profiles where id = p_keep for update;
  if not found then raise exception 'Player to keep not found'; end if;
  select * into r from public.profiles where id = p_remove for update;
  if not found then raise exception 'Player to merge not found'; end if;
  if k.auth_user_id is not null and r.auth_user_id is not null then
    raise exception 'Both accounts have their own login. Delete the unused login in Supabase (Authentication, Users) first, then merge';
  end if;
  if r.is_admin and not k.is_admin then raise exception 'Keep the admin account, not the other one'; end if;

  select coalesce(mt.opponent, 'a match') || ' on ' || to_char(mt.match_date, 'DD Mon YYYY') into v_clash
  from public.match_participants a
  join public.match_participants b on b.match_id = a.match_id and b.player_id = p_remove
  join public.matches mt on mt.id = a.match_id
  where a.player_id = p_keep limit 1;
  if v_clash is null then
    select 'an expense in ' || coalesce(mt.opponent, 'a match') into v_clash
    from public.expense_shares a
    join public.expense_shares b on b.expense_id = a.expense_id and b.player_id = p_remove
    join public.expenses e on e.id = a.expense_id join public.matches mt on mt.id = e.match_id
    where a.player_id = p_keep limit 1;
  end if;
  if v_clash is not null then
    raise exception 'Both accounts are in %. Remove one of them from it first', v_clash;
  end if;

  -- Team memberships: keep the better status where both are members.
  for m in select * from public.team_members where player_id = p_remove loop
    if exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_keep) then
      if m.status = 'active' then
        update public.team_members set status = 'active', left_at = null
         where team_id = m.team_id and player_id = p_keep;
      end if;
      delete from public.team_members where team_id = m.team_id and player_id = p_remove;
    else
      update public.team_members set player_id = p_keep where team_id = m.team_id and player_id = p_remove;
    end if;
  end loop;

  update public.match_participants set player_id = p_keep where player_id = p_remove;
  update public.expense_shares set player_id = p_keep where player_id = p_remove;
  update public.expenses set paid_by = p_keep where paid_by = p_remove;
  update public.expenses set created_by = p_keep where created_by = p_remove;
  update public.payments set player_id = p_keep where player_id = p_remove;
  update public.payments set created_by = p_keep where created_by = p_remove;
  update public.payments set confirmed_by = p_keep where confirmed_by = p_remove;
  update public.teams set captain_id = p_keep where captain_id = p_remove;
  update public.teams set treasurer_id = p_keep where treasurer_id = p_remove;
  update public.teams set treasurer_id = null where captain_id = p_keep and treasurer_id = p_keep;
  update public.teams set created_by = p_keep where created_by = p_remove;
  update public.matches set created_by = p_keep where created_by = p_remove;
  update public.profiles set created_by = p_keep where created_by = p_remove;
  update public.audit_log set actor_id = p_keep where actor_id = p_remove;

  -- Login, number and details: the kept account keeps its own, and takes the
  -- other's where it has none.
  update public.profiles set auth_user_id = null, phone = null where id = p_remove;
  update public.profiles
     set auth_user_id = coalesce(k.auth_user_id, r.auth_user_id),
         phone = coalesce(k.phone, r.phone),
         verified_at = coalesce(k.verified_at, r.verified_at),
         history_consent_at = coalesce(k.history_consent_at, r.history_consent_at),
         upi_id = coalesce(k.upi_id, r.upi_id),
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, 'admin_merge_players', 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
end;
$$;

create function public.admin_refresh_grades() returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return public.refresh_all_pay_grades();
end;
$$;

revoke execute on function public.admin_log(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_teams() from public, anon;
revoke execute on function public.admin_find_players(text) from public, anon;
revoke execute on function public.admin_possible_duplicates() from public, anon;
revoke execute on function public.admin_set_captain(uuid, uuid) from public, anon;
revoke execute on function public.admin_rename_team(uuid, text) from public, anon;
revoke execute on function public.admin_fix_player(uuid, text, text) from public, anon;
revoke execute on function public.admin_merge_players(uuid, uuid) from public, anon;
revoke execute on function public.admin_refresh_grades() from public, anon;
grant execute on function public.admin_teams() to authenticated;
grant execute on function public.admin_find_players(text) to authenticated;
grant execute on function public.admin_possible_duplicates() to authenticated;
grant execute on function public.admin_set_captain(uuid, uuid) to authenticated;
grant execute on function public.admin_rename_team(uuid, text) to authenticated;
grant execute on function public.admin_fix_player(uuid, text, text) to authenticated;
grant execute on function public.admin_merge_players(uuid, uuid) to authenticated;
grant execute on function public.admin_refresh_grades() to authenticated;

-- =============================================================================
-- Privacy: encrypted UPI IDs, masked UPI IDs and phone numbers
--  * UPI IDs are encrypted in the database (pgcrypto) with a key kept in
--    Supabase Vault. profiles.upi_id now holds only a masked version,
--    e.g. "am••••@okhdfc", which is what everyone sees, admin included.
--  * The real UPI ID is handed out only when it's needed to pay:
--    upi_for_payment() gives the collector's ID to his team's players, and
--    a player's ID to his team's collector (to pay him back). A player can
--    read his own via my_private_details().
--  * Phone numbers can no longer be read straight from the profiles table.
--    Captains/treasurers still get their own players' numbers through
--    team_roster() (the app shows them masked and uses them only inside
--    WhatsApp links). The admin sees masked numbers only.
--
-- Payments:
--  * reject_payment() takes a reason: reversing an approved payment can be
--    "money never arrived" (late mark) or "my mistake" (no mark).
--  * restore_payment() undoes a "Not received" or a reversal within 7 days,
--    back to Paid at the player's original locked time.
--  * The admin can do both for any team.
--
-- Admin duplicates: same name only counts when at least one of the accounts
-- is "loose" (never registered, or no mobile number).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cricsplit_upi_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cricsplit_upi_key',
      'Encrypts CricSplit players'' UPI IDs. Never share or delete.');
  end if;
end $$;

create function public.upi_key() returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_upi_key'
$$;

-- "amandeep@okhdfc" -> "am••••@okhdfc"
create function public.mask_upi(p text) returns text
language sql immutable as $$
  select case when p is null then null
    else left(split_part(p, '@', 1), case when length(split_part(p, '@', 1)) > 3 then 2 else 1 end)
         || '••••@' || split_part(p, '@', 2) end
$$;

-- "919876543210" -> "+91 ••••• •3210"
create function public.mask_phone(p text) returns text
language sql immutable as $$
  select case when p is null then null
    else '+' || left(p, length(p) - 10) || ' ••••• •' || right(p, 4) end
$$;

alter table public.profiles add column upi_enc bytea;
alter table public.profiles drop constraint profiles_upi_id_check;
update public.profiles
   set upi_enc = extensions.pgp_sym_encrypt(upi_id, public.upi_key()),
       upi_id = public.mask_upi(upi_id)
 where upi_id is not null and upi_enc is null;
alter table public.profiles add constraint profiles_upi_masked
  check ((upi_id is null) = (upi_enc is null) and (upi_id is null or upi_id like '%••••@%'));

-- Clearing the masked ID (e.g. when an account is erased) clears the real one.
create function public.profiles_upi_follow() returns trigger
language plpgsql as $$
begin
  if new.upi_id is null then new.upi_enc := null; end if;
  return new;
end;
$$;
create trigger profiles_upi_follow before insert or update on public.profiles
  for each row execute function public.profiles_upi_follow();

create function public.decrypt_upi(p bytea) returns text
language sql stable security definer set search_path = public as $$
  select case when p is null then null else extensions.pgp_sym_decrypt(p, public.upi_key()) end
$$;

create or replace function public.update_my_profile(
  p_full_name text, p_upi_id text, p_player_types text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_upi text := nullif(btrim(coalesce(p_upi_id, '')), '');
begin
  if v_upi is not null and v_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$' then
    raise exception 'That UPI ID doesn''t look right. It should look like name@okaxis';
  end if;
  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = public.mask_upi(v_upi),
         upi_enc = case when v_upi is null then null else extensions.pgp_sym_encrypt(v_upi, public.upi_key()) end,
         player_types = case
           when p_player_types is null then player_types
           else (select coalesce(array_agg(distinct t order by t), '{}') from unnest(p_player_types) t)
         end
   where id = public.require_me();
end;
$$;

-- The signed-in player's own number and real UPI ID (for his Profile page).
create function public.my_private_details() returns table (phone text, upi_id text)
language sql stable security definer set search_path = public as $$
  select p.phone, public.decrypt_upi(p.upi_enc) from public.profiles p where p.id = public.me()
$$;

-- The real UPI ID, only when it's needed to pay:
--   * the team's collector's ID, for anyone who is or was in that team
--   * any team member's ID, for that team's collector (to pay them back)
--   * your own
create function public.upi_for_payment(p_team uuid, p_player uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_collector uuid;
begin
  if v_me is null then return null; end if;
  select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = p_team;
  if v_collector is null then return null; end if;
  if p_player = v_me
     or (p_player = v_collector and exists (select 1 from public.team_members where team_id = p_team and player_id = v_me))
     or (v_me = v_collector and exists (select 1 from public.team_members where team_id = p_team and player_id = p_player)) then
    return (select public.decrypt_upi(upi_enc) from public.profiles where id = p_player);
  end if;
  return null;
end;
$$;

-- Same as before, except the admin (unless he runs the team) gets masked
-- numbers. upi_id is the masked version for everyone.
create or replace function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int
)
language plpgsql stable security definer set search_path = public as $$
declare v_manager boolean := public.is_manager(p_team);
begin
  if not (public.is_member(p_team) or public.is_admin()) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or public.is_admin() or p.id in (t.captain_id, t.treasurer_id) or p.id = public.me()
                then p.upi_id end,
           case when v_manager or p.id = public.me() then p.phone
                when public.is_admin() then public.mask_phone(p.phone) end,
           p.player_types, p.pay_grade, p.dues_count
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;

-- Phone numbers aren't readable straight from the table any more.
revoke select (phone) on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- Admin: masked numbers, smarter duplicates, merge keeps UPI encrypted
-- ---------------------------------------------------------------------------
create or replace function public.admin_find_players(p_query text)
returns table (
  player_id uuid, full_name text, phone text, verified boolean, login text,
  avatar_url text, pay_grade text, teams text, created_at timestamptz, deleted boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_digits text := regexp_replace(v_q, '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if length(v_q) < 2 then return; end if;
  return query
    select p.id, p.full_name, public.mask_phone(p.phone), p.verified_at is not null,
           case when p.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone'
                else 'google' end,
           p.avatar_url, p.pay_grade,
           (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = p.id),
           p.created_at, p.deleted_at is not null
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
    where p.full_name ilike '%' || v_q || '%'
       or (length(v_digits) >= 4 and p.phone like '%' || v_digits || '%')
       or p.id::text = v_q
    order by p.full_name
    limit 25;
end;
$$;

-- Same name AND at least one "loose" account (never registered, or no
-- number). Two registered players with their own numbers are never flagged.
create or replace function public.admin_possible_duplicates()
returns table (group_name text, player_id uuid, full_name text, phone text, verified boolean, login text, teams text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    with live as (
      select p.*, lower(regexp_replace(btrim(p.full_name), '\s+', ' ', 'g')) as key,
             (p.auth_user_id is null or p.phone is null) as loose
      from public.profiles p where p.deleted_at is null
    ), dup as (
      select key from live group by key having count(*) > 1 and bool_or(loose)
    )
    select l.key, l.id, l.full_name, public.mask_phone(l.phone), l.verified_at is not null,
           case when l.auth_user_id is null then 'none'
                when u.phone is not null and u.phone <> '' then 'phone' else 'google' end,
           (select string_agg(t.name, ', ' order by t.name)
              from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = l.id)
    from live l join dup d on d.key = l.key
    left join auth.users u on u.id = l.auth_user_id
    order by l.key, l.created_at;
end;
$$;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_keep is null or p_remove is null or p_keep = p_remove then raise exception 'Pick two different players'; end if;
  select * into k from public.profiles where id = p_keep for update;
  if not found then raise exception 'Player to keep not found'; end if;
  select * into r from public.profiles where id = p_remove for update;
  if not found then raise exception 'Player to merge not found'; end if;
  if k.auth_user_id is not null and r.auth_user_id is not null then
    raise exception 'Both accounts have their own login. Delete the unused login in Supabase (Authentication, Users) first, then merge';
  end if;
  if r.is_admin and not k.is_admin then raise exception 'Keep the admin account, not the other one'; end if;

  select coalesce(mt.opponent, 'a match') || ' on ' || to_char(mt.match_date, 'DD Mon YYYY') into v_clash
  from public.match_participants a
  join public.match_participants b on b.match_id = a.match_id and b.player_id = p_remove
  join public.matches mt on mt.id = a.match_id
  where a.player_id = p_keep limit 1;
  if v_clash is null then
    select 'an expense in ' || coalesce(mt.opponent, 'a match') into v_clash
    from public.expense_shares a
    join public.expense_shares b on b.expense_id = a.expense_id and b.player_id = p_remove
    join public.expenses e on e.id = a.expense_id join public.matches mt on mt.id = e.match_id
    where a.player_id = p_keep limit 1;
  end if;
  if v_clash is not null then
    raise exception 'Both accounts are in %. Remove one of them from it first', v_clash;
  end if;

  -- Team memberships: keep the better status where both are members.
  for m in select * from public.team_members where player_id = p_remove loop
    if exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_keep) then
      if m.status = 'active' then
        update public.team_members set status = 'active', left_at = null
         where team_id = m.team_id and player_id = p_keep;
      end if;
      delete from public.team_members where team_id = m.team_id and player_id = p_remove;
    else
      update public.team_members set player_id = p_keep where team_id = m.team_id and player_id = p_remove;
    end if;
  end loop;

  update public.match_participants set player_id = p_keep where player_id = p_remove;
  update public.expense_shares set player_id = p_keep where player_id = p_remove;
  update public.expenses set paid_by = p_keep where paid_by = p_remove;
  update public.expenses set created_by = p_keep where created_by = p_remove;
  update public.payments set player_id = p_keep where player_id = p_remove;
  update public.payments set created_by = p_keep where created_by = p_remove;
  update public.payments set confirmed_by = p_keep where confirmed_by = p_remove;
  update public.teams set captain_id = p_keep where captain_id = p_remove;
  update public.teams set treasurer_id = p_keep where treasurer_id = p_remove;
  update public.teams set treasurer_id = null where captain_id = p_keep and treasurer_id = p_keep;
  update public.teams set created_by = p_keep where created_by = p_remove;
  update public.matches set created_by = p_keep where created_by = p_remove;
  update public.profiles set created_by = p_keep where created_by = p_remove;
  update public.audit_log set actor_id = p_keep where actor_id = p_remove;

  -- Login, number and details: the kept account keeps its own, and takes the
  -- other's where it has none.
  update public.profiles set auth_user_id = null, phone = null where id = p_remove;
  update public.profiles
     set auth_user_id = coalesce(k.auth_user_id, r.auth_user_id),
         phone = coalesce(k.phone, r.phone),
         verified_at = coalesce(k.verified_at, r.verified_at),
         history_consent_at = coalesce(k.history_consent_at, r.history_consent_at),
         upi_id = case when k.upi_id is null then r.upi_id else k.upi_id end,
         upi_enc = case when k.upi_id is null then r.upi_enc else k.upi_enc end,
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, 'admin_merge_players', 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
end;
$$;


-- ---------------------------------------------------------------------------
-- Payments: reverse with a reason, and undo within 7 days
-- ---------------------------------------------------------------------------
drop function public.reject_payment(uuid, text);

-- "Not received" on a payment In Review always leaves a late mark.
-- Reversing an approved payment leaves one only if the money never arrived
-- and it was the player's own submission.
create function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not (public.is_manager(v_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- Undo a "Not received" or a reversal made by mistake, within 7 days: the
-- payment counts as Paid again at the time the player originally locked in,
-- and any late mark from it is removed.
create function public.restore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can undo this');
  end if;
  if v.status <> 'rejected' then raise exception 'Only a rejected or reversed payment can be undone'; end if;
  if v.rejected_at is null or v.rejected_at < now() - interval '7 days' then
    raise exception 'This can only be undone within 7 days';
  end if;
  begin
    update public.payments
       set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
           not_received = false, rejected_at = null,
           rejected_reason = null
     where id = p_payment;
  exception when unique_violation then
    raise exception 'The player has already submitted this UPI reference again. Approve that one instead';
  end;
end;
$$;

revoke execute on function public.upi_key() from public, anon, authenticated;
revoke execute on function public.decrypt_upi(bytea) from public, anon, authenticated;
revoke execute on function public.profiles_upi_follow() from public, anon, authenticated;
revoke execute on function public.my_private_details() from public, anon;
revoke execute on function public.upi_for_payment(uuid, uuid) from public, anon;
revoke execute on function public.reject_payment(uuid, text, boolean) from public, anon;
revoke execute on function public.restore_payment(uuid) from public, anon;
grant execute on function public.my_private_details() to authenticated;
grant execute on function public.upi_for_payment(uuid, uuid) to authenticated;
grant execute on function public.reject_payment(uuid, text, boolean) to authenticated;
grant execute on function public.restore_payment(uuid) to authenticated;
grant execute on function public.mask_upi(text) to authenticated;
grant execute on function public.mask_phone(text) to authenticated;

-- =============================================================================
-- Supabase refuses DELETE or UPDATE without a WHERE clause in requests from
-- the app ("DELETE requires a WHERE clause"), even inside functions. Three
-- statements did that: clearing the temporary list in save_expense (Add a
-- cost) and two in pay_grade_calc (the Form calculation). Same functions,
-- with an explicit "where true".
--
-- Also: when a bill doesn't divide exactly, the leftover rupee or two now goes
-- to the captain (was the treasurer), else whoever paid the bill. Draft
-- matches are re-split now; finalized ones keep their amounts.
-- =============================================================================

create or replace function public.save_expense(
  p_expense uuid, p_match uuid, p_amount_paise bigint, p_category public.expense_category,
  p_description text, p_paid_by uuid, p_split_type public.split_type, p_sharers jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_team  uuid := public.assert_manager_of_match(p_match);
  v_id    uuid := p_expense;
  v_count int;
  v_parts int;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be more than zero'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and player_id = p_paid_by) then
    raise exception 'The person who paid must be in the team';
  end if;

  create temp table if not exists _sharers (
    player_id uuid, adjustment public.share_adjustment, fixed_paise bigint, reason text
  ) on commit drop;
  delete from _sharers where true;
  insert into _sharers
    select (x ->> 'player_id')::uuid,
           coalesce(nullif(x ->> 'adjustment', ''), 'none')::public.share_adjustment,
           (x ->> 'fixed_paise')::bigint,
           nullif(btrim(x ->> 'reason'), '')
    from jsonb_array_elements(coalesce(p_sharers, '[]'::jsonb)) as x;

  select count(*), count(distinct player_id) into v_count, v_parts from _sharers;
  if v_count <> v_parts then raise exception 'A player appears twice in this expense'; end if;
  if exists (select 1 from _sharers s where not exists (
    select 1 from public.match_participants where match_id = p_match and player_id = s.player_id)) then
    raise exception 'Only players marked as playing can share an expense';
  end if;
  if p_split_type <> 'all' and v_count = 0 then raise exception 'Pick at least one player for this expense'; end if;
  if p_split_type = 'single' and v_count <> 1 then
    raise exception 'A single-player expense needs exactly one player';
  end if;
  if exists (select 1 from _sharers where adjustment = 'fixed' and (fixed_paise is null or fixed_paise < 0)) then
    raise exception 'A reduced fee must be zero or more';
  end if;

  if v_id is null then
    insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by)
    values (p_match, v_team, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type, public.me())
    returning id into v_id;
  else
    update public.expenses
       set amount_paise = p_amount_paise, category = p_category, description = nullif(btrim(p_description), ''),
           paid_by = p_paid_by, split_type = p_split_type, updated_at = now()
     where id = v_id and match_id = p_match;
    if not found then raise exception 'Expense not found in this match'; end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, player_id, adjustment, fixed_paise, adjustment_reason)
  select v_id, player_id, adjustment,
         case when adjustment = 'fixed' then fixed_paise end,
         case when adjustment <> 'none' then reason end
  from _sharers;
  perform public.resplit_expense(v_id);
  update public.matches set updated_at = now() where id = p_match;

  -- Log reductions and waivers with the reason, so everyone can see who changed what.
  if exists (select 1 from _sharers where adjustment <> 'none') then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    select v_team, public.me(), 'adjust_shares', 'expenses', v_id,
           jsonb_agg(jsonb_build_object('player_id', player_id, 'adjustment', adjustment,
                                        'fixed_paise', fixed_paise, 'reason', reason))
    from _sharers where adjustment <> 'none';
  end if;
  return v_id;
end;
$$;

create or replace function public.pay_grade_calc(p_dues jsonb, p_credits jsonb, p_marks jsonb, p_now timestamptz)
returns jsonb
language plpgsql volatile set search_path = public as $$
declare
  r record;
  v_i int := 0;
  v_weighted float8 := 0;
  v_weights float8 := 0;
  v_w float8;
  v_never_late boolean := true;
  v_count int;
  v_paid int;
  v_decided int;
  v_on_time int;
  v_sum_days bigint;
  v_avg float8;
begin
  create temp table if not exists pg_resolved (
    at timestamptz, unpaid boolean, in_review boolean, days int, points float8
  ) on commit drop;
  delete from pg_resolved where true;

  insert into pg_resolved
  with d as (
    select x->>'team' as team, x->>'match' as match, (x->>'at')::timestamptz as at, (x->>'amount')::bigint as amount
    from jsonb_array_elements(coalesce(p_dues, '[]')) x
    where (x->>'amount')::bigint > 0
  ), dc as (
    select d.*, sum(amount) over (partition by team order by at, match rows unbounded preceding) as cum
    from d
  ), c as (
    select x->>'team' as team, (x->>'at')::timestamptz as at, (x->>'amount')::bigint as amount,
           coalesce((x->>'review')::boolean, false) as review, ord
    from jsonb_array_elements(coalesce(p_credits, '[]')) with ordinality as t(x, ord)
  ), tl as (
    select team, at, review,
           sum(amount) over (partition by team order by at, ord rows unbounded preceding) as total_all,
           sum(case when review then 0 else amount end) over (partition by team order by at, ord rows unbounded preceding) as total_ok
    from c
  ), res as (
    select dc.at as due_at,
           (select min(tl.at) from tl where tl.team = dc.team and not tl.review and tl.total_ok >= dc.cum) as covered,
           exists (select 1 from tl where tl.team = dc.team and tl.total_all >= dc.cum) as any_cover
    from dc
  ), res2 as (
    select due_at,
           case when covered is null then null else greatest(covered, due_at) end as paid_at,
           covered is null and any_cover as in_review
    from res
  )
  select due_at, paid_at is null, in_review,
         greatest(0, floor(extract(epoch from (coalesce(paid_at, p_now) - due_at)) / 86400))::int,
         0
  from res2;

  update pg_resolved set points = case
    when days <= 1 then 1 when days <= 3 then 0.85 when days <= 7 then 0.65
    when days <= 14 then 0.35 when days <= 30 then 0.1 else 0 end
  where true;

  select count(*), count(*) filter (where not unpaid),
         count(*) filter (where not unpaid or days > 3),
         count(*) filter (where not unpaid and days <= 3),
         coalesce(sum(days) filter (where not unpaid), 0)
    into v_count, v_paid, v_decided, v_on_time, v_sum_days
  from pg_resolved where not in_review;

  if v_count < 1 then
    return jsonb_build_object('grade', null, 'points', null, 'dues_count', v_count,
      'on_time_pct', case when v_decided > 0 then floor(100.0 * v_on_time / v_decided + 0.5)::int end,
      'avg_days', case when v_paid > 0 then floor(10.0 * v_sum_days / v_paid + 0.5) / 10 end);
  end if;

  for r in
    select * from (
      select at, unpaid, days > 3 as late, points from pg_resolved where not in_review
      union all
      select m::text::timestamptz, false, true, 0::float8
      from jsonb_array_elements_text(coalesce(p_marks, '[]')) m
    ) items
    order by at desc
  loop
    if v_i >= 20 and not r.unpaid then
      v_i := v_i + 1;
      continue;
    end if;
    if r.late then v_never_late := false; end if;
    v_w := case when r.unpaid then 1 else power(0.9::float8, v_i) end;
    v_weighted := v_weighted + v_w * r.points;
    v_weights := v_weights + v_w;
    v_i := v_i + 1;
  end loop;

  v_avg := v_weighted / v_weights;
  return jsonb_build_object(
    'grade', case when v_never_late then 'A+' when v_avg >= 0.8 then 'A' when v_avg >= 0.6 then 'B'
                  when v_avg >= 0.4 then 'C' when v_avg >= 0.2 then 'D' else 'E' end,
    'points', floor(100 * v_avg + 0.5)::int,
    'dues_count', v_count,
    'on_time_pct', case when v_decided > 0 then floor(100.0 * v_on_time / v_decided + 0.5)::int end,
    'avg_days', case when v_paid > 0 then floor(10.0 * v_sum_days / v_paid + 0.5) / 10 end);
end;
$$;

create or replace function public.resplit_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e           record;
  v_sharers   jsonb;
begin
  select ex.id, ex.match_id, ex.amount_paise, ex.paid_by, ex.split_type, t.captain_id
    into e
  from public.expenses ex join public.teams t on t.id = ex.team_id
  where ex.id = p_expense;
  if e.id is null then raise exception 'Expense not found'; end if;

  if e.split_type = 'all' then
    -- "Everyone" means everyone currently marked as playing.
    delete from public.expense_shares s
     where s.expense_id = p_expense
       and not exists (select 1 from public.match_participants mp
                       where mp.match_id = e.match_id and mp.player_id = s.player_id);
    insert into public.expense_shares (expense_id, player_id)
    select p_expense, mp.player_id from public.match_participants mp where mp.match_id = e.match_id
    on conflict do nothing;
  end if;

  select jsonb_agg(jsonb_build_object(
           'player_id', s.player_id,
           'mode', case
             when s.adjustment = 'fixed'  then 'fixed'
             when s.adjustment = 'waived' then 'waived'
             when s.adjustment = 'none' and mp.waived and e.split_type <> 'single' then 'waived'
             else 'normal' end,
           'fixed_paise', s.fixed_paise))
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.captain_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

-- Re-split draft matches so they follow the new rule.
do $$
declare v uuid;
begin
  for v in select id from public.matches where status = 'draft' loop
    perform public.resplit_match(v);
  end loop;
end $$;

-- =============================================================================
-- Who holds the team money, hand-overs, and closing or deleting a team
--
-- Money custody: every payment now records who actually received it (or paid
-- it out): payments.handled_by. "Holding" is worked out per person, so if the
-- treasurer changes, the old treasurer still shows what he holds until he
-- hands it over or pays players back with it. money_transfers records a
-- hand-over of team money between two people (recorded by the receiver).
--
-- Teams: the captain can delete a team that has no finalized matches and no
-- payments, or close a team once everything is settled (history kept, hidden
-- under "Closed teams", no new matches). The admin can delete any team.
-- =============================================================================

alter table public.payments
  add column handled_by uuid references public.profiles (id) on delete set null;

-- Until now the collector (treasurer, else captain) held everything.
update public.payments p
   set handled_by = coalesce(t.treasurer_id, t.captain_id)
  from public.teams t
 where t.id = p.team_id and p.method <> 'write_off' and p.handled_by is null;

create table public.money_transfers (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  from_player  uuid not null references public.profiles (id),
  to_player    uuid not null references public.profiles (id),
  amount_paise bigint not null check (amount_paise > 0),
  method       public.payment_method not null check (method in ('upi', 'cash')),
  note         text check (length(note) <= 200),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (from_player <> to_player)
);
create index on public.money_transfers (team_id);
alter table public.money_transfers enable row level security;
create policy money_transfers_read on public.money_transfers for select to authenticated
  using (public.is_manager(team_id) or public.is_admin() or public.me() in (from_player, to_player));
grant select on public.money_transfers to authenticated;
grant select (handled_by) on public.payments to authenticated;
create trigger audit_money_transfers after insert on public.money_transfers
  for each row execute function public.audit();

alter table public.teams add column closed_at timestamptz;

-- How much team money one person is holding right now.
create function public.money_held(p_team uuid, p_player uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select case when not (public.is_member(p_team) or public.is_admin()) then 0::bigint else
  coalesce((
    select sum(case direction when 'in' then amount_paise else -amount_paise end)
    from public.payments
    where team_id = p_team and handled_by = p_player and status = 'confirmed' and method <> 'write_off'
  ), 0)
  + coalesce((select sum(amount_paise) from public.money_transfers where team_id = p_team and to_player = p_player), 0)
  - coalesce((select sum(amount_paise) from public.money_transfers where team_id = p_team and from_player = p_player), 0)
  end
$$;

create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off') as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal
$$;

create or replace function public.claim_payment(
  p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text, p_utr text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team))
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;

create or replace function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me)
  returning id into v_id;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;

create or replace function public.upi_for_payment(p_team uuid, p_player uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_collector uuid;
begin
  if v_me is null then return null; end if;
  select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = p_team;
  if v_collector is null then return null; end if;
  if p_player = v_me
     or (p_player = v_collector and exists (select 1 from public.team_members where team_id = p_team and player_id = v_me))
     or ((v_me = v_collector or public.money_held(p_team, v_me) > 0)
         and exists (select 1 from public.team_members where team_id = p_team and player_id = p_player)) then
    return (select public.decrypt_upi(upi_enc) from public.profiles where id = p_player);
  end if;
  return null;
end;
$$;

create or replace function public.create_match(
  p_team uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_match uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can create matches'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add matches';
  end if;
  insert into public.matches (team_id, match_date, opponent, venue, created_by)
  values (p_team, p_match_date, nullif(btrim(p_opponent), ''), nullif(btrim(p_venue), ''), public.me())
  returning id into v_match;
  perform public.set_participants(v_match, coalesce(p_players, '{}'));
  return v_match;
end;
$$;

create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me     uuid := public.require_me();
  v_phone  text := public.normalize_phone(p_phone);
  v_player uuid;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return v_player;
end;
$$;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_keep is null or p_remove is null or p_keep = p_remove then raise exception 'Pick two different players'; end if;
  select * into k from public.profiles where id = p_keep for update;
  if not found then raise exception 'Player to keep not found'; end if;
  select * into r from public.profiles where id = p_remove for update;
  if not found then raise exception 'Player to merge not found'; end if;
  if k.auth_user_id is not null and r.auth_user_id is not null then
    raise exception 'Both accounts have their own login. Delete the unused login in Supabase (Authentication, Users) first, then merge';
  end if;
  if r.is_admin and not k.is_admin then raise exception 'Keep the admin account, not the other one'; end if;

  select coalesce(mt.opponent, 'a match') || ' on ' || to_char(mt.match_date, 'DD Mon YYYY') into v_clash
  from public.match_participants a
  join public.match_participants b on b.match_id = a.match_id and b.player_id = p_remove
  join public.matches mt on mt.id = a.match_id
  where a.player_id = p_keep limit 1;
  if v_clash is null then
    select 'an expense in ' || coalesce(mt.opponent, 'a match') into v_clash
    from public.expense_shares a
    join public.expense_shares b on b.expense_id = a.expense_id and b.player_id = p_remove
    join public.expenses e on e.id = a.expense_id join public.matches mt on mt.id = e.match_id
    where a.player_id = p_keep limit 1;
  end if;
  if v_clash is not null then
    raise exception 'Both accounts are in %. Remove one of them from it first', v_clash;
  end if;

  -- Team memberships: keep the better status where both are members.
  for m in select * from public.team_members where player_id = p_remove loop
    if exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_keep) then
      if m.status = 'active' then
        update public.team_members set status = 'active', left_at = null
         where team_id = m.team_id and player_id = p_keep;
      end if;
      delete from public.team_members where team_id = m.team_id and player_id = p_remove;
    else
      update public.team_members set player_id = p_keep where team_id = m.team_id and player_id = p_remove;
    end if;
  end loop;

  update public.match_participants set player_id = p_keep where player_id = p_remove;
  update public.expense_shares set player_id = p_keep where player_id = p_remove;
  update public.expenses set paid_by = p_keep where paid_by = p_remove;
  update public.expenses set created_by = p_keep where created_by = p_remove;
  update public.payments set player_id = p_keep where player_id = p_remove;
  update public.payments set created_by = p_keep where created_by = p_remove;
  update public.payments set confirmed_by = p_keep where confirmed_by = p_remove;
  update public.teams set captain_id = p_keep where captain_id = p_remove;
  update public.teams set treasurer_id = p_keep where treasurer_id = p_remove;
  update public.teams set treasurer_id = null where captain_id = p_keep and treasurer_id = p_keep;
  update public.teams set created_by = p_keep where created_by = p_remove;
  update public.matches set created_by = p_keep where created_by = p_remove;
  update public.profiles set created_by = p_keep where created_by = p_remove;
  update public.audit_log set actor_id = p_keep where actor_id = p_remove;
  update public.payments set handled_by = p_keep where handled_by = p_remove;
  -- A hand-over between the two accounts is one person handing money to himself: drop it.
  delete from public.money_transfers
   where (from_player = p_remove and to_player = p_keep) or (from_player = p_keep and to_player = p_remove);
  update public.money_transfers set from_player = p_keep where from_player = p_remove;
  update public.money_transfers set to_player = p_keep where to_player = p_remove;
  update public.money_transfers set created_by = p_keep where created_by = p_remove;

  -- Login, number and details: the kept account keeps its own, and takes the
  -- other's where it has none.
  update public.profiles set auth_user_id = null, phone = null where id = p_remove;
  update public.profiles
     set auth_user_id = coalesce(k.auth_user_id, r.auth_user_id),
         phone = coalesce(k.phone, r.phone),
         verified_at = coalesce(k.verified_at, r.verified_at),
         history_consent_at = coalesce(k.history_consent_at, r.history_consent_at),
         upi_id = case when k.upi_id is null then r.upi_id else k.upi_id end,
         upi_enc = case when k.upi_id is null then r.upi_enc else k.upi_enc end,
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, 'admin_merge_players', 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
end;
$$;

-- The receiver confirms he got team money from someone holding it
-- (e.g. the old treasurer hands it to the new one). Only the captain or
-- treasurer can receive; no more than the person actually holds.
create function public.record_handover(p_team uuid, p_from uuid, p_amount_paise bigint, p_method public.payment_method, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_held bigint; v_id uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can receive team money'); end if;
  if p_from = v_me then raise exception 'Pick who handed the money to you'; end if;
  if p_method not in ('upi', 'cash') then raise exception 'Hand-overs are by UPI or cash'; end if;
  v_held := public.money_held(p_team, p_from);
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Enter the amount you received'; end if;
  if p_amount_paise > v_held then
    raise exception 'They only hold %', '₹' || to_char(v_held / 100.0, 'FM999,99,99,990.00');
  end if;
  insert into public.money_transfers (team_id, from_player, to_player, amount_paise, method, note, created_by)
  values (p_team, p_from, v_me, p_amount_paise, p_method, nullif(btrim(p_note), ''), v_me)
  returning id into v_id;
  return v_id;
end;
$$;

-- For someone holding team money (e.g. a former treasurer): who the team
-- owes, so he can pay them back out of it. Captain/treasurer see this anyway.
create function public.players_owed(p_team uuid)
returns table (player_id uuid, full_name text, avatar_url text, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.money_held(p_team, public.me()) > 0) then
    perform public.deny('Only the captain, treasurer or someone holding team money can see this');
  end if;
  return query
    select b.player_id, p.full_name, p.avatar_url, (-b.net_paise)::bigint
    from public.balances_for(p_team, null) b join public.profiles p on p.id = b.player_id
    where b.net_paise < 0
    order by p.full_name;
end;
$$;

-- What a team needs before it can be deleted or closed (captain/admin).
create function public.team_lifecycle(p_team uuid)
returns table (finalized int, drafts int, payments int, transfers int, unsettled int, in_review int, holding int, closed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can do this'); end if;
  return query select
    (select count(*)::int from public.matches where team_id = p_team and status = 'finalized'),
    (select count(*)::int from public.matches where team_id = p_team and status = 'draft'),
    (select count(*)::int from public.payments where team_id = p_team),
    (select count(*)::int from public.money_transfers where team_id = p_team),
    (select count(*)::int from public.balances_for(p_team, null) b where b.net_paise <> 0),
    (select count(*)::int from public.payments where team_id = p_team and status = 'claimed'),
    (select count(*)::int from public.balances_for(p_team, null) b where b.held_paise <> 0),
    (select t.closed_at from public.teams t where t.id = p_team);
end;
$$;

-- Delete a team completely. The captain may only while nothing has really
-- happened in it (no finalized matches, no payments); the admin always.
create function public.delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_players uuid[]; v_name text; p uuid;
begin
  select name into v_name from public.teams where id = p_team;
  if v_name is null then raise exception 'Team not found'; end if;
  if not public.is_admin() then
    if not public.is_captain(p_team) then perform public.deny('Only the captain can delete the team'); end if;
    if exists (select 1 from public.matches where team_id = p_team and status = 'finalized')
       or exists (select 1 from public.payments where team_id = p_team)
       or exists (select 1 from public.money_transfers where team_id = p_team) then
      raise exception 'This team has finalized matches or payments, so it can''t be deleted. Settle up and close it instead';
    end if;
  end if;
  select array_agg(player_id) into v_players from public.team_members where team_id = p_team;
  -- Children first (their audit entries reference the team), then the log, then the team.
  delete from public.expenses where team_id = p_team;
  delete from public.matches where team_id = p_team;
  delete from public.payments where team_id = p_team;
  delete from public.money_transfers where team_id = p_team;
  delete from public.team_members where team_id = p_team;
  delete from public.audit_log where team_id = p_team;
  delete from public.teams where id = p_team;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, public.me(), 'delete_team', 'teams', p_team, jsonb_build_object('name', v_name));
  foreach p in array coalesce(v_players, '{}') loop
    perform public.refresh_pay_grade(p);
  end loop;
end;
$$;

-- Close a settled team: history stays (and everyone's Form with it), no new
-- matches or players. reopen_team undoes it.
create function public.close_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can close the team'); end if;
  select * into v from public.team_lifecycle(p_team);
  if v.drafts > 0 then raise exception 'Finalize or delete the draft matches first'; end if;
  if v.in_review > 0 then raise exception 'Approve or reject the payments In Review first'; end if;
  -- Everyone square (net 0): nobody owes, nobody is owed, and anyone holding
  -- team money is owed exactly that much (it's theirs to keep).
  if v.unsettled > 0 then raise exception 'Everyone has to be settled first: someone still owes, is owed, or holds team money to pass on'; end if;
  update public.teams set closed_at = now() where id = p_team and closed_at is null;
end;
$$;

create function public.reopen_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can reopen the team'); end if;
  update public.teams set closed_at = null where id = p_team;
end;
$$;

grant select (closed_at) on public.teams to authenticated;
revoke execute on function public.money_held(uuid, uuid) from public, anon;
revoke execute on function public.record_handover(uuid, uuid, bigint, public.payment_method, text) from public, anon;
revoke execute on function public.team_lifecycle(uuid) from public, anon;
revoke execute on function public.players_owed(uuid) from public, anon;
grant execute on function public.players_owed(uuid) to authenticated;
revoke execute on function public.delete_team(uuid) from public, anon;
revoke execute on function public.close_team(uuid) from public, anon;
revoke execute on function public.reopen_team(uuid) from public, anon;
grant execute on function public.money_held(uuid, uuid) to authenticated;
grant execute on function public.record_handover(uuid, uuid, bigint, public.payment_method, text) to authenticated;
grant execute on function public.team_lifecycle(uuid) to authenticated;
grant execute on function public.delete_team(uuid) to authenticated;
grant execute on function public.close_team(uuid) to authenticated;
grant execute on function public.reopen_team(uuid) to authenticated;
revoke execute on function public.balances_for(uuid, uuid) from public, anon, authenticated;

-- Wording: "Man of the match" is now "Player of the match". Update reasons
-- already saved on waivers and fee changes.
update public.match_participants
   set waive_reason = regexp_replace(waive_reason, 'man of the match', 'Player of the match', 'i')
 where waive_reason ~* 'man of the match';
update public.expense_shares
   set adjustment_reason = regexp_replace(adjustment_reason, 'man of the match', 'Player of the match', 'i')
 where adjustment_reason ~* 'man of the match';

-- =============================================================================
-- Finalized matches are locked
--  * No adding, editing or deleting costs, players or waivers, and no editing
--    the match, once it's finalized (until now the database still allowed it,
--    silently changing dues players may already have paid).
--  * reopen_match(): the captain or treasurer can reopen a finalized match to
--    fix a mistake. Its dues disappear until it's finalized again.
--  * Finalizing again keeps the ORIGINAL finalize time, so reopening never
--    gives anyone extra days on their Form.
-- =============================================================================

alter table public.matches add column first_finalized_at timestamptz;
update public.matches set first_finalized_at = finalized_at where finalized_at is not null and first_finalized_at is null;

-- Used by every change to a match (players, waivers, costs, details, delete, finalize).
create or replace function public.assert_manager_of_match(p_match uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status public.match_status;
begin
  select team_id, status into v_team, v_status from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can do this'); end if;
  if v_status = 'finalized' then
    raise exception 'This match is finalized and locked. Reopen it to make changes';
  end if;
  return v_team;
end;
$$;

create or replace function public.finalize_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_manager_of_match(p_match);
  if not exists (select 1 from public.expenses where match_id = p_match) then
    raise exception 'Add at least one expense before finalizing';
  end if;
  -- A reopened match keeps its first finalize time (the Form clock).
  update public.matches
     set status = 'finalized',
         finalized_at = coalesce(first_finalized_at, now()),
         first_finalized_at = coalesce(first_finalized_at, now()),
         updated_at = now()
   where id = p_match and status = 'draft';
  if not found then raise exception 'This match is already finalized'; end if;
end;
$$;

create function public.reopen_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can reopen a match'); end if;
  if exists (select 1 from public.teams where id = v_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen the team first';
  end if;
  update public.matches set status = 'draft', finalized_at = null, updated_at = now()
   where id = p_match and status = 'finalized';
  if not found then raise exception 'This match isn''t finalized'; end if;
end;
$$;

grant select (first_finalized_at) on public.matches to authenticated;
revoke execute on function public.reopen_match(uuid) from public, anon;
grant execute on function public.reopen_match(uuid) to authenticated;

-- =============================================================================
-- Account deletion, end to end (SECURITY.md section 7)
--  * my_deletion_check(): what stands in the way, for the Delete my account screen.
--  * try_complete_deletion (updated): waits while the player owes a team or holds
--    team money (net > 0). A refund the team still owes him is given up and
--    recorded ("Refund given up"), so team dues stay clean. Erases name, phone,
--    UPI ID (and its encrypted copy), photo link, player types; removes his
--    login from Supabase Auth.
--  * complete_pending_deletions(): nightly sweep for requests that became
--    possible later (dues paid, written off, money handed over).
--  * team_deletion_requests(): captains/treasurers see who asked to leave and
--    what they still owe, so the captain can write it off.
--  * The admin can delete any player's photo (for deletion requests by email).
--  * balances_for: a "refund given up" (an outgoing write-off) settles what the
--    team owed; only incoming write-offs reduce what a player owes.
-- =============================================================================

create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off' and direction = 'in') as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal
$$;

create or replace function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_auth uuid; r record;
begin
  select auth_user_id into v_auth from public.profiles
   where id = p_player and deletion_requested_at is not null and deleted_at is null;
  if not found then return false; end if;
  -- Still owes a team, or holds team money that has to be handed over first.
  if exists (select 1 from public.balances_for(null, p_player) where net_paise > 0) then
    return false;
  end if;

  -- Anything a team still owes him is given up, and recorded as such.
  for r in select team_id, net_paise from public.balances_for(null, p_player) where net_paise < 0 loop
    insert into public.payments
      (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
    values
      (r.team_id, p_player, -r.net_paise, 'out', 'write_off', 'Refund given up: account deleted', 'confirmed', now(),
       coalesce(public.me(), p_player), now(), coalesce(public.me(), p_player));
  end loop;

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, upi_enc = null, avatar_url = null,
         player_types = '{}', auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;

  -- Remove the login itself. If Auth refuses, the erasure still stands and the
  -- orphaned login (no profile) can be deleted in Supabase -> Authentication.
  if v_auth is not null then
    begin
      delete from auth.users where id = v_auth;
    exception when others then
      raise warning 'Could not delete login %: %', v_auth, sqlerrm;
    end;
  end if;
  return true;
end;
$$;

-- What stands in the way of deleting my account.
create function public.my_deletion_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requested_at', p.deletion_requested_at,
    'captain_of', coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name) order by t.name)
                              from public.teams t where t.captain_id = p.id), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('team_id', b.team_id, 'name', t.name,
                                                          'balance', b.balance_paise, 'held', b.held_paise, 'net', b.net_paise)
                                        order by t.name)
                         from public.balances_for(null, p.id) b join public.teams t on t.id = b.team_id
                         where b.net_paise <> 0 or b.held_paise <> 0), '[]'::jsonb)
  )
  from public.profiles p where p.id = public.require_me()
$$;

create function public.complete_pending_deletions() returns int
language plpgsql security definer set search_path = public as $$
declare v int := 0; r record;
begin
  for r in select id from public.profiles where deletion_requested_at is not null and deleted_at is null loop
    if public.try_complete_deletion(r.id) then v := v + 1; end if;
  end loop;
  return v;
end;
$$;

create function public.team_deletion_requests(p_team uuid)
returns table (player_id uuid, requested_at timestamptz, owes_paise bigint, holds_paise bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    select p.id, p.deletion_requested_at, greatest(b.balance_paise, 0), greatest(b.held_paise, 0)
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team
    left join public.balances_for(p_team, null) b on b.player_id = p.id
    where p.deletion_requested_at is not null and p.deleted_at is null;
end;
$$;

-- Admin version now logs, and says why it's waiting.
create or replace function public.admin_request_deletion(p_player uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_result text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if exists (select 1 from public.teams where captain_id = p_player) then
    raise exception 'This player is a captain. Change the captain of their teams first';
  end if;
  if exists (select 1 from public.profiles where id = p_player and deleted_at is not null) then
    raise exception 'This player is already deleted';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = p_player;
  v_result := case when public.try_complete_deletion(p_player) then 'deleted' else 'pending' end;
  perform public.admin_log(null, 'admin_request_deletion', 'profile', p_player, jsonb_build_object('result', v_result));
  return v_result;
end;
$$;

-- Admin can remove anyone's photo (needed when deleting an account for them).
create policy "avatars: admin deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and public.is_admin());

revoke execute on function public.try_complete_deletion(uuid) from public, anon, authenticated;
revoke execute on function public.complete_pending_deletions() from public, anon, authenticated;
revoke execute on function public.my_deletion_check() from public, anon;
revoke execute on function public.team_deletion_requests(uuid) from public, anon;
grant execute on function public.my_deletion_check() to authenticated;
grant execute on function public.team_deletion_requests(uuid) to authenticated;

-- Nightly at 03:15 India time (21:45 UTC).
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-deletions';
  perform cron.schedule('cricsplit-deletions', '45 21 * * *', 'select public.complete_pending_deletions()');
exception when others then
  raise notice 'Nightly deletion sweep not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- Deleting your account needs a fresh check that it's really you:
-- a WhatsApp code sent to your registered number (or, if you only use Google,
-- signing in with Google again) within the last 10 minutes.
-- Enforced here, so it can't be skipped by calling the database directly.
-- =============================================================================

create or replace function public.recently_signed_in() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid() and last_sign_in_at > now() - interval '10 minutes'
  )
$$;

create or replace function public.request_account_deletion() returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if exists (select 1 from public.teams where captain_id = v_me) then
    perform public.deny('Hand over captaincy of your teams before deleting your account');
  end if;
  if not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = v_me;
  return case when public.try_complete_deletion(v_me) then 'deleted' else 'pending' end;
end;
$$;

-- The delete screen also needs: how to confirm (WhatsApp number or Google), and
-- until when the last confirmation counts.
create or replace function public.my_deletion_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requested_at', p.deletion_requested_at,
    'captain_of', coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name) order by t.name)
                              from public.teams t where t.captain_id = p.id), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('team_id', b.team_id, 'name', t.name,
                                                          'balance', b.balance_paise, 'held', b.held_paise, 'net', b.net_paise)
                                        order by t.name)
                         from public.balances_for(null, p.id) b join public.teams t on t.id = b.team_id
                         where b.net_paise <> 0 or b.held_paise <> 0), '[]'::jsonb),
    'login_phone', (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()),
    'confirmed_until', (select u.last_sign_in_at + interval '10 minutes' from auth.users u
                        where u.id = auth.uid() and u.last_sign_in_at > now() - interval '10 minutes')
  )
  from public.profiles p where p.id = public.require_me()
$$;

revoke execute on function public.recently_signed_in() from public, anon;
grant execute on function public.recently_signed_in() to authenticated;

-- =============================================================================
-- Admin dashboard, phase 1 (read-only)
--  * admin_overview():   headline numbers.
--  * admin_players():    every player with login status, masked email,
--                        teams, Form, last active; filters and paging.
--  * admin_team_list():  every team with captain, treasurer, counts, money.
--  * admin_matches():    every match; draft / finalized filter; old drafts.
--  * admin_attention():  things that need a look.
--  * admin_activity():   the audit log, newest first.
-- All check is_admin() themselves. Phone numbers and emails only ever leave
-- the database masked, admin included.
-- =============================================================================

-- "amandeep@gmail.com" -> "am••••@gmail.com"
create or replace function public.mask_email(p text) returns text
language sql immutable set search_path = public as $$
  select case when p is null or position('@' in p) = 0 then null
              else left(split_part(p, '@', 1), 2) || '••••@' || split_part(p, '@', 2) end
$$;

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select jsonb_build_object(
    'players_registered', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null),
    'players_not_registered', (select count(*) from public.profiles where auth_user_id is null and deleted_at is null),
    'players_deleted', (select count(*) from public.profiles where deleted_at is not null),
    'new_players_7d', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null and created_at > now() - interval '7 days'),
    'active_players_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'teams_active', (select count(*) from public.teams where closed_at is null),
    'teams_closed', (select count(*) from public.teams where closed_at is not null),
    'matches_draft', (select count(*) from public.matches where status = 'draft'),
    'matches_finalized', (select count(*) from public.matches where status = 'finalized'),
    'matches_7d', (select count(*) from public.matches where created_at > now() - interval '7 days'),
    'costs_paise', (select coalesce(sum(e.amount_paise), 0) from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'),
    'collected_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'confirmed' and direction = 'in' and method <> 'write_off'),
    'outstanding_paise', (select coalesce(sum(greatest(b.net_paise, 0)), 0) from public.teams t
                            cross join lateral public.balances_for(t.id, null) b
                            where b.player_id <> coalesce(t.treasurer_id, t.captain_id)),
    'in_review', (select count(*) from public.payments where status = 'claimed'),
    'in_review_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'claimed'),
    'deletion_pending', (select count(*) from public.profiles where deletion_requested_at is not null and deleted_at is null)
  ) into v;
  return v;
end;
$$;

create function public.admin_players(
  p_query text default null, p_filter text default 'all', p_grade text default null,
  p_limit int default 30, p_offset int default 0
)
returns table (
  player_id uuid, full_name text, avatar_url text, status text,
  phone text, phone_verified boolean, email text, email_verified boolean,
  teams text, team_count int, pay_grade text, dues_count int, owes_paise bigint,
  joined_at timestamptz, last_active timestamptz, total bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
  with base as (
    select p.*, u.phone as u_phone, u.phone_confirmed_at, u.email as u_email, u.email_confirmed_at, u.last_sign_in_at,
           case when p.deleted_at is not null then 'deleted'
                when p.deletion_requested_at is not null then 'deletion_pending'
                when p.auth_user_id is not null then 'registered'
                else 'not_registered' end as st
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
  ),
  filtered as (
    select * from base b
    where (p_filter is null or p_filter = 'all' and b.st <> 'deleted' or b.st = p_filter)
      and (p_grade is null or (p_grade = 'unrated' and b.pay_grade is null) or b.pay_grade = p_grade)
      and (v_q is null or b.full_name ilike '%' || v_q || '%'
           or (length(v_digits) >= 4 and coalesce(b.phone, b.u_phone, '') like '%' || v_digits || '%')
           or b.id::text = v_q)
  )
  select f.id, f.full_name, f.avatar_url, f.st,
         public.mask_phone(coalesce(nullif(f.u_phone, ''), f.phone)),
         f.phone_confirmed_at is not null and coalesce(f.u_phone, '') <> '',
         public.mask_email(f.u_email),
         f.email_confirmed_at is not null and f.u_email is not null,
         (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
            from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = f.id),
         (select count(*)::int from public.team_members tm where tm.player_id = f.id and tm.status = 'active'),
         f.pay_grade, f.dues_count,
         coalesce((select sum(greatest(b.balance_paise, 0))::bigint from public.balances_for(null, f.id) b), 0),
         f.created_at, f.last_sign_in_at,
         count(*) over ()
  from filtered f
  order by f.last_sign_in_at desc nulls last, f.full_name
  limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;

create function public.admin_team_list(p_filter text default 'active', p_query text default null)
returns table (
  team_id uuid, name text, logo_url text, created_at timestamptz, closed_at timestamptz,
  captain_id uuid, captain_name text, captain_can_login boolean, treasurer_name text,
  players int, unregistered int, matches int, finalized int, drafts int,
  costs_paise bigint, outstanding_paise bigint, in_review int, last_activity timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at, t.closed_at,
           t.captain_id, c.full_name, c.auth_user_id is not null and c.deleted_at is null, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'draft'),
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
                     where e.team_id = t.id), 0),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed'),
           greatest(t.created_at, (select max(a.created_at) from public.audit_log a where a.team_id = t.id))
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    where (p_filter = 'all' or (p_filter = 'closed') = (t.closed_at is not null))
      and (nullif(btrim(coalesce(p_query, '')), '') is null or t.name ilike '%' || btrim(p_query) || '%')
    order by 18 desc nulls last, t.name;
end;
$$;

create function public.admin_matches(
  p_status text default 'all', p_team uuid default null, p_query text default null,
  p_limit int default 30, p_offset int default 0
)
returns table (
  match_id uuid, team_id uuid, team_name text, opponent text, venue text, match_date date,
  status text, created_at timestamptz, finalized_at timestamptz,
  total_paise bigint, players int, waived int, costs int, old_draft boolean, total bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select m.id, m.team_id, t.name, m.opponent, m.venue, m.match_date, m.status::text, m.created_at, m.finalized_at,
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e where e.match_id = m.id), 0),
           (select count(*)::int from public.match_participants mp where mp.match_id = m.id),
           (select count(*)::int from public.match_participants mp where mp.match_id = m.id and mp.waived),
           (select count(*)::int from public.expenses e where e.match_id = m.id),
           m.status = 'draft' and m.created_at < now() - interval '7 days',
           count(*) over ()
    from public.matches m
    join public.teams t on t.id = m.team_id
    where (p_status = 'all' or (p_status = 'old_drafts' and m.status = 'draft' and m.created_at < now() - interval '7 days')
           or m.status::text = p_status)
      and (p_team is null or m.team_id = p_team)
      and (nullif(btrim(coalesce(p_query, '')), '') is null
           or coalesce(m.opponent, '') ilike '%' || btrim(p_query) || '%' or t.name ilike '%' || btrim(p_query) || '%')
    order by m.match_date desc, m.created_at desc
    limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;

-- Things worth a look, most urgent first.
create function public.admin_attention()
returns table (kind text, title text, detail text, team_id uuid, ref_id uuid, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select 'review'::text, 'Payment In Review for over 3 days', t.name || ': ' || p.full_name || ', ₹' || (pm.amount_paise / 100)::text,
           pm.team_id, pm.id, pm.created_at
    from public.payments pm join public.teams t on t.id = pm.team_id join public.profiles p on p.id = pm.player_id
    where pm.status = 'claimed' and pm.created_at < now() - interval '3 days'
    union all
    select 'captain', 'Captain can''t log in', t.name || ': ' || c.full_name || case when c.deleted_at is not null then ' (deleted)' else ' (not registered)' end,
           t.id, t.id, t.created_at
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and (c.auth_user_id is null or c.deleted_at is not null)
    union all
    select 'draft', 'Draft match not finalized for over 7 days', t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
           m.team_id, m.id, m.created_at
    from public.matches m join public.teams t on t.id = m.team_id
    where m.status = 'draft' and m.created_at < now() - interval '7 days'
    union all
    select 'deletion', 'Waiting to be deleted (still owes)', p.full_name, null::uuid, p.id, p.deletion_requested_at
    from public.profiles p
    where p.deletion_requested_at is not null and p.deleted_at is null
    order by 6;
end;
$$;

create function public.admin_activity(p_team uuid default null, p_limit int default 50, p_offset int default 0)
returns table (
  id bigint, created_at timestamptz, actor_name text, team_id uuid, team_name text,
  action text, entity text, entity_id uuid, details jsonb, total bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select a.id, a.created_at, coalesce(p.full_name, 'System'), a.team_id, t.name, a.action, a.entity, a.entity_id, a.details,
           count(*) over ()
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_id
    left join public.teams t on t.id = a.team_id
    where p_team is null or a.team_id = p_team
    order by a.created_at desc, a.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;

revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_players(text, text, text, int, int) from public, anon;
revoke execute on function public.admin_team_list(text, text) from public, anon;
revoke execute on function public.admin_matches(text, uuid, text, int, int) from public, anon;
revoke execute on function public.admin_attention() from public, anon;
revoke execute on function public.admin_activity(uuid, int, int) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_players(text, text, text, int, int) to authenticated;
grant execute on function public.admin_team_list(text, text) to authenticated;
grant execute on function public.admin_matches(text, uuid, text, int, int) to authenticated;
grant execute on function public.admin_attention() to authenticated;
grant execute on function public.admin_activity(uuid, int, int) to authenticated;

-- How far each match's money has come in, for the match list on the team page.
--
-- A player's payments go to the team, not to one match, so they clear that
-- player's matches oldest first (by match date). This only decides which match
-- shows as paid; what anyone owes in total is unchanged.
--
-- Per match: what the players (not the person collecting) owe for it, how much
-- of that is paid, and how many have paid in full. Plus, for the person asking:
-- their own share, what's left of it, and whether a payment In Review covers it.

create function public.team_match_progress(p_team uuid)
returns table (
  match_id uuid, due_paise bigint, paid_paise bigint, players_due int, players_paid int,
  my_share_paise bigint, my_left_paise bigint, my_in_review boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_collector uuid;
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;

  return query
  with shares as (
    select m.id as mid, m.match_date, m.created_at, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3, 4
    having sum(s.amount_paise) > 0
  ),
  bal as (
    -- How much of each player's dues their money covers: approved, and approved + In Review.
    select b.player_id as pid,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as covered,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise - b.pending_claims_paise)) as covered_review
    from public.balances_for(p_team, null) b
  ),
  run as (
    select sh.*, coalesce(b.covered, 0) as covered, coalesce(b.covered_review, 0) as covered_review,
           sum(sh.amt) over (partition by sh.pid order by sh.match_date, sh.created_at, sh.mid
                             rows between unbounded preceding and current row) as upto
    from shares sh left join bal b on b.pid = sh.pid
  ),
  per as (
    select r.mid, r.pid, r.amt,
           least(r.amt, greatest(0, r.covered - (r.upto - r.amt))) as paid,
           least(r.amt, greatest(0, r.covered_review - (r.upto - r.amt))) as paid_review
    from run r
  )
  select m.id,
         coalesce(sum(p.amt) filter (where p.pid <> v_collector), 0)::bigint,
         coalesce(sum(p.paid) filter (where p.pid <> v_collector), 0)::bigint,
         (count(p.pid) filter (where p.pid <> v_collector))::int,
         (count(p.pid) filter (where p.pid <> v_collector and p.paid = p.amt))::int,
         (max(p.amt) filter (where p.pid = v_me))::bigint,
         (max(p.amt - p.paid) filter (where p.pid = v_me))::bigint,
         coalesce(bool_or(p.paid < p.amt and p.paid_review = p.amt) filter (where p.pid = v_me), false)
  from public.matches m
  left join per p on p.mid = m.id
  where m.team_id = p_team
  group by m.id;
end;
$$;

revoke execute on function public.team_match_progress(uuid) from public, anon;
grant execute on function public.team_match_progress(uuid) to authenticated;

-- Who still owes for a match, for the captain's "Remind who hasn't paid" WhatsApp message.
--
-- The oldest-match-first rule now lives in one internal function, used by both
-- the team page's match progress and the per-match reminder, so they always agree.

create or replace function public.match_allocation(p_team uuid)
returns table (match_id uuid, player_id uuid, amt bigint, paid bigint, paid_review bigint)
language sql stable security definer set search_path = public as $$
  with shares as (
    select m.id as mid, m.match_date, m.created_at, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3, 4
    having sum(s.amount_paise) > 0
  ),
  bal as (
    select b.player_id as pid,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as covered,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise - b.pending_claims_paise)) as covered_review
    from public.balances_for(p_team, null) b
  ),
  run as (
    select sh.*, coalesce(b.covered, 0) as covered, coalesce(b.covered_review, 0) as covered_review,
           sum(sh.amt) over (partition by sh.pid order by sh.match_date, sh.created_at, sh.mid
                             rows between unbounded preceding and current row) as upto
    from shares sh left join bal b on b.pid = sh.pid
  )
  select r.mid, r.pid, r.amt,
         least(r.amt, greatest(0, r.covered - (r.upto - r.amt)))::bigint,
         least(r.amt, greatest(0, r.covered_review - (r.upto - r.amt)))::bigint
  from run r
$$;
-- Internal: callers check who may see what.
revoke execute on function public.match_allocation(uuid) from public, anon, authenticated;

create or replace function public.team_match_progress(p_team uuid)
returns table (
  match_id uuid, due_paise bigint, paid_paise bigint, players_due int, players_paid int,
  my_share_paise bigint, my_left_paise bigint, my_in_review boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_collector uuid;
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  select m.id,
         coalesce(sum(p.amt) filter (where p.player_id <> v_collector), 0)::bigint,
         coalesce(sum(p.paid) filter (where p.player_id <> v_collector), 0)::bigint,
         (count(p.player_id) filter (where p.player_id <> v_collector))::int,
         (count(p.player_id) filter (where p.player_id <> v_collector and p.paid = p.amt))::int,
         (max(p.amt) filter (where p.player_id = v_me))::bigint,
         (max(p.amt - p.paid) filter (where p.player_id = v_me))::bigint,
         coalesce(bool_or(p.paid < p.amt and p.paid_review = p.amt) filter (where p.player_id = v_me), false)
  from public.matches m
  left join public.match_allocation(p_team) p on p.match_id = m.id
  where m.team_id = p_team
  group by m.id;
end;
$$;

-- Captain / treasurer only: each player still owing for this match, and what's left.
create function public.match_unpaid(p_match uuid)
returns table (player_id uuid, full_name text, left_paise bigint, in_review boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_team uuid;
  v_collector uuid;
begin
  select m.team_id, coalesce(t.treasurer_id, t.captain_id) into v_team, v_collector
  from public.matches m join public.teams t on t.id = m.team_id where m.id = p_match;
  if v_team is null or not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can do this'); end if;
  return query
  select a.player_id, pr.full_name, (a.amt - a.paid)::bigint, a.paid_review = a.amt
  from public.match_allocation(v_team) a
  join public.profiles pr on pr.id = a.player_id
  where a.match_id = p_match and a.paid < a.amt and a.player_id <> v_collector
  order by a.amt - a.paid desc, pr.full_name;
end;
$$;

revoke execute on function public.match_unpaid(uuid) from public, anon;
grant execute on function public.match_unpaid(uuid) to authenticated;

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

-- =============================================================================
-- Stop "delete and come back" (agreed 12-14 Nov 2026)
--
--  * Two kinds of write-off: FORGIVE (the team lets him off; doesn't count
--    against Form) and GIVE UP (he won't pay; counts as unpaid forever).
--    Both need a reason. Earlier write-offs count as "give up".
--  * When an account is deleted, its phone number is remembered for 12 months
--    as a one-way fingerprint (HMAC with a secret key kept in Vault): it can't be
--    turned back into the number. Only that fingerprint and a link to the
--    anonymous record the teams keep anyway are stored.
--  * The same number signing up again within 12 months gets its old history and
--    Form back.
--  * A number that left a "give up" debt in the last 6 months is on hold: it can
--    log in but can't do anything until 6 months after the write-off, or until
--    the captain marks the debt as paid.
-- =============================================================================

-- Write-off kinds ---------------------------------------------------------------
alter table public.payments add column write_off_kind text
  check (write_off_kind in ('forgive', 'give_up'));
update public.payments set write_off_kind = 'give_up'
 where method = 'write_off' and direction = 'in' and write_off_kind is null;
grant select (write_off_kind) on public.payments to authenticated;

drop function if exists public.write_off_dues(uuid, uuid, text);
create function public.write_off_dues(p_team uuid, p_player uuid, p_reason text, p_kind text default 'give_up')
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_balance bigint;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if p_kind is null or p_kind not in ('forgive', 'give_up') then raise exception 'Choose Forgive or Give up'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by,
     write_off_kind)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me(),
     p_kind);
  perform public.refresh_hold(p_player);
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;

-- Form: forgiven amounts don't count against the player ---------------------------
-- A write-off covers what was still unpaid at that moment, which (payments clear
-- the oldest match first) is the newest dues. Forgiven amounts are taken off
-- those dues before Form is worked out, so they neither count as late nor as
-- unpaid. "Give up" write-offs still never count as paid.
create or replace function public.refresh_pay_grade(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_player is null then return; end if;
  v := public.pay_grade_calc(
    (with d as (
       select team_id, match_id, finalized_at, amount_paise from public.score_dues where player_id = p_player
     ), f as (
       select team_id, sum(amount_paise) as amt, max(created_at) as at
       from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'forgive'
       group by team_id
     ), r as (
       select d.*, coalesce(f.amt, 0) as famt,
              case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end as elig,
              sum(case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end)
                over (partition by d.team_id order by d.finalized_at desc, d.match_id desc
                      rows between unbounded preceding and current row) as upto
       from d left join f on f.team_id = d.team_id
     ), left_over as (
       select team_id, match_id, finalized_at,
              amount_paise - least(elig, greatest(0, famt - (upto - elig))) as amount_paise
       from r
     )
     select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at,
                                                  'amount', amount_paise)), '[]')
     from left_over where amount_paise > 0),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player
         union all
         select team_id, paid_at, case direction when 'in' then amount_paise else -amount_paise end, status = 'claimed'
         from public.payments
         where player_id = p_player and status in ('confirmed', 'claimed') and method <> 'write_off'
       ) c),
    (select coalesce(jsonb_agg(rejected_at order by rejected_at), '[]')
       from public.payments where player_id = p_player and not_received),
    now());
  update public.profiles
     set pay_grade = v->>'grade',
         pay_points = (v->>'points')::int,
         dues_count = (v->>'dues_count')::int,
         on_time_pct = (v->>'on_time_pct')::int,
         avg_days_to_pay = (v->>'avg_days')::numeric,
         score_updated_at = now()
   where id = p_player;
end;
$$;
revoke execute on function public.refresh_pay_grade(uuid) from public, anon, authenticated;

-- Hold: a "give up" debt from the last 6 months -----------------------------------
alter table public.profiles add column on_hold_until timestamptz;

create function public.refresh_hold(p_player uuid) returns void
language sql security definer set search_path = public as $$
  update public.profiles
     set on_hold_until = (
       select max(created_at) + interval '6 months' from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'give_up' and created_at > now() - interval '6 months')
   where id = p_player;
$$;
revoke execute on function public.refresh_hold(uuid) from public, anon, authenticated;

-- Anyone on hold can't change anything (every change goes through require_me).
create or replace function public.require_me() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.me(); v_until timestamptz;
begin
  if v is null then raise exception 'Please sign in first' using errcode = '42501'; end if;
  select on_hold_until into v_until from public.profiles where id = v;
  if v_until > now() then
    perform public.deny('Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      || ' because of an unpaid debt a team wrote off. Settle it with the captain to lift the hold sooner');
  end if;
  return v;
end;
$$;

-- For the "on hold" screen: until when, how much, and which teams.
create function public.my_hold()
returns table (on_hold_until timestamptz, amount_paise bigint, teams text)
language sql stable security definer set search_path = public as $$
  select p.on_hold_until,
         coalesce((select sum(w.amount_paise) from public.payments w
                   where w.player_id = p.id and w.method = 'write_off' and w.direction = 'in' and w.status = 'confirmed'
                     and w.write_off_kind = 'give_up' and w.created_at > now() - interval '6 months'), 0)::bigint,
         (select string_agg(distinct t.name, ', ') from public.payments w join public.teams t on t.id = w.team_id
          where w.player_id = p.id and w.method = 'write_off' and w.direction = 'in' and w.status = 'confirmed'
            and w.write_off_kind = 'give_up' and w.created_at > now() - interval '6 months')
  from public.profiles p
  where p.id = public.me() and p.on_hold_until > now();
$$;
revoke execute on function public.my_hold() from public, anon;
grant execute on function public.my_hold() to authenticated;

-- The captain or treasurer marks a given-up debt as paid after all: the write-off
-- is cancelled, the payment is recorded (counts as paid now, so late for Form),
-- and any hold is lifted.
create function public.settle_write_off(p_payment uuid, p_method public.payment_method) returns void
language plpgsql security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment for update;
  if not found or w.method <> 'write_off' or w.direction <> 'in' or w.write_off_kind <> 'give_up' or w.status <> 'confirmed' then
    raise exception 'That isn''t a given-up debt';
  end if;
  if not public.is_manager(w.team_id) then perform public.deny('Only the captain or treasurer can do this'); end if;
  if p_method not in ('upi', 'cash') then raise exception 'Choose UPI or cash'; end if;
  update public.payments
     set status = 'rejected', rejected_at = now(), rejected_reason = 'Paid after the write-off'
   where id = p_payment;
  perform public.record_payment(w.team_id, w.player_id, w.amount_paise, 'in', p_method, now(), 'Paid after the write-off');
  perform public.refresh_hold(w.player_id);
end;
$$;
revoke execute on function public.settle_write_off(uuid, public.payment_method) from public, anon;
grant execute on function public.settle_write_off(uuid, public.payment_method) to authenticated;

-- Given-up debts for the team's Payments screen (managers only).
create function public.team_given_up(p_team uuid)
returns table (payment_id uuid, player_id uuid, full_name text, amount_paise bigint, reason text, written_off_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    select w.id, w.player_id, p.full_name, w.amount_paise, w.note, w.created_at
    from public.payments w join public.profiles p on p.id = w.player_id
    where w.team_id = p_team and w.method = 'write_off' and w.direction = 'in' and w.status = 'confirmed'
      and w.write_off_kind = 'give_up'
    order by w.created_at desc;
end;
$$;
revoke execute on function public.team_given_up(uuid) from public, anon;
grant execute on function public.team_given_up(uuid) to authenticated;

-- Remembered numbers ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cricsplit_phone_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cricsplit_phone_key',
      'Key for one-way fingerprints of deleted players'' numbers. Never share or rotate (old fingerprints stop matching).');
  end if;
end $$;

create function public.phone_fingerprint(p_phone text) returns text
language sql stable security definer set search_path = public as $$
  select case when nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') is null then null
         else encode(extensions.hmac(regexp_replace(p_phone, '\D', '', 'g'),
                (select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_phone_key'), 'sha256'), 'hex')
         end
$$;
revoke execute on function public.phone_fingerprint(text) from public, anon, authenticated;

create table public.former_numbers (
  fingerprint text primary key,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  deleted_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '12 months'
);
alter table public.former_numbers enable row level security;  -- no policies: nobody reads it from the app
revoke all on public.former_numbers from anon, authenticated;

-- Shared by the admin merge and by bringing a returning player's history back.
-- Moves everything from p_remove onto p_keep, then deletes p_remove.
create function public.merge_profiles(p_keep uuid, p_remove uuid, p_log_action text) returns void
language plpgsql security definer set search_path = public as $$
declare
  k public.profiles;
  r public.profiles;
  m record;
  v_clash text;
begin
  if p_keep is null or p_remove is null or p_keep = p_remove then raise exception 'Pick two different players'; end if;
  select * into k from public.profiles where id = p_keep for update;
  if not found then raise exception 'Player to keep not found'; end if;
  select * into r from public.profiles where id = p_remove for update;
  if not found then raise exception 'Player to merge not found'; end if;
  if k.auth_user_id is not null and r.auth_user_id is not null then
    raise exception 'Both accounts have their own login. Delete the unused login in Supabase (Authentication, Users) first, then merge';
  end if;
  if r.is_admin and not k.is_admin then raise exception 'Keep the admin account, not the other one'; end if;

  select coalesce(mt.opponent, 'a match') || ' on ' || to_char(mt.match_date, 'DD Mon YYYY') into v_clash
  from public.match_participants a
  join public.match_participants b on b.match_id = a.match_id and b.player_id = p_remove
  join public.matches mt on mt.id = a.match_id
  where a.player_id = p_keep limit 1;
  if v_clash is null then
    select 'an expense in ' || coalesce(mt.opponent, 'a match') into v_clash
    from public.expense_shares a
    join public.expense_shares b on b.expense_id = a.expense_id and b.player_id = p_remove
    join public.expenses e on e.id = a.expense_id join public.matches mt on mt.id = e.match_id
    where a.player_id = p_keep limit 1;
  end if;
  if v_clash is not null then
    raise exception 'Both accounts are in %. Remove one of them from it first', v_clash;
  end if;

  for m in select * from public.team_members where player_id = p_remove loop
    if exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_keep) then
      if m.status = 'active' then
        update public.team_members set status = 'active', left_at = null
         where team_id = m.team_id and player_id = p_keep;
      end if;
      delete from public.team_members where team_id = m.team_id and player_id = p_remove;
    else
      update public.team_members set player_id = p_keep where team_id = m.team_id and player_id = p_remove;
    end if;
  end loop;

  update public.match_participants set player_id = p_keep where player_id = p_remove;
  update public.expense_shares set player_id = p_keep where player_id = p_remove;
  update public.expenses set paid_by = p_keep where paid_by = p_remove;
  update public.expenses set created_by = p_keep where created_by = p_remove;
  update public.payments set player_id = p_keep where player_id = p_remove;
  update public.payments set created_by = p_keep where created_by = p_remove;
  update public.payments set confirmed_by = p_keep where confirmed_by = p_remove;
  update public.teams set captain_id = p_keep where captain_id = p_remove;
  update public.teams set treasurer_id = p_keep where treasurer_id = p_remove;
  update public.teams set treasurer_id = null where captain_id = p_keep and treasurer_id = p_keep;
  update public.teams set created_by = p_keep where created_by = p_remove;
  update public.matches set created_by = p_keep where created_by = p_remove;
  update public.profiles set created_by = p_keep where created_by = p_remove;
  update public.audit_log set actor_id = p_keep where actor_id = p_remove;
  update public.payments set handled_by = p_keep where handled_by = p_remove;
  delete from public.money_transfers
   where (from_player = p_remove and to_player = p_keep) or (from_player = p_keep and to_player = p_remove);
  update public.money_transfers set from_player = p_keep where from_player = p_remove;
  update public.money_transfers set to_player = p_keep where to_player = p_remove;
  update public.money_transfers set created_by = p_keep where created_by = p_remove;
  update public.former_numbers set profile_id = p_keep where profile_id = p_remove;

  update public.profiles set auth_user_id = null, phone = null where id = p_remove;
  update public.profiles
     set auth_user_id = coalesce(k.auth_user_id, r.auth_user_id),
         phone = coalesce(k.phone, r.phone),
         verified_at = coalesce(k.verified_at, r.verified_at),
         history_consent_at = coalesce(k.history_consent_at, r.history_consent_at),
         upi_id = case when k.upi_id is null then r.upi_id else k.upi_id end,
         upi_enc = case when k.upi_id is null then r.upi_enc else k.upi_enc end,
         avatar_url = coalesce(k.avatar_url, r.avatar_url),
         player_types = case when cardinality(k.player_types) = 0 then r.player_types else k.player_types end
   where id = p_keep;

  perform public.admin_log(null, p_log_action, 'profile', p_keep,
    jsonb_build_object('merged', p_remove, 'merged_name', r.full_name, 'merged_phone', r.phone is not null));
  delete from public.profiles where id = p_remove;
  perform public.refresh_pay_grade(p_keep);
  perform public.refresh_hold(p_keep);
end;
$$;
revoke execute on function public.merge_profiles(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  perform public.merge_profiles(p_keep, p_remove, 'admin_merge_players');
end;
$$;

-- A number signs up (or a login verifies a number): if it belonged to a player
-- who deleted his account in the last 12 months, bring his history back.
create function public.restore_former(p_profile uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v_former uuid;
begin
  if p_profile is null or p_phone is null then return; end if;
  select profile_id into v_former from public.former_numbers
   where fingerprint = public.phone_fingerprint(p_phone) and expires_at > now();
  if v_former is null or v_former = p_profile then return; end if;
  begin
    perform public.merge_profiles(p_profile, v_former, 'restore_former_player');
    delete from public.former_numbers where profile_id = p_profile;
  exception when others then
    -- Never block a sign-up over this; the admin can merge by hand.
    raise warning 'Could not restore former player % into %: %', v_former, p_profile, sqlerrm;
  end;
end;
$$;
revoke execute on function public.restore_former(uuid, text) from public, anon, authenticated;

create or replace function public.handle_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone     text := nullif(new.phone, '');
  v_confirmed boolean := new.phone_confirmed_at is not null or new.email_confirmed_at is not null;
  v_current   uuid;
  v_claimable uuid;
  v_name      text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    'Player');
begin
  if not v_confirmed then return new; end if;
  if new.phone_confirmed_at is null then v_phone := null; end if;

  select id into v_current from public.profiles where auth_user_id = new.id;
  if v_phone is not null then
    select id into v_claimable from public.profiles
    where phone = v_phone and auth_user_id is null;
  end if;

  if v_current is null then
    if v_claimable is not null then
      -- Claim the profile a captain created for this number.
      update public.profiles
         set auth_user_id = new.id, verified_at = now()
       where id = v_claimable;
    else
      insert into public.profiles (auth_user_id, full_name, phone, verified_at)
      values (new.id, v_name, v_phone, now())
      on conflict (phone) do nothing;
    end if;
    select id into v_current from public.profiles where auth_user_id = new.id;
    perform public.restore_former(v_current, v_phone);
    return new;
  end if;

  -- Existing login (e.g. a Google user) has just verified a phone number.
  if v_phone is not null then
    if v_claimable is not null then
      -- Move the login onto the captain-created profile if the current one is
      -- still empty (no teams, no money). Otherwise leave both alone; an admin
      -- can merge them.
      if not exists (select 1 from public.team_members where player_id = v_current)
         and not exists (select 1 from public.payments where player_id = v_current)
         and not exists (select 1 from public.expenses where paid_by = v_current) then
        delete from public.profiles where id = v_current;
        update public.profiles
           set auth_user_id = new.id, verified_at = now()
         where id = v_claimable;
        v_current := v_claimable;
      end if;
    else
      update public.profiles set phone = v_phone
       where id = v_current and (phone is null or phone <> v_phone)
         and not exists (select 1 from public.profiles where phone = v_phone);
    end if;
    perform public.restore_former(v_current, v_phone);
  end if;
  return new;
end;
$$;

-- Deleting an account remembers the number (as a fingerprint) for 12 months.
create or replace function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_auth uuid; v_phone text; r record;
begin
  select auth_user_id, phone into v_auth, v_phone from public.profiles
   where id = p_player and deletion_requested_at is not null and deleted_at is null;
  if not found then return false; end if;
  -- Still owes a team, or holds team money that has to be handed over first.
  if exists (select 1 from public.balances_for(null, p_player) where net_paise > 0) then
    return false;
  end if;

  -- Anything a team still owes him is given up, and recorded as such.
  for r in select team_id, net_paise from public.balances_for(null, p_player) where net_paise < 0 loop
    insert into public.payments
      (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
    values
      (r.team_id, p_player, -r.net_paise, 'out', 'write_off', 'Refund given up: account deleted', 'confirmed', now(),
       coalesce(public.me(), p_player), now(), coalesce(public.me(), p_player));
  end loop;

  -- Remember the number for 12 months, as a fingerprint only.
  if v_phone is null and v_auth is not null then
    select nullif(phone, '') into v_phone from auth.users where id = v_auth;
  end if;
  if v_phone is not null then
    insert into public.former_numbers (fingerprint, profile_id)
    values (public.phone_fingerprint(v_phone), p_player)
    on conflict (fingerprint) do update
      set profile_id = excluded.profile_id, deleted_at = now(), expires_at = now() + interval '12 months';
  end if;

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, upi_enc = null, avatar_url = null,
         player_types = '{}', auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;

  if v_auth is not null then
    begin
      delete from auth.users where id = v_auth;
    exception when others then
      raise warning 'Could not delete login %: %', v_auth, sqlerrm;
    end;
  end if;
  return true;
end;
$$;
revoke execute on function public.try_complete_deletion(uuid) from public, anon, authenticated;

create or replace function public.forget_expired_numbers() returns int
language sql security definer set search_path = public as $$
  with d as (delete from public.former_numbers where expires_at <= now() returning 1) select count(*)::int from d;
$$;
revoke execute on function public.forget_expired_numbers() from public, anon, authenticated;

-- Nightly at 03:30 India time (22:00 UTC): forget numbers after 12 months, and
-- lift holds that have run out.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-former-numbers';
  perform cron.schedule('cricsplit-former-numbers', '0 22 * * *',
    'select public.forget_expired_numbers(); update public.profiles set on_hold_until = null where on_hold_until <= now();');
exception when others then
  raise notice 'Nightly clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

revoke execute on function public.write_off_dues(uuid, uuid, text, text) from public, anon;
grant execute on function public.write_off_dues(uuid, uuid, text, text) to authenticated;

-- A write-off that was marked paid can't be "undone" back into a write-off
-- (that would count the money twice); reverse the payment instead.
create or replace function public.restore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can undo this');
  end if;
  if v.status <> 'rejected' then raise exception 'Only a rejected or reversed payment can be undone'; end if;
  if v.method = 'write_off' then raise exception 'A write-off marked as paid can''t be undone. Reverse the payment instead'; end if;
  if v.rejected_at is null or v.rejected_at < now() - interval '7 days' then
    raise exception 'This can only be undone within 7 days';
  end if;
  begin
    update public.payments
       set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
           not_received = false, rejected_at = null,
           rejected_reason = null
     where id = p_payment;
  exception when unique_violation then
    raise exception 'The player has already submitted this UPI reference again. Approve that one instead';
  end;
end;
$$;

-- =============================================================================
-- Who covers a write-off (agreed 14 Nov 2026)
--
-- When the captain writes off what a player owes, he now also chooses who covers
-- it, so the loss doesn't silently land on whoever paid the match costs upfront:
--   * one player who played the match(es) (the captain can pick himself), or
--   * the team: split equally among the others who played each match.
-- The covered amount is added to their dues as a separate cost on the same match
-- ("Covers X's written-off share"), paid on the written-off player's behalf.
-- Covering someone else's write-off never counts for or against anyone's Form.
-- =============================================================================

alter table public.expenses add column cover_for uuid;   -- the write-off this cost covers
alter table public.payments add column covered_by text check (covered_by in ('player', 'team'));
grant select (cover_for) on public.expenses to authenticated;
grant select (covered_by) on public.payments to authenticated;

-- A covered write-off is settled by the covering cost, so it isn't counted again.
create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language sql stable security definer set search_path = public as $$
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off' and direction = 'in' and covered_by is null) as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal
$$;


-- Form ignores covering costs: not dues for those covering, not credits for the one covered.
create or replace view public.score_dues as
  select s.player_id, m.team_id, m.id as match_id, m.finalized_at, sum(s.amount_paise)::bigint as amount_paise
  from public.expense_shares s
  join public.expenses e on e.id = s.expense_id and e.cover_for is null
  join public.matches m on m.id = e.match_id and m.status = 'finalized'
  group by s.player_id, m.team_id, m.id, m.finalized_at
  having sum(s.amount_paise) > 0;

create or replace view public.score_credits as
  select e.paid_by as player_id, e.team_id, m.finalized_at as at, e.amount_paise
  from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
  where e.cover_for is null
  union all
  select player_id, team_id, paid_at,
         case direction when 'in' then amount_paise else -amount_paise end
  from public.payments where status = 'confirmed' and method <> 'write_off';

create or replace function public.refresh_pay_grade(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if p_player is null then return; end if;
  v := public.pay_grade_calc(
    (with d as (
       select team_id, match_id, finalized_at, amount_paise from public.score_dues where player_id = p_player
     ), f as (
       select team_id, sum(amount_paise) as amt, max(created_at) as at
       from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'forgive'
       group by team_id
     ), r as (
       select d.*, coalesce(f.amt, 0) as famt,
              case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end as elig,
              sum(case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end)
                over (partition by d.team_id order by d.finalized_at desc, d.match_id desc
                      rows between unbounded preceding and current row) as upto
       from d left join f on f.team_id = d.team_id
     ), left_over as (
       select team_id, match_id, finalized_at,
              amount_paise - least(elig, greatest(0, famt - (upto - elig))) as amount_paise
       from r
     )
     select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at,
                                                  'amount', amount_paise)), '[]')
     from left_over where amount_paise > 0),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player and e.cover_for is null
         union all
         select team_id, paid_at, case direction when 'in' then amount_paise else -amount_paise end, status = 'claimed'
         from public.payments
         where player_id = p_player and status in ('confirmed', 'claimed') and method <> 'write_off'
       ) c),
    (select coalesce(jsonb_agg(rejected_at order by rejected_at), '[]')
       from public.payments where player_id = p_player and not_received),
    now());
  update public.profiles
     set pay_grade = v->>'grade',
         pay_points = (v->>'points')::int,
         dues_count = (v->>'dues_count')::int,
         on_time_pct = (v->>'on_time_pct')::int,
         avg_days_to_pay = (v->>'avg_days')::numeric,
         score_updated_at = now()
   where id = p_player;
end;
$$;
revoke execute on function public.refresh_pay_grade(uuid) from public, anon, authenticated;

-- What's still unpaid, match by match (newest dues are the unpaid ones).
create function public.write_off_portions(p_team uuid, p_player uuid)
returns table (match_id uuid, left_paise bigint)
language sql stable security definer set search_path = public as $$
  select a.match_id, (a.amt - a.paid)::bigint
  from public.match_allocation(p_team) a
  where a.player_id = p_player and a.paid < a.amt
$$;
revoke execute on function public.write_off_portions(uuid, uuid) from public, anon, authenticated;

-- For the write-off form: players who played every match being written off.
create function public.write_off_cover_options(p_team uuid, p_player uuid)
returns table (player_id uuid, full_name text)
language plpgsql stable security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  select count(*) into v_n from public.write_off_portions(p_team, p_player);
  return query
    select pr.id, pr.full_name
    from public.match_participants mp
    join public.write_off_portions(p_team, p_player) w on w.match_id = mp.match_id
    join public.profiles pr on pr.id = mp.player_id
    where mp.player_id <> p_player
    group by pr.id, pr.full_name
    having count(*) = v_n and v_n > 0
    order by lower(pr.full_name);
end;
$$;
revoke execute on function public.write_off_cover_options(uuid, uuid) from public, anon;
grant execute on function public.write_off_cover_options(uuid, uuid) to authenticated;

drop function if exists public.write_off_dues(uuid, uuid, text, text);
create function public.write_off_dues(
  p_team uuid, p_player uuid, p_reason text, p_kind text default 'give_up',
  p_cover text default null, p_bearer uuid default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_balance bigint;
  v_payment uuid;
  v_name text;
  v_left bigint;
  v_cover bigint;
  v_exp uuid;
  w record;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if p_kind is null or p_kind not in ('forgive', 'give_up') then raise exception 'Choose Forgive or Give up'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  if p_cover is not null and p_cover not in ('player', 'team') then raise exception 'Choose who covers it'; end if;
  if p_cover = 'player' and p_bearer is null then raise exception 'Choose the player who covers it'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;

  if p_cover = 'player' and not exists (
       select 1 from public.write_off_cover_options(p_team, p_player) o where o.player_id = p_bearer) then
    raise exception 'That player didn''t play in every match being written off. Choose Share with the team instead';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by,
     write_off_kind, covered_by)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me(),
     p_kind, p_cover)
  returning id into v_payment;

  if p_cover is not null then
    select full_name into v_name from public.profiles where id = p_player;
    v_left := v_balance;
    for w in select x.match_id, x.left_paise,
                    row_number() over (order by m.match_date, m.created_at, x.match_id) as n,
                    count(*) over () as total
             from public.write_off_portions(p_team, p_player) x join public.matches m on m.id = x.match_id
             order by m.match_date, m.created_at, x.match_id loop
      exit when v_left <= 0;
      -- The last match also takes anything not tied to a match (rare).
      v_cover := case when w.n = w.total then v_left else least(w.left_paise, v_left) end;
      v_left := v_left - v_cover;
      insert into public.expenses
        (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by, cover_for)
      values
        (w.match_id, p_team, v_cover, 'other', left('Covers ' || v_name || '''s written-off share', 200), p_player,
         case when p_cover = 'player' then 'single'::public.split_type else 'selected'::public.split_type end,
         public.me(), v_payment)
      returning id into v_exp;
      if p_cover = 'player' then
        insert into public.expense_shares (expense_id, player_id) values (v_exp, p_bearer);
      else
        insert into public.expense_shares (expense_id, player_id)
        select v_exp, mp.player_id from public.match_participants mp
        where mp.match_id = w.match_id and mp.player_id <> p_player and not mp.waived;
        if not found then raise exception 'Nobody else played that match to share it with. Choose a player instead'; end if;
      end if;
      perform public.resplit_expense(v_exp);
    end loop;
    perform public.refresh_pay_grade(p_player);
  end if;

  perform public.refresh_hold(p_player);
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;
revoke execute on function public.write_off_dues(uuid, uuid, text, text, text, uuid) from public, anon;
grant execute on function public.write_off_dues(uuid, uuid, text, text, text, uuid) to authenticated;

-- Marking a given-up debt paid after all also cancels any covering costs.
create or replace function public.settle_write_off(p_payment uuid, p_method public.payment_method) returns void
language plpgsql security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment for update;
  if not found or w.method <> 'write_off' or w.direction <> 'in' or w.write_off_kind <> 'give_up' or w.status <> 'confirmed' then
    raise exception 'That isn''t a given-up debt';
  end if;
  if not public.is_manager(w.team_id) then perform public.deny('Only the captain or treasurer can do this'); end if;
  if p_method not in ('upi', 'cash') then raise exception 'Choose UPI or cash'; end if;
  update public.payments
     set status = 'rejected', rejected_at = now(), rejected_reason = 'Paid after the write-off'
   where id = p_payment;
  -- Whoever covered it no longer owes it (anything they already paid comes back to them).
  delete from public.expenses where cover_for = p_payment;
  perform public.record_payment(w.team_id, w.player_id, w.amount_paise, 'in', p_method, now(), 'Paid after the write-off');
  perform public.refresh_hold(w.player_id);
end;
$$;

-- =============================================================================
-- WhatsApp messages from CricSplit (agreed 14 Nov 2026)
--
--  * "Payment approved" to the player when the captain/treasurer approves it.
--  * "Team invite" to a player the captain adds who isn't registered yet
--    (once per player and team).
--  * Automatic reminders to players who still owe: 2 and 5 days after the
--    oldest unpaid match was finalized, then weekly up to 3 more (days 12, 19,
--    26), around 11 am India time. On by default; the captain or treasurer can
--    switch them off per team.
--  * Every message is logged (who, which template, when, result). Only the
--    admin can see the log. Message text isn't stored.
--
-- The daily reminder run (Vercel Cron) has no logged-in user, so it proves
-- itself with a secret key kept in Vault ('cricsplit_cron_key'), copied once
-- into Vercel as CRON_SECRET.
-- =============================================================================

alter table public.teams add column auto_reminders boolean not null default true;

create table public.message_log (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  template     text not null check (template in ('payment_approved', 'dues_reminder', 'team_invite')),
  player_id    uuid references public.profiles (id) on delete set null,
  team_id      uuid references public.teams (id) on delete cascade,
  match_id     uuid,
  stage        int,
  amount_paise bigint,
  status       text not null check (status in ('sent', 'failed', 'skipped')),
  detail       text check (length(detail) <= 300)
);
create index on public.message_log (player_id, team_id, template);
alter table public.message_log enable row level security;   -- no policies: read through admin_messages()
revoke all on public.message_log from anon, authenticated;

-- Secret for the daily run.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cricsplit_cron_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'cricsplit_cron_key',
      'Copy into Vercel (Production) as CRON_SECRET. Lets the daily reminder run read who to remind.');
  end if;
end $$;

create function public.cron_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_key, '') <> ''
     and p_key = (select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key')
$$;
revoke execute on function public.cron_key_ok(text) from public, anon, authenticated;

-- Captain or treasurer: automatic reminders on or off for the team.
create function public.set_auto_reminders(p_team uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can change this'); end if;
  update public.teams set auto_reminders = coalesce(p_on, true) where id = p_team;
end;
$$;
revoke execute on function public.set_auto_reminders(uuid, boolean) from public, anon;
grant execute on function public.set_auto_reminders(uuid, boolean) to authenticated;

-- Who should get a reminder now. One per player per team: based on his oldest
-- unpaid match. Stage 1 = day 2, 2 = day 5, then 3/4/5 = days 12/19/26.
-- Not twice for the same stage, and never twice on the same day.
create function public.due_reminders()
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language sql stable security definer set search_path = public as $$
  with owed as (
    select t.id as team_id, t.name as team_name, b.player_id,
           (b.balance_paise - b.pending_claims_paise)::bigint as amt
    from public.teams t
    cross join lateral public.balances_for(t.id, null) b
    where t.auto_reminders and t.closed_at is null
      and b.player_id <> coalesce(t.treasurer_id, t.captain_id)
      and b.balance_paise - b.pending_claims_paise > 0
  ),
  oldest as (
    select distinct on (o.team_id, o.player_id) o.*, a.match_id, m.finalized_at
    from owed o
    join lateral public.match_allocation(o.team_id) a on a.player_id = o.player_id and a.paid < a.amt
    join public.matches m on m.id = a.match_id
    order by o.team_id, o.player_id, m.match_date, m.created_at, a.match_id
  ),
  staged as (
    select x.*, (case when now() - x.finalized_at >= interval '26 days' then 5
                      when now() - x.finalized_at >= interval '19 days' then 4
                      when now() - x.finalized_at >= interval '12 days' then 3
                      when now() - x.finalized_at >= interval '5 days' then 2
                      when now() - x.finalized_at >= interval '2 days' then 1
                      else 0 end) as stage
    from oldest x
  )
  select s.player_id, s.team_id, s.match_id, s.stage, s.amt, p.phone,
         split_part(btrim(p.full_name), ' ', 1), s.team_name
  from staged s
  join public.profiles p on p.id = s.player_id
  where s.stage > 0 and p.phone is not null and p.deleted_at is null
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.match_id = s.match_id and l.stage = s.stage and l.status = 'sent')
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.created_at > now() - interval '20 hours')
  order by s.team_id, s.player_id;
$$;
revoke execute on function public.due_reminders() from public, anon, authenticated;

-- The daily run (no user; proves itself with the key).
create function public.cron_due_reminders(p_key text)
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  return query select * from public.due_reminders();
end;
$$;
revoke execute on function public.cron_due_reminders(text) from public;
grant execute on function public.cron_due_reminders(text) to anon, authenticated;

-- The admin can run it by hand (and on Beta, where the daily run doesn't fire).
create function public.admin_due_reminders()
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query select * from public.due_reminders();
end;
$$;
revoke execute on function public.admin_due_reminders() from public, anon;
grant execute on function public.admin_due_reminders() to authenticated;

-- Logging a message: the daily run (with the key), the team's captain/treasurer
-- (approvals and invites) or the admin.
create function public.log_message(
  p_template text, p_player uuid, p_team uuid, p_status text, p_detail text default null,
  p_match uuid default null, p_stage int default null, p_amount_paise bigint default null, p_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.cron_key_ok(p_key) or public.is_admin() or (p_team is not null and public.is_manager(p_team))) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, player_id, team_id, match_id, stage, amount_paise, status, detail)
  values (p_template, p_player, p_team, p_match, p_stage, p_amount_paise, p_status, left(p_detail, 300));
end;
$$;
revoke execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text) from public;
grant execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text) to anon, authenticated;

-- What a "payment approved" message needs (captain/treasurer of that team).
create function public.payment_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, approver_name text, amount_paise bigint,
               team_name text, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment;
  if not found or not public.is_manager(w.team_id) then perform public.deny('Only the captain or treasurer can do this'); end if;
  return query
    select w.player_id, w.team_id, p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1),
           w.amount_paise, t.name,
           greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise
                                 from public.balances_for(w.team_id, w.player_id) b), 0))::bigint
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and w.status = 'confirmed' and w.direction = 'in' and w.method in ('upi', 'cash')
      and p.deleted_at is null;
end;
$$;
revoke execute on function public.payment_message_data(uuid) from public, anon;
grant execute on function public.payment_message_data(uuid) to authenticated;

-- What a "team invite" needs (captain only). Empty when he's registered or was
-- already invited to this team.
create function public.invite_message_data(p_team uuid, p_player uuid)
returns table (phone text, first_name text, captain_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can invite players'); end if;
  return query
    select p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1), t.name
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team and tm.status = 'active'
    join public.teams t on t.id = p_team
    where p.id = p_player and p.auth_user_id is null and p.phone is not null and p.deleted_at is null
      and not exists (select 1 from public.message_log l where l.template = 'team_invite'
                      and l.player_id = p_player and l.team_id = p_team and l.status = 'sent');
end;
$$;
revoke execute on function public.invite_message_data(uuid, uuid) from public, anon;
grant execute on function public.invite_message_data(uuid, uuid) to authenticated;

-- The admin's view of the log.
create function public.admin_messages(p_limit int default 50, p_offset int default 0)
returns table (id bigint, created_at timestamptz, template text, player_name text, team_name text, stage int,
               amount_paise bigint, status text, detail text, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select l.id, l.created_at, l.template, coalesce(p.full_name, 'Former player'), t.name, l.stage, l.amount_paise,
           l.status, l.detail, count(*) over ()
    from public.message_log l
    left join public.profiles p on p.id = l.player_id
    left join public.teams t on t.id = l.team_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_messages(int, int) from public, anon;
grant execute on function public.admin_messages(int, int) to authenticated;

-- Keep the log for a year.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-message-log';
  perform cron.schedule('cricsplit-message-log', '15 22 * * *',
    'delete from public.message_log where created_at < now() - interval ''12 months''');
exception when others then
  raise notice 'Message log clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- Admin panel, phase 2 (agreed 14 Nov 2026)
--
--  1. The admin can add or remove players in any team. Removing keeps what
--     they owe, exactly as when the captain removes someone. Both show in the
--     team's Activity.
--  2. Per player: "can't start teams". The database refuses a new team from
--     that player, whatever the app switches say.
--  3. Sign-ups switch. While off, a new number can't create an account. Players
--     who are already on CricSplit (including players a captain added who log
--     in for the first time, and returning players whose number is remembered)
--     still can. Checked when the login is created, before any code is sent.
--  4. Admin powers need a fresh check: the admin's extra access only works for
--     30 minutes after entering a WhatsApp code (or signing in with Google).
--     As a normal captain and player, nothing changes.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 4. Fresh check for admin powers
-- ---------------------------------------------------------------------------

-- The account is the admin's (whether or not he has confirmed recently).
create function public.is_admin_account() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where auth_user_id = auth.uid()), false)
$$;
revoke execute on function public.is_admin_account() from public, anon;
grant execute on function public.is_admin_account() to authenticated;

-- Admin powers: the admin account AND a code entered in the last 30 minutes.
-- Every admin-only function and every "the admin can also see this" rule
-- already goes through is_admin(), so they all get the check.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_account()
     and exists (select 1 from auth.users where id = auth.uid() and last_sign_in_at > now() - interval '30 minutes')
$$;

-- What the /admin page needs: is it the admin, until when the check lasts, and
-- which number to send the code to (only ever the admin's own).
create function public.admin_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin_account() then jsonb_build_object('admin', false)
  else jsonb_build_object(
    'admin', true,
    'fresh_until', (select u.last_sign_in_at + interval '30 minutes' from auth.users u
                    where u.id = auth.uid() and u.last_sign_in_at > now() - interval '30 minutes'),
    'login_phone', (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()))
  end
$$;
revoke execute on function public.admin_check() from public, anon;
grant execute on function public.admin_check() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Per player: can't start teams
-- ---------------------------------------------------------------------------

alter table public.profiles add column can_create_teams boolean not null default true;

create function public.admin_set_can_create_teams(p_player uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  update public.profiles set can_create_teams = coalesce(p_on, true) where id = p_player and deleted_at is null;
  if not found then raise exception 'Player not found'; end if;
  perform public.admin_log(null, 'admin_set_team_block', 'profiles', p_player, jsonb_build_object('on', coalesce(p_on, true)));
end;
$$;
revoke execute on function public.admin_set_can_create_teams(uuid, boolean) from public, anon;
grant execute on function public.admin_set_can_create_teams(uuid, boolean) to authenticated;

-- The players the admin has stopped from starting teams (for the admin's list).
create function public.admin_blocked_from_teams() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query select id from public.profiles where not can_create_teams and deleted_at is null;
end;
$$;
revoke execute on function public.admin_blocked_from_teams() from public, anon;
grant execute on function public.admin_blocked_from_teams() to authenticated;

-- For the "New team" screen: may I start a team (ignoring the app-wide switch)?
create function public.can_i_create_teams() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select can_create_teams from public.profiles where id = public.me()), true)
$$;
revoke execute on function public.can_i_create_teams() from public, anon;
grant execute on function public.can_i_create_teams() to authenticated;

-- The guard on new teams and matches. The admin's own account may always
-- create (as a captain he doesn't need the fresh check for that).
create or replace function public.guard_creation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin_account() then return new; end if;
  if tg_table_name = 'teams' and not public.app_open('teams_open') then
    perform public.deny('Starting new teams is paused while CricSplit is being tested. It opens soon');
  end if;
  if tg_table_name = 'teams' and not public.can_i_create_teams() then
    perform public.deny('You can''t start new teams. Ask the admin if you need one');
  end if;
  if tg_table_name = 'matches' and not public.app_open('matches_open') then
    perform public.deny('Adding new matches is paused while CricSplit is being tested. It opens soon');
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sign-ups switch
-- ---------------------------------------------------------------------------

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open'));
insert into public.app_settings (key, on_value) values ('signups_open', true) on conflict (key) do nothing;

-- The login screen asks this (no number involved, so it reveals nothing about
-- who is on CricSplit) to explain a refused sign-up.
create function public.signups_open() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_open('signups_open')
$$;
revoke execute on function public.signups_open() from public;
grant execute on function public.signups_open() to anon, authenticated;

-- Runs before Supabase Auth saves a new login. Supabase creates the login when
-- the code is requested, so a refused number never gets a code.
create function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
begin
  if public.app_open('signups_open') then return new; end if;
  if v_phone is not null and (
       exists (select 1 from public.profiles where phone = v_phone and deleted_at is null)
    or exists (select 1 from public.former_numbers
               where fingerprint = public.phone_fingerprint(v_phone) and expires_at > now())) then
    return new;
  end if;
  raise exception 'New sign-ups are paused' using errcode = '42501';
end;
$$;
revoke execute on function public.guard_signup() from public, anon, authenticated;

create trigger guard_signup before insert on auth.users
  for each row execute function public.guard_signup();

-- The switch itself: same as the other app switches (admin_set_switch).

-- ---------------------------------------------------------------------------
-- 1. Admin adds or removes players in any team
-- ---------------------------------------------------------------------------

create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me      uuid := public.require_me();
  v_phone   text := public.normalize_phone(p_phone);
  v_captain boolean := public.is_captain(p_team);
  v_player  uuid;
  v_was     public.member_status;
begin
  if not (v_captain or public.is_admin()) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  select status into v_was from public.team_members where team_id = p_team and player_id = v_player;
  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';

  if not v_captain and v_was is distinct from 'active' then
    perform public.admin_log(p_team, 'admin_add_player', 'team_members', v_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = v_player)));
  end if;
  return v_player;
end;
$$;

create or replace function public.remove_player(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_captain boolean := public.is_captain(p_team);
begin
  if not (v_captain or public.is_admin()) then perform public.deny('Only the captain can remove players'); end if;
  if exists (select 1 from public.teams where id = p_team and captain_id = p_player) then
    perform public.deny('Hand over captaincy before leaving the team');
  end if;
  update public.teams set treasurer_id = null where id = p_team and treasurer_id = p_player;
  -- What they owe stays on the team's books: removing only ends the membership.
  update public.team_members set status = 'removed', left_at = now()
   where team_id = p_team and player_id = p_player and status = 'active';
  if not found then raise exception 'Player is not an active member of this team'; end if;
  if not v_captain then
    perform public.admin_log(p_team, 'admin_remove_player', 'team_members', p_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = p_player)));
  end if;
end;
$$;

-- The WhatsApp invite also goes out when the admin adds someone. It names the
-- team's captain either way.
create or replace function public.invite_message_data(p_team uuid, p_player uuid)
returns table (phone text, first_name text, captain_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can invite players'); end if;
  return query
    select p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select c.full_name from public.profiles c where c.id = t.captain_id)), ' ', 1), t.name
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team and tm.status = 'active'
    join public.teams t on t.id = p_team
    where p.id = p_player and p.auth_user_id is null and p.phone is not null and p.deleted_at is null
      and not exists (select 1 from public.message_log l where l.template = 'team_invite'
                      and l.player_id = p_player and l.team_id = p_team and l.status = 'sent');
end;
$$;

-- =============================================================================
-- Match PDF (statement), agreed 14 Nov 2026
--
--  * The admin downloads a one-page statement for a completed match: costs,
--    each player's share, what they've paid, the dates of those payments and
--    what's left. Names only: no numbers, UPI IDs or UTRs.
--  * Each download gets its own reference number (CS-2026-00001) and a QR code.
--    Scanning it opens cricsplit.com/check/<code>, which anyone can open
--    without logging in. It shows only a summary: genuine or not, team, match,
--    total cost, number of players, when it was made, and whether the match's
--    costs or shares have changed since.
--  * The check code is long and random, so statements can't be found by
--    guessing; the reference number alone opens nothing.
--  * Admin only for now (a per-team switch comes later).
-- =============================================================================

create sequence public.match_statement_seq;

create table public.match_statements (
  id              bigint generated always as identity primary key,
  ref             text not null unique,
  token           text not null unique,
  match_id        uuid references public.matches (id) on delete set null,
  team_id         uuid references public.teams (id) on delete set null,
  issued_at       timestamptz not null default now(),
  issued_by       uuid references public.profiles (id) on delete set null,
  fingerprint     text not null,     -- costs and shares when issued
  team_name       text not null,
  match_label     text not null,     -- "9 Nov 2026 vs Infosys"
  total_paise     bigint not null,
  players         int not null,
  collected_paise bigint not null
);
alter table public.match_statements enable row level security;  -- no policies: read through the functions below
revoke all on public.match_statements from anon, authenticated;

-- A fingerprint of what the statement vouches for: the match, its costs and
-- who shares them. Payments aren't in it (they change as people pay; the
-- statement says "as on" its date).
create function public.match_fingerprint(p_match uuid) returns text
language sql stable security definer set search_path = public as $$
  select encode(extensions.digest(
    coalesce((select m.match_date::text || '|' || coalesce(m.opponent, '') || '|' || m.status::text
              from public.matches m where m.id = p_match), 'gone')
    || '#' || coalesce((select string_agg(e.id::text || ':' || e.amount_paise || ':' || e.category || ':' || e.paid_by::text, ',' order by e.id)
                        from public.expenses e where e.match_id = p_match), '')
    || '#' || coalesce((select string_agg(s.expense_id::text || ':' || s.player_id::text || ':' || s.amount_paise, ',' order by s.expense_id, s.player_id)
                        from public.expense_shares s join public.expenses e on e.id = s.expense_id where e.match_id = p_match), '')
    || '#' || coalesce((select string_agg(mp.player_id::text || ':' || mp.waived, ',' order by mp.player_id)
                        from public.match_participants mp where mp.match_id = p_match), ''),
    'sha256'), 'hex')
$$;
revoke execute on function public.match_fingerprint(uuid) from public, anon, authenticated;

-- For one player in one team: which approved payments went to which match,
-- by the same oldest-match-first rule as everywhere else. Credits that aren't
-- payments (costs he paid himself, forgiven amounts) count first.
create function public.match_payment_dates(p_team uuid, p_player uuid, p_match uuid) returns date[]
language sql stable security definer set search_path = public as $$
  with dues as (
    select m.id as mid, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3
    having sum(s.amount_paise) > 0
  ),
  this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from dues d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
    from public.balances_for(p_team, p_player) b
  ),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select coalesce(array_agg(distinct (pays.ts at time zone 'Asia/Kolkata')::date order by (pays.ts at time zone 'Asia/Kolkata')::date), '{}')
  from pays, slot, other
  -- this payment's slice of money overlaps this match's slice of dues
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;
revoke execute on function public.match_payment_dates(uuid, uuid, uuid) from public, anon, authenticated;

-- The admin makes a statement: records it and returns everything the PDF shows.
create function public.admin_match_statement(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  v_team   public.teams;
  v_ref    text;
  v_token  text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  v_label  text;
  v_costs  jsonb;
  v_rows   jsonb;
  v_total  bigint;
  v_paid   bigint;
  v_count  int;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first. A draft can still change'; end if;
  select * into v_team from public.teams where id = m.team_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'category', e.category, 'description', e.description, 'amount_paise', e.amount_paise,
           'paid_by', coalesce(pb.full_name, 'Former player')) order by e.created_at, e.id), '[]'::jsonb),
         coalesce(sum(e.amount_paise), 0)
    into v_costs, v_total
  from public.expenses e left join public.profiles pb on pb.id = e.paid_by and pb.deleted_at is null
  where e.match_id = p_match;

  with sh as (
    select s.player_id, sum(s.amount_paise)::bigint as share
    from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = p_match group by 1
  ),
  people as (
    select mp.player_id, mp.waived, mp.waive_reason from public.match_participants mp where mp.match_id = p_match
    union
    select sh.player_id, false, null from sh where not exists (select 1 from public.match_participants mp
                                                               where mp.match_id = p_match and mp.player_id = sh.player_id)
  ),
  alloc as (select a.player_id, a.paid from public.match_allocation(m.team_id) a where a.match_id = p_match),
  lines as (
    select coalesce(pr.full_name, 'Former player') as name, pp.waived, pp.waive_reason,
           coalesce(sh.share, 0) as share, coalesce(al.paid, 0) as paid,
           pp.player_id = coalesce(v_team.treasurer_id, v_team.captain_id) as collector,
           case when coalesce(al.paid, 0) > 0 then public.match_payment_dates(m.team_id, pp.player_id, p_match) else '{}'::date[] end as dates
    from people pp
    left join sh on sh.player_id = pp.player_id
    left join alloc al on al.player_id = pp.player_id
    left join public.profiles pr on pr.id = pp.player_id and pr.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', r.name, 'waived', r.waived, 'waive_reason', r.waive_reason, 'share_paise', r.share,
           'paid_paise', case when r.collector then r.share else r.paid end,
           'left_paise', case when r.collector then 0 else r.share - r.paid end,
           'collector', r.collector, 'paid_on', to_jsonb(r.dates)) order by r.waived, lower(r.name)), '[]'::jsonb),
         coalesce(sum(case when r.collector then r.share else r.paid end), 0), count(*)
    into v_rows, v_paid, v_count
  from lines r;

  v_ref := 'CS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.match_statement_seq')::text, 5, '0');
  v_label := to_char(m.match_date, 'FMDD Mon YYYY') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), '');
  insert into public.match_statements (ref, token, match_id, team_id, issued_by, fingerprint, team_name, match_label,
                                       total_paise, players, collected_paise)
  values (v_ref, v_token, p_match, m.team_id, public.me(), public.match_fingerprint(p_match), v_team.name, v_label,
          v_total, v_count, v_paid);
  perform public.admin_log(m.team_id, 'admin_match_statement', 'matches', p_match, jsonb_build_object('ref', v_ref));

  return jsonb_build_object(
    'ref', v_ref, 'token', v_token, 'issued_at', now(),
    'team_name', v_team.name, 'match_date', m.match_date, 'opponent', m.opponent, 'venue', m.venue,
    'finalized_at', m.finalized_at, 'match_label', v_label,
    'costs', v_costs, 'players', v_rows,
    'total_paise', v_total, 'collected_paise', v_paid, 'left_paise', v_total - v_paid);
end;
$$;
revoke execute on function public.admin_match_statement(uuid) from public, anon;
grant execute on function public.admin_match_statement(uuid) to authenticated;

-- The check page (anyone, no login): a summary only, never names or amounts per player.
create function public.check_statement(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object(
      'found', true, 'ref', s.ref, 'issued_at', s.issued_at, 'team_name', s.team_name, 'match_label', s.match_label,
      'total_paise', s.total_paise, 'players', s.players, 'collected_paise', s.collected_paise,
      'state', case when s.match_id is null or not exists (select 1 from public.matches where id = s.match_id) then 'gone'
                    when public.match_fingerprint(s.match_id) <> s.fingerprint then 'changed'
                    else 'same' end)
    from public.match_statements s
    where length(coalesce(p_token, '')) between 20 and 40 and s.token = p_token), jsonb_build_object('found', false))
$$;
revoke execute on function public.check_statement(text) from public;
grant execute on function public.check_statement(text) to anon, authenticated;

-- =============================================================================
-- Former players list (agreed 14 Nov 2026)
--
-- A team's "Former players" shows only people who left AND have history there:
-- played a match, shared or paid a cost, made or received a payment, or passed
-- team money on. Someone who never did any of that isn't listed at all.
-- Each row says enough to tell people apart even when the account was deleted
-- (the name is erased then): when they left, matches played, and what they
-- still owe or are owed.
-- =============================================================================

create function public.team_former_players(p_team uuid)
returns table (player_id uuid, full_name text, deleted boolean, left_at timestamptz, matches int,
               owes_paise bigint, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  return query
  with gone as (
    select tm.player_id, tm.left_at from public.team_members tm
    where tm.team_id = p_team and tm.status = 'removed'
  ),
  played as (
    select mp.player_id, count(distinct m.id)::int as n
    from public.match_participants mp join public.matches m on m.id = mp.match_id
    where m.team_id = p_team and m.status = 'finalized'
    group by 1
  ),
  bal as (select b.player_id, b.net_paise from public.balances_for(p_team, null) b)
  select g.player_id, p.full_name, p.deleted_at is not null, g.left_at, coalesce(pl.n, 0),
         greatest(0, coalesce(b.net_paise, 0))::bigint, greatest(0, -coalesce(b.net_paise, 0))::bigint
  from gone g
  join public.profiles p on p.id = g.player_id
  left join played pl on pl.player_id = g.player_id
  left join bal b on b.player_id = g.player_id
  where exists (select 1 from public.match_participants mp join public.matches m on m.id = mp.match_id
                where m.team_id = p_team and mp.player_id = g.player_id)
     or exists (select 1 from public.expense_shares s join public.expenses e on e.id = s.expense_id
                where e.team_id = p_team and s.player_id = g.player_id)
     or exists (select 1 from public.expenses e where e.team_id = p_team and e.paid_by = g.player_id)
     or exists (select 1 from public.payments pay where pay.team_id = p_team and pay.player_id = g.player_id)
     or exists (select 1 from public.money_transfers t where t.team_id = p_team and g.player_id in (t.from_player, t.to_player))
  order by g.left_at desc nulls last, p.full_name;
end;
$$;
revoke execute on function public.team_former_players(uuid) from public, anon;
grant execute on function public.team_former_players(uuid) to authenticated;

-- =============================================================================
-- Speed check (agreed 15 Nov 2026)
--
-- How long a tap takes on the admin's own phone, from the tap until the new
-- screen's content is there, so we can see real numbers (not guesses) before
-- and after making the app faster. Only the admin's taps are recorded, only the
-- kind of screen (e.g. "/teams/[id]", never which team) and the time. Kept 30 days.
-- =============================================================================

create table public.nav_timings (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  route      text not null check (route ~ '^/[a-z0-9/\[\]_-]{0,60}$'),
  ms         int not null check (ms between 0 and 60000)
);
alter table public.nav_timings enable row level security;   -- no policies: through the functions below
revoke all on public.nav_timings from anon, authenticated;

create function public.log_nav_timing(p_route text, p_ms int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin_account() then return; end if;   -- quietly ignore anyone else
  insert into public.nav_timings (route, ms) values (p_route, greatest(0, least(p_ms, 60000)));
end;
$$;
revoke execute on function public.log_nav_timing(text, int) from public, anon;
grant execute on function public.log_nav_timing(text, int) to authenticated;

-- Per screen, last 7 days: taps, the typical time and the slow end (1 tap in 10 is slower).
create function public.admin_nav_timings()
returns table (route text, taps int, typical_ms int, slow_ms int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.route, count(*)::int,
           (percentile_cont(0.5) within group (order by t.ms))::int,
           (percentile_cont(0.9) within group (order by t.ms))::int
    from public.nav_timings t
    where t.created_at > now() - interval '7 days'
    group by t.route
    order by count(*) desc, t.route;
end;
$$;
revoke execute on function public.admin_nav_timings() from public, anon;
grant execute on function public.admin_nav_timings() to authenticated;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-nav-timings';
  perform cron.schedule('cricsplit-nav-timings', '20 22 * * *',
    'delete from public.nav_timings where created_at < now() - interval ''30 days''');
exception when others then
  raise notice 'Speed check clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- Archiving and adjustments (agreed 14-15 Nov 2026)
--
-- Archiving
--  * A finalized match is archived 14 days after it was first finalized
--    (hourly job), or earlier by the captain once everyone has paid for it.
--  * An archived match can't be reopened or edited.
--
-- Adjustments (on archived matches; before that the captain reopens and edits)
--  * Only the captain adds them, always with a reason players see.
--  * Extra cost (forgotten balls) or refund (ground refund), shared equally in
--    whole rupees by everyone who played (waived players don't share) or by the
--    players he picks; the extra rupee goes to the captain.
--  * Extra cost: whoever paid gets it back. Refund: whoever received the money
--    (the treasurer, or the captain) is shown holding it; a player who already
--    paid gets a credit that comes off his next dues by itself.
--  * A big extra cost (more than the match's original total) needs the captain
--    to confirm the amount, then waits 48 hours. Players who share it can
--    question it: it pauses until the question is withdrawn, or the captain
--    cancels it, or the admin settles it.
--  * Never deleted: "This was a mistake" adds a linked opposite correction;
--    a pending one is cancelled.
--  * Adjustments never affect Form. Reminders for an extra cost start from when
--    it counts.
--  * Players are told on WhatsApp (template cricsplit_amount_changed).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Archiving
-- ---------------------------------------------------------------------------
alter table public.matches add column archived_at timestamptz;
grant select (archived_at) on public.matches to authenticated;

create function public.archive_due_matches() returns int
language sql security definer set search_path = public as $$
  with done as (
    update public.matches set archived_at = now()
     where status = 'finalized' and archived_at is null
       and coalesce(first_finalized_at, finalized_at) <= now() - interval '14 days'
    returning 1)
  select count(*)::int from done
$$;
revoke execute on function public.archive_due_matches() from public, anon, authenticated;

-- Archived, or due to be (in case the hourly job hasn't run yet).
create function public.match_archived(p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select archived_at is not null
                          or (status = 'finalized' and coalesce(first_finalized_at, finalized_at) <= now() - interval '14 days')
                   from public.matches where id = p_match), false)
$$;
revoke execute on function public.match_archived(uuid) from public, anon;
grant execute on function public.match_archived(uuid) to authenticated;

-- The captain archives early, once every player has paid for this match.
create function public.archive_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.matches; v_collector uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not public.is_captain(m.team_id) then perform public.deny('Only the captain can archive a match'); end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first'; end if;
  if m.archived_at is not null then return; end if;
  select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = m.team_id;
  if exists (select 1 from public.match_allocation(m.team_id) a
             where a.match_id = p_match and a.player_id <> v_collector and a.paid < a.amt) then
    raise exception 'Everyone has to pay for this match first. It archives by itself 14 days after finalizing';
  end if;
  update public.matches set archived_at = now() where id = p_match;
end;
$$;
revoke execute on function public.archive_match(uuid) from public, anon;
grant execute on function public.archive_match(uuid) to authenticated;

create or replace function public.reopen_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not public.is_manager(v_team) then perform public.deny('Only the captain or treasurer can reopen a match'); end if;
  if exists (select 1 from public.teams where id = v_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen the team first';
  end if;
  if public.match_archived(p_match) then
    raise exception 'This match is archived and can''t be reopened. Add an adjustment instead';
  end if;
  update public.matches set status = 'draft', finalized_at = null, updated_at = now()
   where id = p_match and status = 'finalized';
  if not found then raise exception 'This match isn''t finalized'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Adjustments
-- ---------------------------------------------------------------------------
create table public.match_adjustments (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references public.matches (id) on delete cascade,
  team_id      uuid not null references public.teams (id) on delete cascade,
  kind         text not null check (kind in ('extra', 'refund')),
  amount_paise bigint not null check (amount_paise > 0),
  category     public.expense_category not null,
  reason       text not null check (length(btrim(reason)) between 3 and 200),
  -- Extra cost: who paid for it. Refund: who received the money.
  paid_by      uuid not null references public.profiles (id),
  -- Each player's part, worked out when added: [{"player_id": …, "amount_paise": …}], all positive.
  shares       jsonb not null,
  status       text not null check (status in ('pending', 'questioned', 'counted', 'cancelled', 'corrected')),
  counts_from  timestamptz not null default now(),
  counted_at   timestamptz,
  corrects     uuid references public.match_adjustments (id),
  closed_at    timestamptz,
  closed_by    uuid references public.profiles (id) on delete set null,
  closed_note  text check (length(closed_note) <= 300),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index on public.match_adjustments (match_id);
create index on public.match_adjustments (status, counts_from) where status in ('pending', 'questioned');

create table public.adjustment_questions (
  id            uuid primary key default gen_random_uuid(),
  adjustment_id uuid not null references public.match_adjustments (id) on delete cascade,
  team_id       uuid not null references public.teams (id) on delete cascade,
  player_id     uuid not null references public.profiles (id),
  reason        text not null check (length(btrim(reason)) between 3 and 300),
  answer        text check (length(answer) <= 300),
  answered_at   timestamptz,
  withdrawn_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.adjustment_questions (adjustment_id);

-- Read only through match_adjustment_list() (below): as with costs, a player sees
-- only his own part, and only his own questions; the captain, treasurer and admin see all.
alter table public.match_adjustments enable row level security;
alter table public.adjustment_questions enable row level security;
revoke all on public.match_adjustments, public.adjustment_questions from anon, authenticated;

create trigger audit_match_adjustments after insert or update or delete on public.match_adjustments
  for each row execute function public.audit();
create trigger audit_adjustment_questions after insert or update or delete on public.adjustment_questions
  for each row execute function public.audit();

-- A counted adjustment is a cost line on the match (negative for a refund), so
-- every balance, payment and reminder picks it up with no special case.
alter table public.expenses add column adjustment_id uuid references public.match_adjustments (id) on delete cascade;
grant select (adjustment_id) on public.expenses to authenticated;
alter table public.expenses drop constraint expenses_amount_paise_check;
alter table public.expenses add constraint expenses_amount_paise_check
  check (amount_paise > 0 or (adjustment_id is not null and amount_paise <> 0));
alter table public.expense_shares drop constraint expense_shares_amount_paise_check;

-- Negative shares only on a refund's own line.
create function public.guard_share_sign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.amount_paise < 0 and not exists (select 1 from public.expenses e
                                          where e.id = new.expense_id and e.adjustment_id is not null) then
    raise exception 'A share can''t be negative';
  end if;
  return new;
end;
$$;
create trigger guard_share_sign before insert or update of amount_paise on public.expense_shares
  for each row execute function public.guard_share_sign();

-- Form leaves adjustments out (decided 15 Nov).
create or replace view public.score_dues as
  select s.player_id, m.team_id, m.id as match_id, m.finalized_at, sum(s.amount_paise)::bigint as amount_paise
  from public.expense_shares s
  join public.expenses e on e.id = s.expense_id and e.cover_for is null and e.adjustment_id is null
  join public.matches m on m.id = e.match_id and m.status = 'finalized'
  group by s.player_id, m.team_id, m.id, m.finalized_at
  having sum(s.amount_paise) > 0;
create or replace view public.score_credits as
  select e.paid_by as player_id, e.team_id, m.finalized_at as at, e.amount_paise
  from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
  where e.cover_for is null and e.adjustment_id is null
  union all
  select player_id, team_id, paid_at,
         case direction when 'in' then amount_paise else -amount_paise end
  from public.payments where status = 'confirmed' and method <> 'write_off';

-- The match's original cost (what "big" is measured against).
create function public.match_original_total(p_match uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_paise), 0)::bigint from public.expenses
  where match_id = p_match and adjustment_id is null and cover_for is null
$$;
revoke execute on function public.match_original_total(uuid) from public, anon;
grant execute on function public.match_original_total(uuid) to authenticated;

-- Puts a counted adjustment on the match's books.
create function public.count_adjustment(p_adj uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments; v_sign int; v_exp uuid;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found or a.counted_at is not null or a.status not in ('pending', 'questioned') then return; end if;
  v_sign := case a.kind when 'extra' then 1 else -1 end;
  insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by, adjustment_id)
  values (a.match_id, a.team_id, v_sign * a.amount_paise, a.category, left(a.reason, 200), a.paid_by, 'selected', a.created_by, a.id)
  returning id into v_exp;
  insert into public.expense_shares (expense_id, player_id, amount_paise)
  select v_exp, (x ->> 'player_id')::uuid, v_sign * (x ->> 'amount_paise')::bigint
  from jsonb_array_elements(a.shares) x where (x ->> 'amount_paise')::bigint > 0;
  update public.match_adjustments set status = 'counted', counted_at = now() where id = p_adj;
end;
$$;
revoke execute on function public.count_adjustment(uuid) from public, anon, authenticated;

-- Big extra costs whose 48 hours are up and nobody is questioning: they count now.
create function public.promote_adjustments() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select a.id from public.match_adjustments a
           where a.status = 'pending' and a.counts_from <= now()
           order by a.counts_from for update skip locked loop
    perform public.count_adjustment(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.promote_adjustments() from public, anon, authenticated;

-- The captain adds an extra cost or a refund to an archived match.
create function public.add_adjustment(
  p_match uuid, p_kind text, p_amount_paise bigint, p_category public.expense_category, p_reason text,
  p_paid_by uuid, p_players uuid[] default null, p_confirm_big boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  t        public.teams;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_players uuid[];
  v_shares jsonb;
  v_big    boolean;
  v_id     uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  select * into t from public.teams where id = m.team_id;
  if not public.is_captain(m.team_id) then perform public.deny('Only the captain can add adjustments'); end if;
  if t.closed_at is not null then raise exception 'This team is closed. Reopen the team first'; end if;
  if not public.match_archived(p_match) then
    raise exception 'Adjustments are for archived matches. Reopen this match to fix it instead';
  end if;
  if m.archived_at is null then update public.matches set archived_at = now() where id = p_match; end if;
  if p_kind not in ('extra', 'refund') then raise exception 'Choose extra cost or refund'; end if;
  if coalesce(p_amount_paise, 0) <= 0 then raise exception 'Enter an amount'; end if;
  if p_amount_paise % 100 <> 0 then raise exception 'Use whole rupees'; end if;
  if length(v_reason) < 3 then raise exception 'Write a reason players will see'; end if;
  if length(v_reason) > 200 then raise exception 'Keep the reason under 200 characters'; end if;
  if not exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_paid_by) then
    raise exception 'Pick who paid or received the money from the team';
  end if;

  -- Who shares it: the players picked (from who played), or everyone who played and wasn't waived.
  if p_players is null or cardinality(p_players) = 0 then
    select array_agg(mp.player_id) into v_players from public.match_participants mp where mp.match_id = p_match and not mp.waived;
  else
    select array_agg(distinct mp.player_id) into v_players from public.match_participants mp
    where mp.match_id = p_match and mp.player_id = any (p_players);
    if coalesce(cardinality(v_players), 0) <> (select count(distinct x) from unnest(p_players) x) then
      raise exception 'Only players who played this match can share it';
    end if;
  end if;
  if coalesce(cardinality(v_players), 0) = 0 then raise exception 'Pick at least one player'; end if;

  select jsonb_agg(jsonb_build_object('player_id', c.player_id, 'amount_paise', c.amount_paise) order by c.player_id)
    into v_shares
  from public.compute_split(p_amount_paise,
         (select jsonb_agg(jsonb_build_object('player_id', x, 'mode', 'normal')) from unnest(v_players) x),
         array[t.captain_id, p_paid_by]) c;

  v_big := p_kind = 'extra' and p_amount_paise > public.match_original_total(p_match);
  if v_big and not coalesce(p_confirm_big, false) then
    raise exception 'Check the amount: it''s more than the whole match cost';
  end if;

  insert into public.match_adjustments (match_id, team_id, kind, amount_paise, category, reason, paid_by, shares,
                                        status, counts_from, created_by)
  values (p_match, m.team_id, p_kind, p_amount_paise, p_category, v_reason, p_paid_by, v_shares,
          'pending', case when v_big then now() + interval '48 hours' else now() end, public.me())
  returning id into v_id;
  if not v_big then perform public.count_adjustment(v_id); end if;
  return v_id;
end;
$$;
revoke execute on function public.add_adjustment(uuid, text, bigint, public.expense_category, text, uuid, uuid[], boolean) from public, anon;
grant execute on function public.add_adjustment(uuid, text, bigint, public.expense_category, text, uuid, uuid[], boolean) to authenticated;

-- Before it counts: the captain cancels it (players are told).
create function public.cancel_adjustment(p_adj uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if not public.is_captain(a.team_id) then perform public.deny('Only the captain can do this'); end if;
  if a.status not in ('pending', 'questioned') then raise exception 'It already counts. Use "This was a mistake" instead'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Say why, for the players'; end if;
  update public.match_adjustments set status = 'cancelled', closed_at = now(), closed_by = public.me(), closed_note = left(btrim(p_note), 300)
   where id = p_adj;
end;
$$;
revoke execute on function public.cancel_adjustment(uuid, text) from public, anon;
grant execute on function public.cancel_adjustment(uuid, text) to authenticated;

-- After it counts: "This was a mistake" adds the exact opposite, linked to it.
create function public.correct_adjustment(p_adj uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments; v_id uuid;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if not public.is_captain(a.team_id) then perform public.deny('Only the captain can do this'); end if;
  if a.status <> 'counted' or a.corrects is not null then raise exception 'Only an adjustment that counts can be corrected'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Say what was wrong, for the players'; end if;
  insert into public.match_adjustments (match_id, team_id, kind, amount_paise, category, reason, paid_by, shares,
                                        status, counts_from, corrects, created_by)
  values (a.match_id, a.team_id, case a.kind when 'extra' then 'refund' else 'extra' end, a.amount_paise, a.category,
          left('Correction: ' || btrim(p_note), 200), a.paid_by, a.shares, 'pending', now(), a.id, public.me())
  returning id into v_id;
  perform public.count_adjustment(v_id);
  update public.match_adjustments set status = 'corrected', closed_at = now(), closed_by = public.me(),
         closed_note = left(btrim(p_note), 300) where id = p_adj;
  return v_id;
end;
$$;
revoke execute on function public.correct_adjustment(uuid, text) from public, anon;
grant execute on function public.correct_adjustment(uuid, text) to authenticated;

-- A player who shares a pending big extra cost questions it: it pauses.
create function public.question_adjustment(p_adj uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments; v_me uuid := public.require_me(); v_id uuid;
begin
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if not (a.shares @> jsonb_build_array(jsonb_build_object('player_id', v_me))) then
    perform public.deny('Only players who share it can question it');
  end if;
  if a.status not in ('pending', 'questioned') or (a.status = 'pending' and a.counts_from <= now()) then
    raise exception 'It already counts. Talk to your captain';
  end if;
  if exists (select 1 from public.adjustment_questions where adjustment_id = p_adj and player_id = v_me and withdrawn_at is null) then
    raise exception 'You''ve already questioned it';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say what looks wrong'; end if;
  insert into public.adjustment_questions (adjustment_id, team_id, player_id, reason)
  values (p_adj, a.team_id, v_me, left(btrim(p_reason), 300)) returning id into v_id;
  update public.match_adjustments set status = 'questioned' where id = p_adj and status = 'pending';
  return v_id;
end;
$$;
revoke execute on function public.question_adjustment(uuid, text) from public, anon;
grant execute on function public.question_adjustment(uuid, text) to authenticated;

-- The captain explains (the question stays open until the player withdraws it).
create function public.answer_question(p_question uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare q public.adjustment_questions;
begin
  select * into q from public.adjustment_questions where id = p_question;
  if not found then raise exception 'Question not found'; end if;
  if not public.is_captain(q.team_id) then perform public.deny('Only the captain can answer'); end if;
  if length(btrim(coalesce(p_answer, ''))) < 3 then raise exception 'Write your answer'; end if;
  update public.adjustment_questions set answer = left(btrim(p_answer), 300), answered_at = now() where id = p_question;
end;
$$;
revoke execute on function public.answer_question(uuid, text) from public, anon;
grant execute on function public.answer_question(uuid, text) to authenticated;

-- The player withdraws his question; with none left open, the 48 hours carry on
-- (and if they're over, it counts now).
create function public.withdraw_question(p_question uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.adjustment_questions;
begin
  select * into q from public.adjustment_questions where id = p_question for update;
  if not found or q.player_id <> public.require_me() then perform public.deny('Only the player who asked can withdraw it'); end if;
  if q.withdrawn_at is not null then return; end if;
  update public.adjustment_questions set withdrawn_at = now() where id = p_question;
  if not exists (select 1 from public.adjustment_questions where adjustment_id = q.adjustment_id and withdrawn_at is null) then
    update public.match_adjustments set status = 'pending' where id = q.adjustment_id and status = 'questioned';
    perform public.promote_adjustments();
  end if;
end;
$$;
revoke execute on function public.withdraw_question(uuid) from public, anon;
grant execute on function public.withdraw_question(uuid) to authenticated;

-- Still disagreed after the 48 hours: the admin settles it, with a note.
create function public.admin_settle_adjustment(p_adj uuid, p_count boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into a from public.match_adjustments where id = p_adj for update;
  if not found or a.status <> 'questioned' then raise exception 'Only a questioned extra cost can be settled'; end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Write a note for the team'; end if;
  update public.adjustment_questions set withdrawn_at = coalesce(withdrawn_at, now()) where adjustment_id = p_adj;
  if p_count then
    perform public.count_adjustment(p_adj);
    update public.match_adjustments set closed_note = left('Admin: ' || btrim(p_note), 300), closed_by = public.me() where id = p_adj;
  else
    update public.match_adjustments set status = 'cancelled', closed_at = now(), closed_by = public.me(),
           closed_note = left('Admin: ' || btrim(p_note), 300) where id = p_adj;
  end if;
  perform public.admin_log(a.team_id, 'admin_settle_adjustment', 'match_adjustments', p_adj,
    jsonb_build_object('counted', p_count, 'amount_paise', a.amount_paise));
end;
$$;
revoke execute on function public.admin_settle_adjustment(uuid, boolean, text) from public, anon;
grant execute on function public.admin_settle_adjustment(uuid, boolean, text) to authenticated;

-- A match's adjustments for its page.
create function public.match_adjustment_list(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_me uuid := public.me(); v_all boolean;
begin
  select team_id into v_team from public.matches where id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not (public.is_member(v_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  v_all := public.is_manager(v_team) or public.is_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'amount_paise', a.amount_paise, 'category', a.category, 'reason', a.reason,
      'paid_by_name', coalesce(pb.full_name, 'Former player'), 'status', a.status, 'counts_from', a.counts_from,
      'counted_at', a.counted_at, 'corrects', a.corrects, 'closed_note', a.closed_note, 'created_at', a.created_at,
      'players', jsonb_array_length(a.shares),
      'my_part', (select (x ->> 'amount_paise')::bigint from jsonb_array_elements(a.shares) x where (x ->> 'player_id')::uuid = v_me),
      'shares', case when v_all then (select jsonb_agg(jsonb_build_object('name', coalesce(sp.full_name, 'Former player'),
                                                                         'amount_paise', (x ->> 'amount_paise')::bigint) order by sp.full_name)
                                       from jsonb_array_elements(a.shares) x left join public.profiles sp on sp.id = (x ->> 'player_id')::uuid) end,
      'questions', coalesce((select jsonb_agg(jsonb_build_object(
                     'id', q.id, 'mine', q.player_id = v_me, 'asker', coalesce(qp.full_name, 'Former player'),
                     'reason', q.reason, 'answer', q.answer, 'withdrawn', q.withdrawn_at is not null, 'created_at', q.created_at)
                     order by q.created_at)
                   from public.adjustment_questions q left join public.profiles qp on qp.id = q.player_id
                   where q.adjustment_id = a.id and (v_all or q.player_id = v_me)), '[]'::jsonb))
      order by a.created_at)
    from public.match_adjustments a left join public.profiles pb on pb.id = a.paid_by
    where a.match_id = p_match), '[]'::jsonb);
end;
$$;
revoke execute on function public.match_adjustment_list(uuid) from public, anon;
grant execute on function public.match_adjustment_list(uuid) to authenticated;

-- For the captain's Home: extra costs his players have questioned.
create function public.my_questioned_adjustments()
returns table (match_id uuid, team_name text, reason text)
language sql stable security definer set search_path = public as $$
  select a.match_id, t.name, a.reason
  from public.match_adjustments a join public.teams t on t.id = a.team_id
  where a.status = 'questioned' and t.captain_id = public.me()
  order by a.created_at
$$;
revoke execute on function public.my_questioned_adjustments() from public, anon;
grant execute on function public.my_questioned_adjustments() to authenticated;

-- ---------------------------------------------------------------------------
-- WhatsApp: "your captain updated a match"
-- ---------------------------------------------------------------------------
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed'));

-- Who to tell and what, after the captain adds, cancels or corrects an adjustment
-- (or the admin settles one). Everyone who shares it except whoever made the change.
create function public.adjustment_message_data(p_adj uuid)
returns table (player_id uuid, team_id uuid, match_id uuid, phone text, first_name text, match_text text,
               change_text text, delta_paise bigint, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare a public.match_adjustments; v_sign int;
begin
  select * into a from public.match_adjustments where id = p_adj;
  if not found then raise exception 'Adjustment not found'; end if;
  if not (public.is_captain(a.team_id) or public.is_admin()) then perform public.deny('Only the captain can do this'); end if;
  -- What it does to each share now: added (+/-), or taken back (cancelled / corrected).
  v_sign := (case a.kind when 'extra' then 1 else -1 end) * (case when a.status in ('cancelled', 'corrected') then -1 else 1 end);
  return query
  select pr.id, a.team_id, a.match_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1),
         t.name || ': ' || to_char(m.match_date, 'FMDD Mon') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), ''),
         left(case
           when a.status = 'cancelled' then 'Cancelled: ' || a.reason || coalesce(' (' || a.closed_note || ')', '')
           when a.status = 'corrected' then 'Taken back: ' || a.reason || coalesce(' (' || a.closed_note || ')', '')
           when a.status in ('pending', 'questioned') then a.reason || ', counts from '
                || to_char(a.counts_from at time zone 'Asia/Kolkata', 'FMDD Mon') || ' unless questioned'
           else a.reason end, 300),
         (v_sign * (x ->> 'amount_paise')::bigint)::bigint,
         greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(a.team_id, pr.id) b), 0)
                     + case when a.status in ('pending', 'questioned') then (x ->> 'amount_paise')::bigint else 0 end)::bigint
  from jsonb_array_elements(a.shares) x
  join public.profiles pr on pr.id = (x ->> 'player_id')::uuid
  join public.matches m on m.id = a.match_id
  join public.teams t on t.id = a.team_id
  where pr.id <> coalesce(public.me(), '00000000-0000-0000-0000-000000000000'::uuid)
    and pr.phone is not null and pr.deleted_at is null and (x ->> 'amount_paise')::bigint > 0;
end;
$$;
revoke execute on function public.adjustment_message_data(uuid) from public, anon;
grant execute on function public.adjustment_message_data(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reminders: an extra cost's reminders start from when it counted
-- ---------------------------------------------------------------------------
create or replace function public.due_reminders()
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language sql stable security definer set search_path = public as $$
  with owed as (
    select t.id as team_id, t.name as team_name, b.player_id,
           (b.balance_paise - b.pending_claims_paise)::bigint as amt
    from public.teams t
    cross join lateral public.balances_for(t.id, null) b
    where t.auto_reminders and t.closed_at is null
      and b.player_id <> coalesce(t.treasurer_id, t.captain_id)
      and b.balance_paise - b.pending_claims_paise > 0
  ),
  oldest as (
    select distinct on (o.team_id, o.player_id) o.*, a.match_id,
           greatest(m.finalized_at,
                    coalesce((select max(ad.counted_at) from public.match_adjustments ad
                              where ad.match_id = m.id and ad.kind = 'extra' and ad.status = 'counted'
                                and ad.shares @> jsonb_build_array(jsonb_build_object('player_id', o.player_id))),
                             m.finalized_at)) as base_at
    from owed o
    join lateral public.match_allocation(o.team_id) a on a.player_id = o.player_id and a.paid < a.amt
    join public.matches m on m.id = a.match_id
    order by o.team_id, o.player_id, m.match_date, m.created_at, a.match_id
  ),
  staged as (
    select x.*, (case when now() - x.base_at >= interval '26 days' then 5
                      when now() - x.base_at >= interval '19 days' then 4
                      when now() - x.base_at >= interval '12 days' then 3
                      when now() - x.base_at >= interval '5 days' then 2
                      when now() - x.base_at >= interval '2 days' then 1
                      else 0 end) as stage
    from oldest x
  )
  select s.player_id, s.team_id, s.match_id, s.stage, s.amt, p.phone,
         split_part(btrim(p.full_name), ' ', 1), s.team_name
  from staged s
  join public.profiles p on p.id = s.player_id
  where s.stage > 0 and p.phone is not null and p.deleted_at is null
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.match_id = s.match_id and l.stage = s.stage and l.status = 'sent'
                      and l.created_at >= s.base_at)
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.created_at > now() - interval '20 hours')
  order by s.team_id, s.player_id;
$$;

-- ---------------------------------------------------------------------------
-- Admin: questioned extra costs still open after their 48 hours
-- ---------------------------------------------------------------------------
create or replace function public.admin_attention()
returns table (kind text, title text, detail text, team_id uuid, ref_id uuid, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select 'review'::text, 'Payment In Review for over 3 days', t.name || ': ' || p.full_name || ', ₹' || (pm.amount_paise / 100)::text,
           pm.team_id, pm.id, pm.created_at
    from public.payments pm join public.teams t on t.id = pm.team_id join public.profiles p on p.id = pm.player_id
    where pm.status = 'claimed' and pm.created_at < now() - interval '3 days'
    union all
    select 'captain', 'Captain can''t log in', t.name || ': ' || c.full_name || case when c.deleted_at is not null then ' (deleted)' else ' (not registered)' end,
           t.id, t.id, t.created_at
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and (c.auth_user_id is null or c.deleted_at is not null)
    union all
    select 'draft', 'Draft match not finalized for over 7 days', t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
           m.team_id, m.id, m.created_at
    from public.matches m join public.teams t on t.id = m.team_id
    where m.status = 'draft' and m.created_at < now() - interval '7 days'
    union all
    select 'deletion', 'Waiting to be deleted (still owes)', p.full_name, null::uuid, p.id, p.deletion_requested_at
    from public.profiles p
    where p.deletion_requested_at is not null and p.deleted_at is null
    union all
    select 'question', 'Extra cost questioned, still open', t.name || ': ' || a.reason || ', ₹' || (a.amount_paise / 100)::text,
           a.team_id, a.match_id, a.created_at
    from public.match_adjustments a join public.teams t on t.id = a.team_id
    where a.status = 'questioned' and a.counts_from <= now()
    order by 6;
end;
$$;

-- ---------------------------------------------------------------------------
-- Jobs: archive matches hourly; count big extra costs whose 48 hours are up
-- ---------------------------------------------------------------------------
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname in ('cricsplit-archive', 'cricsplit-adjustments');
  perform cron.schedule('cricsplit-archive', '7 * * * *', 'select public.archive_due_matches()');
  perform cron.schedule('cricsplit-adjustments', '*/10 * * * *', 'select public.promote_adjustments()');
exception when others then
  raise notice 'Archive and adjustment jobs not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- Matches already past 14 days are archived now.
select public.archive_due_matches();

-- =============================================================================
-- A second lock on the tables (agreed 16 Nov 2026)
--
-- Every table already has row security, and the app never writes to a table
-- directly: every change goes through a checked function. Supabase still hands
-- out broad table rights to "anon" (not logged in) and "authenticated"
-- (logged in) by default, which the row rules then block. This takes those
-- rights away too, so a mistake in a rule could never open a table:
--  * nobody but the database itself may insert, change, delete or empty a table;
--  * people who aren't logged in can't read any table;
--  * tables and sequences added later start with no rights at all (each
--    migration grants what it needs, as they already do).
-- Reads that logged-in players need (their own teams, matches and so on) keep
-- working: those are granted per table and guarded by row security.
-- =============================================================================

revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke select on all tables in schema public from anon;
revoke all on all sequences in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon;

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

-- =============================================================================
-- On-time streak (agreed 18 Nov 2026, with the Pavilion redesign)
--
-- "7 on time in a row" on the player's Form card: how many of their latest
-- match dues in a row were paid within 3 days of the match being finalized,
-- the same "on time" that Form uses (ON_TIME_DAYS in src/lib/money/payScore.ts).
--
-- Read-only. It reuses Form's own calculation (pay_grade_calc) on the same
-- inputs that refresh_pay_grade uses, and changes nothing: no money, no grades.
--   Newest first: a due still inside its 3 days (unpaid) or In Review is skipped
--   (not decided yet); the first late or overdue due, or a payment marked
--   "Not received", ends the streak.
-- Each player sees only their own streak.
-- =============================================================================

-- The three inputs Form is worked out from, for one player. Same queries as
-- refresh_pay_grade (20261114150000_write_off_cover.sql); a database test checks
-- that the grade worked out from these matches every stored grade.
create function public.pay_grade_inputs(p_player uuid, out dues jsonb, out credits jsonb, out marks jsonb)
language sql stable security definer set search_path = public as $$
  select
    (with d as (
       select team_id, match_id, finalized_at, amount_paise from public.score_dues where player_id = p_player
     ), f as (
       select team_id, sum(amount_paise) as amt, max(created_at) as at
       from public.payments
       where player_id = p_player and method = 'write_off' and direction = 'in' and status = 'confirmed'
         and write_off_kind = 'forgive'
       group by team_id
     ), r as (
       select d.*, coalesce(f.amt, 0) as famt,
              case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end as elig,
              sum(case when f.at is not null and d.finalized_at <= f.at then d.amount_paise else 0 end)
                over (partition by d.team_id order by d.finalized_at desc, d.match_id desc
                      rows between unbounded preceding and current row) as upto
       from d left join f on f.team_id = d.team_id
     ), left_over as (
       select team_id, match_id, finalized_at,
              amount_paise - least(elig, greatest(0, famt - (upto - elig))) as amount_paise
       from r
     )
     select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'match', match_id, 'at', finalized_at,
                                                  'amount', amount_paise)), '[]')
     from left_over where amount_paise > 0),
    (select coalesce(jsonb_agg(jsonb_build_object('team', team_id, 'at', at, 'amount', amount_paise, 'review', review) order by at), '[]')
       from (
         select e.team_id, m.finalized_at as at, e.amount_paise, false as review
         from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
         where e.paid_by = p_player and e.cover_for is null
         union all
         select team_id, paid_at, case direction when 'in' then amount_paise else -amount_paise end, status = 'claimed'
         from public.payments
         where player_id = p_player and status in ('confirmed', 'claimed') and method <> 'write_off'
       ) c),
    (select coalesce(jsonb_agg(rejected_at order by rejected_at), '[]')
       from public.payments where player_id = p_player and not_received)
$$;
revoke execute on function public.pay_grade_inputs(uuid) from public, anon, authenticated;

-- The streak from Form's inputs (pure calculation, like pay_grade_calc; tested directly).
create function public.on_time_streak_calc(p_dues jsonb, p_credits jsonb, p_marks jsonb, p_now timestamptz) returns int
language plpgsql volatile set search_path = public as $$
declare
  v_streak int := 0;
  r record;
begin
  -- Fills the session's temporary pg_resolved table (one row per due); nothing else is written.
  perform public.pay_grade_calc(p_dues, p_credits, p_marks, p_now);
  -- A payment marked "Not received" is a late mark, as in Form, so it ends the streak too.
  for r in
    select * from (
      select at, unpaid, in_review, days > 3 as late from pg_resolved
      union all
      select m::text::timestamptz, false, false, true
      from jsonb_array_elements_text(coalesce(p_marks, '[]')) m
    ) items
    order by at desc
  loop
    if r.in_review or (r.unpaid and not r.late) then continue; end if;
    exit when r.unpaid or r.late;
    v_streak := v_streak + 1;
  end loop;
  return v_streak;
end;
$$;
revoke execute on function public.on_time_streak_calc(jsonb, jsonb, jsonb, timestamptz) from public, anon, authenticated;

-- The signed-in player's current run of on-time payments (0 if none, null if not signed in).
create function public.my_on_time_streak() returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_in record;
begin
  if v_me is null then return null; end if;
  select * into v_in from public.pay_grade_inputs(v_me);
  return public.on_time_streak_calc(v_in.dues, v_in.credits, v_in.marks, now());
end;
$$;
revoke execute on function public.my_on_time_streak() from public, anon;
grant execute on function public.my_on_time_streak() to authenticated;

-- =============================================================================
-- Home: the bell and the Activity list (agreed 18 Nov 2026, Pavilion redesign)
--
-- Both read-only: nothing here changes money, payments, Form or announcements.
--
-- recent_announcements(): what the bell lists. The admin's announcements meant
-- for players (Home or both), from the last 90 days, newest first, at most 10,
-- with whether each is still showing. Read/unread is kept on each phone.
--
-- my_activity(): the signed-in player's latest money events, newest first:
--   due          a match's dues went live (finalized) and it has a share for you
--   in_review    a payment you submitted, waiting for approval
--   paid         a payment of yours that was approved
--   not_received a payment of yours marked Not received
--   paid_back    money the team paid back to you
--   to_approve   (if you collect a team's money) a player's payment waiting for you
-- Only your own events, plus payments waiting for you in teams you collect for,
-- which you can already see on that team's Payments screen.
-- =============================================================================

create function public.recent_announcements()
returns table (id uuid, title text, body text, created_at timestamptz, showing boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.title, a.body, a.created_at,
         a.ended_at is null and (a.ends_at is null or a.ends_at > now())
    from public.announcements a
   where public.me() is not null
     and a.place in ('both', 'home')
     and a.created_at > now() - interval '90 days'
   order by a.created_at desc
   limit 10
$$;
revoke execute on function public.recent_announcements() from public, anon;
grant execute on function public.recent_announcements() to authenticated;

create function public.my_activity(p_limit int default 12)
returns table (kind text, at timestamptz, team_id uuid, team_name text, match_id uuid, title text,
               amount_paise bigint, method text, pay_app text, who text)
language sql stable security definer set search_path = public as $$
  with me as (select public.me() as id),
  dues as (
    select 'due'::text as kind, m.finalized_at as at, m.team_id, t.name as team_name, m.id as match_id,
           coalesce('vs ' || nullif(btrim(m.opponent), ''), 'Match') as title,
           sum(s.amount_paise)::bigint as amount_paise, null::text as method, null::text as pay_app, null::text as who
      from me
      join public.expense_shares s on s.player_id = me.id
      join public.expenses e on e.id = s.expense_id
      join public.matches m on m.id = e.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
     group by m.id, m.finalized_at, m.team_id, t.name, m.opponent
    having sum(s.amount_paise) > 0
  ),
  mine as (
    select case
             when p.direction = 'out' then 'paid_back'
             when p.status = 'claimed' then 'in_review'
             when p.status = 'confirmed' then 'paid'
             else 'not_received'
           end,
           case
             when p.status = 'rejected' then coalesce(p.rejected_at, p.paid_at)
             when p.status = 'confirmed' and p.direction = 'in' then coalesce(p.confirmed_at, p.paid_at)
             else p.paid_at
           end,
           p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app, null::text
      from me
      join public.payments p on p.player_id = me.id and p.method <> 'write_off'
      join public.teams t on t.id = p.team_id
  ),
  waiting as (
    select 'to_approve', p.paid_at, p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app,
           pr.full_name
      from me
      join public.teams t on coalesce(t.treasurer_id, t.captain_id) = me.id and t.closed_at is null
      join public.payments p on p.team_id = t.id and p.status = 'claimed' and p.direction = 'in' and p.player_id <> me.id
      join public.profiles pr on pr.id = p.player_id
  )
  select * from (
    select * from dues
    union all select * from mine
    union all select * from waiting
  ) x
  where x.at is not null
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30)
$$;
revoke execute on function public.my_activity(int) from public, anon;
grant execute on function public.my_activity(int) to authenticated;

-- =============================================================================
-- Admin overview chart (agreed 18 Nov 2026, Pavilion redesign)
--
-- admin_weekly_money(p_weeks): money per week across every team, oldest first,
-- weeks starting Monday in Indian time, including weeks with nothing.
--   collected_paise  approved payments in (no write-offs), counted the same way as
--                    "Collected" in admin_overview(), by the week they were paid
--   dues_paise       match costs that went live: finalized matches' costs, by the
--                    week the match was finalized
-- Read-only, admins only (same check as the other admin numbers).
-- =============================================================================

create function public.admin_weekly_money(p_weeks int default 12)
returns table (week date, collected_paise bigint, dues_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  v_weeks int := least(greatest(coalesce(p_weeks, 12), 2), 52);
  v_this date := date_trunc('week', (now() at time zone 'Asia/Kolkata'))::date;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    with weeks as (
      select (v_this - 7 * g)::date as week from generate_series(0, v_weeks - 1) g
    ), paid as (
      select date_trunc('week', p.paid_at at time zone 'Asia/Kolkata')::date as week, sum(p.amount_paise) as amt
        from public.payments p
       where p.status = 'confirmed' and p.direction = 'in' and p.method <> 'write_off'
         and p.paid_at >= (v_this - 7 * (v_weeks - 1))::timestamp at time zone 'Asia/Kolkata'
       group by 1
    ), dues as (
      select date_trunc('week', m.finalized_at at time zone 'Asia/Kolkata')::date as week, sum(e.amount_paise) as amt
        from public.matches m
        join public.expenses e on e.match_id = m.id
       where m.status = 'finalized' and m.finalized_at is not null
         and m.finalized_at >= (v_this - 7 * (v_weeks - 1))::timestamp at time zone 'Asia/Kolkata'
       group by 1
    )
    select w.week, coalesce(paid.amt, 0)::bigint, coalesce(dues.amt, 0)::bigint
      from weeks w
      left join paid on paid.week = w.week
      left join dues on dues.week = w.week
     order by w.week;
end;
$$;
revoke execute on function public.admin_weekly_money(int) from public, anon;
grant execute on function public.admin_weekly_money(int) to authenticated;

-- =============================================================================
-- Automatic WhatsApp messages only for players who have logged in (agreed 19 Nov 2026)
--
-- A captain can add a player by name and number before that player has ever
-- used CricSplit. Such a player hasn't agreed to our Terms or privacy notice,
-- and WhatsApp's rules ask for people to opt in before a business messages
-- them. So from now on:
--  * automatic dues reminders go only to players who have logged in at least once;
--  * so do "amount changed" messages about extra costs and refunds.
-- The one team invite still goes to everyone a captain adds (it tells them
-- about the team), and a captain can still remind anyone from his own WhatsApp
-- with the Remind button. Nothing about money, dues or Form changes.
-- =============================================================================

create or replace function public.due_reminders()
returns table (player_id uuid, team_id uuid, match_id uuid, stage int, amount_paise bigint,
               phone text, first_name text, team_name text)
language sql stable security definer set search_path = public as $$
  with owed as (
    select t.id as team_id, t.name as team_name, b.player_id,
           (b.balance_paise - b.pending_claims_paise)::bigint as amt
    from public.teams t
    cross join lateral public.balances_for(t.id, null) b
    where t.auto_reminders and t.closed_at is null
      and b.player_id <> coalesce(t.treasurer_id, t.captain_id)
      and b.balance_paise - b.pending_claims_paise > 0
  ),
  oldest as (
    select distinct on (o.team_id, o.player_id) o.*, a.match_id,
           greatest(m.finalized_at,
                    coalesce((select max(ad.counted_at) from public.match_adjustments ad
                              where ad.match_id = m.id and ad.kind = 'extra' and ad.status = 'counted'
                                and ad.shares @> jsonb_build_array(jsonb_build_object('player_id', o.player_id))),
                             m.finalized_at)) as base_at
    from owed o
    join lateral public.match_allocation(o.team_id) a on a.player_id = o.player_id and a.paid < a.amt
    join public.matches m on m.id = a.match_id
    order by o.team_id, o.player_id, m.match_date, m.created_at, a.match_id
  ),
  staged as (
    select x.*, (case when now() - x.base_at >= interval '26 days' then 5
                      when now() - x.base_at >= interval '19 days' then 4
                      when now() - x.base_at >= interval '12 days' then 3
                      when now() - x.base_at >= interval '5 days' then 2
                      when now() - x.base_at >= interval '2 days' then 1
                      else 0 end) as stage
    from oldest x
  )
  select s.player_id, s.team_id, s.match_id, s.stage, s.amt, p.phone,
         split_part(btrim(p.full_name), ' ', 1), s.team_name
  from staged s
  join public.profiles p on p.id = s.player_id
  where s.stage > 0 and p.phone is not null and p.deleted_at is null
    and p.auth_user_id is not null   -- only players who have logged in (and so accepted the Terms)
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.match_id = s.match_id and l.stage = s.stage and l.status = 'sent'
                      and l.created_at >= s.base_at)
    and not exists (select 1 from public.message_log l
                    where l.template = 'dues_reminder' and l.player_id = s.player_id and l.team_id = s.team_id
                      and l.created_at > now() - interval '20 hours')
  order by s.team_id, s.player_id;
$$;

create or replace function public.adjustment_message_data(p_adj uuid)
returns table (player_id uuid, team_id uuid, match_id uuid, phone text, first_name text, match_text text,
               change_text text, delta_paise bigint, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare a public.match_adjustments; v_sign int;
begin
  select * into a from public.match_adjustments where id = p_adj;
  if not found then raise exception 'Adjustment not found'; end if;
  if not (public.is_captain(a.team_id) or public.is_admin()) then perform public.deny('Only the captain can do this'); end if;
  -- What it does to each share now: added (+/-), or taken back (cancelled / corrected).
  v_sign := (case a.kind when 'extra' then 1 else -1 end) * (case when a.status in ('cancelled', 'corrected') then -1 else 1 end);
  return query
  select pr.id, a.team_id, a.match_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1),
         t.name || ': ' || to_char(m.match_date, 'FMDD Mon') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), ''),
         left(case
           when a.status = 'cancelled' then 'Cancelled: ' || a.reason || coalesce(' (' || a.closed_note || ')', '')
           when a.status = 'corrected' then 'Taken back: ' || a.reason || coalesce(' (' || a.closed_note || ')', '')
           when a.status in ('pending', 'questioned') then a.reason || ', counts from '
                || to_char(a.counts_from at time zone 'Asia/Kolkata', 'FMDD Mon') || ' unless questioned'
           else a.reason end, 300),
         (v_sign * (x ->> 'amount_paise')::bigint)::bigint,
         greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(a.team_id, pr.id) b), 0)
                     + case when a.status in ('pending', 'questioned') then (x ->> 'amount_paise')::bigint else 0 end)::bigint
  from jsonb_array_elements(a.shares) x
  join public.profiles pr on pr.id = (x ->> 'player_id')::uuid
  join public.matches m on m.id = a.match_id
  join public.teams t on t.id = a.team_id
  where pr.id <> coalesce(public.me(), '00000000-0000-0000-0000-000000000000'::uuid)
    and pr.phone is not null and pr.deleted_at is null
    and pr.auth_user_id is not null   -- only players who have logged in (and so accepted the Terms)
    and (x ->> 'amount_paise')::bigint > 0;
end;
$$;

-- =============================================================================
-- Open match splits (agreed 19 Nov 2026, option B)
--
-- So nobody can quietly charge some players more than others, everyone who
-- played a match sees how that match was split:
--  * each player's share of each cost (including reduced fees and waivers,
--    which were already visible), and
--  * for a finalized match, whether each player has paid their share of it:
--    Paid, In Review, Part paid or Not paid (no amounts left, no dates).
-- Still private: phone numbers, UPI IDs, a player's total dues across matches
-- and his payment history (captain, treasurer and the player himself only).
-- =============================================================================

-- Shares: also readable by anyone who played in that share's match.
drop policy expense_shares_read on public.expense_shares;
create policy expense_shares_read on public.expense_shares for select to authenticated
  using (
    public.can_view_player(player_id)
    or exists (select 1 from public.expenses e where e.id = expense_id and public.is_manager(e.team_id))
    or exists (select 1 from public.expenses e
               join public.match_participants mp on mp.match_id = e.match_id
               where e.id = expense_id and mp.player_id = public.me())
  );

-- Per player, whether his share of this finalized match is paid. Payments clear
-- each player's oldest match first, the same way as everywhere else.
--   paid       his share of this match is covered
--   review     covered once a payment that's In Review is approved
--   part       some of it is covered
--   unpaid     none of it yet
--   collector  the treasurer (or captain): he collects, so he doesn't pay himself
create function public.match_paid_status(p_match uuid)
returns table (player_id uuid, status text)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status text; v_collector uuid;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not (public.is_admin() or public.is_manager(v_team)
          or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = public.me())) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  select a.player_id,
         case when a.player_id = v_collector then 'collector'
              when a.paid >= a.amt then 'paid'
              when a.paid_review >= a.amt then 'review'
              when a.paid > 0 then 'part'
              else 'unpaid' end
  from public.match_allocation(v_team) a
  where a.match_id = p_match;
end;
$$;
revoke execute on function public.match_paid_status(uuid) from public, anon;
grant execute on function public.match_paid_status(uuid) to authenticated;

-- =============================================================================
-- Security hardening (agreed 19 Nov 2026, fixes 1, 2, 3, 4 and 6)
--
-- 1. Clean text. Everything people type that others see is tidied before it's
--    saved: letters normalised (NFKC), hidden characters removed (zero-width,
--    direction marks, soft hyphens), line breaks, tabs and repeated spaces
--    squashed to one space. Names (players and teams) may not mix alphabets,
--    e.g. English letters with lookalike Russian or Greek ones. The same name
--    as someone else is still fine.
-- 2. No links where our WhatsApp messages repeat the text: player names, team
--    names, opponents, and the reasons on extra costs and refunds refuse web
--    addresses, email addresses and UPI IDs, so nobody can use CricSplit's
--    WhatsApp number to send people somewhere else.
-- 3. The reminder job's key is compared through a hash, so the time a wrong
--    guess takes says nothing about the real key.
-- 4. The two Form views run with the reader's own permissions, so they can
--    never skip the row rules, even if someone grants access to them later.
-- 6. Limits on repeated actions, per person: submitting payments for review,
--    adding players (each sends a WhatsApp invite), starting teams, adding
--    matches and questioning extra costs. The admin is not limited. Limits
--    live in rate_limits so they can be changed without new code.
-- Existing text is left as it is; the rules apply from the next save.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1 and 2: cleaning and checks
-- ---------------------------------------------------------------------------
-- Hidden characters: soft hyphen, Arabic letter mark, Mongolian vowel separator,
-- zero-width space/joiners, direction marks and embeddings, word joiner and
-- invisible operators, isolates, byte-order mark.
create function public.clean_line(p text) returns text
language sql immutable parallel safe set search_path = public as $$
  select btrim(regexp_replace(
           regexp_replace(normalize(p, NFKC),
             '[­؜᠎​-‏‪-‮⁠-⁤⁦-⁯﻿]', '', 'g'),
           '[[:space:][:cntrl:]]+', ' ', 'g'))
$$;

-- Announcements keep their line breaks (at most one empty line in a row).
create function public.clean_multiline(p text) returns text
language sql immutable parallel safe set search_path = public as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           normalize(p, NFKC),
           '[­؜᠎​-‏‪-‮⁠-⁤⁦-⁯﻿]', '', 'g'),
           '\r\n?', E'\n', 'g'),
           '[\u0001-\u0009\u000B-\u001F\u007F]+', ' ', 'g'),
           ' *\n *', E'\n', 'g'),
           '\n{3,}', E'\n\n', 'g'), E' \n')
$$;

-- A web address, an email address or a UPI ID.
create function public.has_link(p text) returns boolean
language sql immutable parallel safe set search_path = public as $$
  select coalesce(p, '') ~* '(https?:|www\.|upi:|[a-z0-9-]+\.(com|in|net|org|io|co|me|ly|xyz|app|link|info|biz|online|site|top|click|live|shop|store|pro|us|uk|gg|to|cc|tk|ai|dev)([^a-z0-9]|$)|[a-z0-9._-]{2,}@[a-z]{2,})'
$$;

-- English letters together with Greek or Cyrillic (Russian etc.) ones.
create function public.mixed_alphabets(p text) returns boolean
language sql immutable parallel safe set search_path = public as $$
  select coalesce(p, '') ~ '[A-Za-z]' and coalesce(p, '') ~ '[Ͱ-ϿЀ-ԯᴀ-ᵿ]'
$$;

-- A cleaned name: refused if empty, mixing alphabets or holding a link.
create function public.clean_name(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter a name'); end if;
  if public.mixed_alphabets(v) then
    perform public.deny('A name can''t mix alphabets, e.g. English letters with Russian or Greek ones');
  end if;
  if public.has_link(v) then perform public.deny('Web links, email addresses and UPI IDs aren''t allowed in a name'); end if;
  return v;
end;
$$;

-- Cleaned text that our WhatsApp messages repeat: no links.
create function public.clean_message_text(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if public.has_link(v) then
    perform public.deny('Web links, email addresses and UPI IDs aren''t allowed here: this text goes into WhatsApp messages');
  end if;
  return v;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['clean_line(text)', 'clean_multiline(text)', 'has_link(text)', 'mixed_alphabets(text)',
                           'clean_name(text)', 'clean_message_text(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

create function public.clean_profile_text() returns trigger language plpgsql set search_path = public as $$
begin
  if public.me() is null then
    -- A new login creating its own profile (e.g. a Google name): tidy it, never block signing up.
    new.full_name := coalesce(nullif(public.clean_line(new.full_name), ''), 'Player');
  else
    new.full_name := public.clean_name(new.full_name);
  end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of full_name on public.profiles
  for each row execute function public.clean_profile_text();

create function public.clean_team_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.name := public.clean_name(new.name);
  return new;
end $$;
create trigger a_clean_text before insert or update of name on public.teams
  for each row execute function public.clean_team_text();

create function public.clean_match_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.opponent is not null then new.opponent := nullif(public.clean_message_text(new.opponent), ''); end if;
  if new.venue is not null then new.venue := nullif(public.clean_line(new.venue), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of opponent, venue on public.matches
  for each row execute function public.clean_match_text();

create function public.clean_expense_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.description is not null then new.description := public.clean_line(new.description); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of description on public.expenses
  for each row execute function public.clean_expense_text();

create function public.clean_adjustment_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.reason is not null then new.reason := public.clean_message_text(new.reason); end if;
  if new.closed_note is not null then new.closed_note := public.clean_message_text(new.closed_note); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of reason, closed_note on public.match_adjustments
  for each row execute function public.clean_adjustment_text();

create function public.clean_question_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.reason is not null then new.reason := public.clean_line(new.reason); end if;
  if new.answer is not null then new.answer := public.clean_line(new.answer); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of reason, answer on public.adjustment_questions
  for each row execute function public.clean_question_text();

create function public.clean_waive_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.waive_reason is not null then new.waive_reason := nullif(public.clean_line(new.waive_reason), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of waive_reason on public.match_participants
  for each row execute function public.clean_waive_text();

create function public.clean_share_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.adjustment_reason is not null then new.adjustment_reason := nullif(public.clean_line(new.adjustment_reason), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of adjustment_reason on public.expense_shares
  for each row execute function public.clean_share_text();

create function public.clean_payment_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.note is not null then new.note := nullif(public.clean_line(new.note), ''); end if;
  if new.rejected_reason is not null then new.rejected_reason := nullif(public.clean_line(new.rejected_reason), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of note, rejected_reason on public.payments
  for each row execute function public.clean_payment_text();

create function public.clean_transfer_text() returns trigger language plpgsql set search_path = public as $$
begin
  if new.note is not null then new.note := nullif(public.clean_line(new.note), ''); end if;
  return new;
end $$;
create trigger a_clean_text before insert or update of note on public.money_transfers
  for each row execute function public.clean_transfer_text();

create function public.clean_announcement_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.title := public.clean_line(new.title);
  new.body := public.clean_multiline(new.body);
  return new;
end $$;
create trigger a_clean_text before insert or update of title, body on public.announcements
  for each row execute function public.clean_announcement_text();

-- ---------------------------------------------------------------------------
-- 3: the reminder key, compared through a hash
-- ---------------------------------------------------------------------------
create or replace function public.cron_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_key, '') <> ''
     and extensions.digest(p_key, 'sha256')
       = extensions.digest((select decrypted_secret from vault.decrypted_secrets where name = 'cricsplit_cron_key'), 'sha256')
$$;
revoke execute on function public.cron_key_ok(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4: views run with the reader's permissions
-- ---------------------------------------------------------------------------
alter view public.score_dues set (security_invoker = true);
alter view public.score_credits set (security_invoker = true);

-- ---------------------------------------------------------------------------
-- 6: limits on repeated actions
-- ---------------------------------------------------------------------------
create table public.rate_limits (
  action    text primary key,
  max_count int not null check (max_count > 0),
  per       interval not null
);
insert into public.rate_limits (action, max_count, per) values
  ('claim_payment', 10, interval '1 hour'),     -- "I've paid" for review
  ('add_player', 60, interval '1 hour'),        -- each sends a WhatsApp invite
  ('create_team', 5, interval '1 day'),
  ('create_match', 20, interval '1 day'),
  ('question', 10, interval '1 hour');          -- questioning an extra cost
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create table public.rate_events (
  actor  uuid not null,
  action text not null,
  at     timestamptz not null default now()
);
create index rate_events_lookup on public.rate_events (actor, action, at);
alter table public.rate_events enable row level security;
revoke all on public.rate_events from anon, authenticated;

create function public.rate_limit(p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); r public.rate_limits;
begin
  if v_me is null or public.is_admin_account() then return; end if;
  select * into r from public.rate_limits where action = p_action;
  if not found then return; end if;
  if (select count(*) from public.rate_events
      where actor = v_me and action = p_action and at > now() - r.per) >= r.max_count then
    perform public.deny('You''re doing that too often. Please wait a while and try again');
  end if;
  insert into public.rate_events (actor, action) values (v_me, p_action);
end;
$$;
revoke execute on function public.rate_limit(text) from public, anon, authenticated;

create function public.limit_claims() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'claimed' then perform public.rate_limit('claim_payment'); end if;
  return new;
end $$;
create trigger limit_actions before insert on public.payments
  for each row execute function public.limit_claims();

create function public.limit_add_player() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The captain joining his own new team isn't "adding a player".
  if new.player_id is distinct from public.me() then perform public.rate_limit('add_player'); end if;
  return new;
end $$;
create trigger limit_actions before insert on public.team_members
  for each row execute function public.limit_add_player();

create function public.limit_create_team() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.rate_limit('create_team');
  return new;
end $$;
create trigger limit_actions before insert on public.teams
  for each row execute function public.limit_create_team();

create function public.limit_create_match() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.rate_limit('create_match');
  return new;
end $$;
create trigger limit_actions before insert on public.matches
  for each row execute function public.limit_create_match();

create function public.limit_question() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.rate_limit('question');
  return new;
end $$;
create trigger limit_actions before insert on public.adjustment_questions
  for each row execute function public.limit_question();

do $f$
declare f text;
begin
  foreach f in array array['clean_profile_text()', 'clean_team_text()', 'clean_match_text()', 'clean_expense_text()',
    'clean_adjustment_text()', 'clean_question_text()', 'clean_waive_text()', 'clean_share_text()', 'clean_payment_text()',
    'clean_transfer_text()', 'clean_announcement_text()', 'limit_claims()', 'limit_add_player()', 'limit_create_team()',
    'limit_create_match()', 'limit_question()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $f$;

-- Keep two days of events.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-rate-events';
  perform cron.schedule('cricsplit-rate-events', '25 22 * * *',
    'delete from public.rate_events where at < now() - interval ''2 days''');
exception when others then
  raise notice 'Rate event clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- G1. Account safety: changing a UPI ID (owner agreed 23 Nov 2026)
--
-- A saved UPI ID is where team money goes, so:
--  * Changing or removing a saved UPI ID needs a fresh WhatsApp code to the
--    current number (or, for Google-only accounts, signing in with Google again)
--    in the last 10 minutes, the same check as deleting an account. Adding the
--    first UPI ID doesn't. Adding one again after removing it counts as a change.
--  * Every change is in the activity log (no UPI IDs in it, not even masked).
--  * The player gets a notice on WhatsApp and by email. The notice is queued
--    here, so it goes out even if someone calls the database directly; the app
--    sends it straight away and the daily run sends anything still waiting.
--  * For 48 hours after a collector's change, the Pay screen tells players to
--    check with the treasurer before paying.
-- =============================================================================

alter table public.profiles add column upi_changed_at timestamptz;

-- Notices waiting to be sent (WhatsApp + email). No UPI IDs, numbers or emails
-- are stored here: they're looked up when the notice is sent.
create table public.account_notices (
  id         bigserial primary key,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('upi_changed', 'upi_removed')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index on public.account_notices (player_id) where claimed_at is null;
alter table public.account_notices enable row level security;   -- no policies: only through the functions below
revoke all on public.account_notices from anon, authenticated;

-- The message log now has emails too, and account notices (no team).
alter table public.message_log add column channel text not null default 'whatsapp'
  check (channel in ('whatsapp', 'email'));
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed'));

-- ---------------------------------------------------------------------------
-- Saving your details
-- ---------------------------------------------------------------------------
create or replace function public.update_my_profile(
  p_full_name text, p_upi_id text, p_player_types text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_upi text := nullif(btrim(coalesce(p_upi_id, '')), '');
  v_old text;
  v_changed_before timestamptz;
  v_kind text;
begin
  if v_upi is not null and v_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$' then
    raise exception 'That UPI ID doesn''t look right. It should look like name@okaxis';
  end if;
  select public.decrypt_upi(upi_enc), upi_changed_at into v_old, v_changed_before
    from public.profiles where id = v_me for update;

  -- Upper/lower case doesn't make a different UPI ID.
  v_kind := case
    when v_old is not null and v_upi is null then 'upi_removed'
    when v_old is not null and lower(v_old) <> lower(v_upi) then 'upi_changed'
    when v_old is null and v_upi is not null and v_changed_before is not null then 'upi_changed'
    when v_old is null and v_upi is not null then 'upi_added'
  end;
  if v_kind in ('upi_changed', 'upi_removed') and not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp to change your UPI ID';
  end if;

  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = case when v_kind is null then upi_id else public.mask_upi(v_upi) end,
         upi_enc = case when v_kind is null then upi_enc
                        when v_upi is null then null
                        else extensions.pgp_sym_encrypt(v_upi, public.upi_key()) end,
         upi_changed_at = case when v_kind in ('upi_changed', 'upi_removed') then now() else upi_changed_at end,
         player_types = case
           when p_player_types is null then player_types
           else (select coalesce(array_agg(distinct t order by t), '{}') from unnest(p_player_types) t)
         end
   where id = v_me;

  if v_kind is not null then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (null, v_me, v_kind, 'profiles', v_me, null);
  end if;
  if v_kind in ('upi_changed', 'upi_removed') then
    insert into public.account_notices (player_id, kind) values (v_me, v_kind);
  end if;
end;
$$;

-- Profile screen: does changing my UPI ID need a code right now?
create function public.my_upi_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code_needed', p.upi_enc is not null or p.upi_changed_at is not null,
    'confirmed', public.recently_signed_in()
  )
  from public.profiles p where p.id = public.require_me()
$$;

-- Pay screen: when this player's UPI ID was changed, if in the last 48 hours.
-- Only for someone who may see the real ID to pay (same rule as upi_for_payment).
create function public.upi_recently_changed(p_team uuid, p_player uuid) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare v_at timestamptz;
begin
  if public.upi_for_payment(p_team, p_player) is null then return null; end if;
  select upi_changed_at into v_at from public.profiles
   where id = p_player and upi_enc is not null and upi_changed_at > now() - interval '48 hours';
  return v_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sending the notices
-- ---------------------------------------------------------------------------
-- Takes the waiting notices: your own (just after a change), or everyone's for
-- the daily run (with its key). Each is taken once, so it's sent once.
create function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phone text, email text)
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key);
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  return query
    with taken as (
      update public.account_notices n set claimed_at = now()
       where n.claimed_at is null and (v_all or n.player_id = v_me)
      returning n.id, n.player_id, n.kind, n.created_at
    )
    select t.id, t.player_id, t.kind, t.created_at,
           split_part(btrim(p.full_name), ' ', 1),
           p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null)
    from taken t join public.profiles p on p.id = t.player_id
    order by t.id;
end;
$$;

-- Records how a notice went, on each channel. Only for a notice that was taken.
create function public.log_account_notice(
  p_notice bigint, p_channel text, p_status text, p_detail text default null, p_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid;
begin
  select player_id into v_player from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or v_player = public.me()) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail)
  values ('account_changed', p_channel, v_player, p_status, left(p_detail, 300));
end;
$$;

-- The admin's message log shows email notices as their own kind.
create or replace function public.admin_messages(p_limit int default 50, p_offset int default 0)
returns table (id bigint, created_at timestamptz, template text, player_name text, team_name text, stage int,
               amount_paise bigint, status text, detail text, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select l.id, l.created_at, l.template || case when l.channel = 'email' then '_email' else '' end,
           coalesce(p.full_name, 'Former player'), t.name, l.stage, l.amount_paise,
           l.status, l.detail, count(*) over ()
    from public.message_log l
    left join public.profiles p on p.id = l.player_id
    left join public.teams t on t.id = l.team_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;

-- Keep sent notices for a year (the message log keeps the results).
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-account-notices';
  perform cron.schedule('cricsplit-account-notices', '20 22 * * *',
    'delete from public.account_notices where claimed_at < now() - interval ''12 months''');
exception when others then
  raise notice 'Account notice clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

revoke execute on function public.my_upi_status() from public, anon;
revoke execute on function public.upi_recently_changed(uuid, uuid) from public, anon;
revoke execute on function public.claim_account_notices(text) from public;
revoke execute on function public.log_account_notice(bigint, text, text, text, text) from public;
grant execute on function public.my_upi_status() to authenticated;
grant execute on function public.upi_recently_changed(uuid, uuid) to authenticated;
-- anon too: the daily run has no logged-in user and proves itself with the key.
grant execute on function public.claim_account_notices(text) to anon, authenticated;
grant execute on function public.log_account_notice(bigint, text, text, text, text) to anon, authenticated;

-- =============================================================================
-- G2-G4. Account safety: email and login number changes (owner agreed 23 Nov 2026)
--
-- A change is confirmed by the OTHER channel as well as the new one, so someone
-- holding only an unlocked phone (which also has its WhatsApp), or only an inbox,
-- can't take an account. The rules are in triggers on Supabase's own login table
-- (auth.users), so they hold even when Supabase is called directly.
--
-- G2 Email
--  * Adding or changing an email needs a fresh WhatsApp code (or login) in the
--    last 10 minutes. Changing one also needs the links to the old and new
--    addresses (Supabase's "secure email change", already on).
--  * An email verified by a link from now on is "trusted" (usable for a number
--    change) 7 days after it's verified. Google emails, and emails verified
--    before this, are trusted at once (decided).
--  * A pending email can be cancelled.
-- G3 Number change
--  * Needs a trusted, verified email: we email a link to it (only the server can
--    make one), then a WhatsApp code goes to the NEW number. The old number isn't
--    needed (a lost SIM is fine).
--  * No code is sent, and the change can't complete, unless the link for that
--    exact number was tapped in the last 15 minutes.
--  * Which new numbers are allowed: see check_new_number().
--  * The profile always follows the login number (fixes the old bug where it
--    stayed on the old number).
--  * Sign-ups (and number changes) onto a former number only bring the old
--    record back after a "Give up"; a clean delete's history is restored only by
--    the admin on request (decided 23 Nov; replaces A.3 for clean deletions).
-- G4 After any change
--  * Notices to the old and new number and email (WhatsApp + email).
--  * Every other login is signed out.
--  * One change of each kind per 7 days.
--  * The old number is held for 7 days: no sign-up and no change onto it.
--  * The admin can undo a change within 7 days (logged in Activity).
-- =============================================================================

-- Our own record of each login's email trust and last changes. -------------------
create table public.login_security (
  auth_user_id      uuid primary key references auth.users (id) on delete cascade,
  email_verified_at timestamptz,
  email_trusted_at  timestamptz,
  email_changed_at  timestamptz,
  phone_changed_at  timestamptz
);
alter table public.login_security enable row level security;  -- no policies: read through functions
revoke all on public.login_security from anon, authenticated;

-- Verified before this change (by Google or by link): trusted now (decided).
insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at)
select id, email_confirmed_at, now() from auth.users
where email_confirmed_at is not null and nullif(email, '') is not null
on conflict (auth_user_id) do nothing;

-- A number change waiting for its email link. Only a hash of the link's token is kept.
create table public.contact_change_requests (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('phone')),
  target       text not null,
  token_hash   text not null unique,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '1 hour',
  confirmed_at timestamptz,
  used_at      timestamptz,
  cancelled_at timestamptz
);
create index on public.contact_change_requests (auth_user_id, created_at desc);
alter table public.contact_change_requests enable row level security;
revoke all on public.contact_change_requests from anon, authenticated;

-- Numbers just moved off an account: held for 7 days (fingerprint only).
create table public.held_numbers (
  fingerprint text primary key,
  until       timestamptz not null
);
alter table public.held_numbers enable row level security;
revoke all on public.held_numbers from anon, authenticated;

-- Each completed change, for the admin's undo (7 days). The old and new values are
-- encrypted and wiped after 7 days.
create table public.contact_changes (
  id           bigserial primary key,
  auth_user_id uuid references auth.users (id) on delete cascade,
  profile_id   uuid references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('phone', 'email')),
  old_enc      bytea,
  new_enc      bytea,
  changed_at   timestamptz not null default now(),
  undone_at    timestamptz,
  undone_by    uuid references public.profiles (id) on delete set null
);
create index on public.contact_changes (changed_at desc);
alter table public.contact_changes enable row level security;
revoke all on public.contact_changes from anon, authenticated;

-- Notices for number and email changes go to more than one place.
alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added'));
alter table public.account_notices add column phones text[], add column emails text[];

-- CricSplit's own WhatsApp number can't be anyone's login.
create function public.cricsplit_number() returns text language sql immutable as $$ select '919205701105' $$;

-- Is this a number change being undone by the admin? (Skips the guards.)
create function public.admin_undoing() returns boolean language sql stable as $$
  select coalesce(current_setting('cricsplit.admin_undo', true), '') = 'on'
$$;

-- -----------------------------------------------------------------------------
-- Which new numbers are allowed (G3 table). Raises a friendly reason, or returns
-- the id of an empty captain-added placeholder to remove (null if none).
-- -----------------------------------------------------------------------------
create function public.check_new_number(p_auth uuid, p_phone text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_current text;
  p public.profiles;
begin
  select nullif(phone, '') into v_current from auth.users where id = p_auth;
  if v_phone = v_current then raise exception 'That''s already your number'; end if;
  if v_phone = public.cricsplit_number() then raise exception 'This number can''t be used'; end if;
  -- Another login (one that finished signing in, or is linked to a player).
  if exists (select 1 from auth.users u where u.phone = v_phone and u.id <> p_auth
             and (u.phone_confirmed_at is not null or u.email_confirmed_at is not null
                  or exists (select 1 from public.profiles where auth_user_id = u.id)))
     or exists (select 1 from public.held_numbers where fingerprint = public.phone_fingerprint(v_phone) and until > now()) then
    raise exception 'This number can''t be used';
  end if;
  select * into p from public.profiles where phone = v_phone;
  if not found then return null; end if;
  -- Another account (active, or waiting to be deleted). Never say whose.
  if p.auth_user_id is not null or p.deleted_at is not null then raise exception 'This number can''t be used'; end if;
  -- Captain-added, never logged in: fine if it's empty; otherwise the admin merges.
  if exists (select 1 from public.match_participants where player_id = p.id)
     or exists (select 1 from public.expense_shares where player_id = p.id)
     or exists (select 1 from public.expenses where paid_by = p.id)
     or exists (select 1 from public.payments where player_id = p.id)
     or exists (select 1 from public.money_transfers where p.id in (from_player, to_player))
     or exists (select 1 from public.match_adjustments where paid_by = p.id) then
    raise exception 'This number has team records. Contact us at hello@cricsplit.com and we''ll move them to your account';
  end if;
  return p.id;
end;
$$;

-- Email states for a login: none / unverified / verified (+ when it's trusted).
create function public.email_state(p_auth uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'state', case when u.email_confirmed_at is not null and nullif(u.email, '') is not null then 'verified'
                  when nullif(u.email_change, '') is not null or nullif(u.email, '') is not null then 'unverified'
                  else 'none' end,
    'email', case when u.email_confirmed_at is not null then public.mask_email(nullif(u.email, '')) end,
    'trusted_from', case when u.email_confirmed_at is not null and nullif(u.email, '') is not null
                         then coalesce(s.email_trusted_at, u.email_confirmed_at + interval '7 days') end
  )
  from auth.users u left join public.login_security s on s.auth_user_id = u.id
  where u.id = p_auth
$$;

-- -----------------------------------------------------------------------------
-- Guards on Supabase's login table
-- -----------------------------------------------------------------------------
create function public.guard_contact_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old_phone text := nullif(old.phone, '');
  v_new_phone text := nullif(new.phone, '');
  v_target text := nullif(regexp_replace(coalesce(new.phone_change, ''), '\D', '', 'g'), '');
  s public.login_security;
begin
  if public.admin_undoing() then return new; end if;
  select * into s from public.login_security where auth_user_id = new.id;

  -- G2: a new email (added or changed) needs a fresh WhatsApp code or login.
  if nullif(new.email_change, '') is not null and new.email_change is distinct from old.email_change then
    if new.last_sign_in_at is null or new.last_sign_in_at <= now() - interval '10 minutes' then
      raise exception 'Confirm it''s you first: enter the code we send on WhatsApp' using errcode = '42501';
    end if;
    if s.email_changed_at > now() - interval '7 days' then
      raise exception 'You can change your email again from %',
        to_char((s.email_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY') using errcode = '42501';
    end if;
  end if;

  -- G3: asking for a code to a new number, on a login that already has a confirmed
  -- one, needs the email link for that exact number tapped in the last 15 minutes.
  if v_target is not null and new.phone_change is distinct from old.phone_change
     and v_old_phone is not null and old.phone_confirmed_at is not null then
    if not exists (select 1 from public.contact_change_requests
                   where auth_user_id = new.id and kind = 'phone' and target = v_target
                     and confirmed_at > now() - interval '15 minutes' and used_at is null and cancelled_at is null) then
      raise exception 'Tap the link we emailed you first, then ask for the code' using errcode = '42501';
    end if;
  end if;

  -- G3: the number change itself (the code was entered).
  if v_new_phone is distinct from v_old_phone and v_old_phone is not null and old.phone_confirmed_at is not null then
    if v_new_phone is null then raise exception 'A login number can''t be removed' using errcode = '42501'; end if;
    update public.contact_change_requests set used_at = now()
     where id = (select id from public.contact_change_requests
                 where auth_user_id = new.id and kind = 'phone' and target = v_new_phone
                   and confirmed_at > now() - interval '30 minutes' and used_at is null and cancelled_at is null
                 order by confirmed_at desc limit 1);
    if not found then
      raise exception 'Tap the link we emailed you first, then ask for the code' using errcode = '42501';
    end if;
    if s.phone_changed_at > now() - interval '7 days' then
      raise exception 'You can change your number again from %',
        to_char((s.phone_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY') using errcode = '42501';
    end if;
    perform public.check_new_number(new.id, v_new_phone);   -- first to confirm wins; raises otherwise
  end if;
  return new;
end;
$$;
create trigger guard_contact_change before update of phone, phone_change, email_change on auth.users
  for each row execute function public.guard_contact_change();

-- -----------------------------------------------------------------------------
-- After a number change (called from handle_auth_user)
-- -----------------------------------------------------------------------------
create function public.after_number_change(p_auth uuid, p_old text, p_new text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
  v_placeholder uuid;
  v_email text;
begin
  select id into v_me from public.profiles where auth_user_id = p_auth;
  if v_me is null then return; end if;

  -- An empty captain-added placeholder for the new number is removed (he joins no teams).
  select id into v_placeholder from public.profiles
   where phone = p_new and auth_user_id is null and deleted_at is null and id <> v_me;
  if v_placeholder is not null then
    delete from public.team_members where player_id = v_placeholder;
    delete from public.profiles where id = v_placeholder;
  end if;
  -- The profile always follows the login number.
  update public.profiles set phone = p_new, verified_at = coalesce(verified_at, now()) where id = v_me;

  -- A former number that left a "Give up" brings that record (Form and hold) back.
  perform public.restore_former(v_me, p_new);

  -- G4: hold the old number for 7 days, sign out every login, notices, log.
  insert into public.held_numbers (fingerprint, until) values (public.phone_fingerprint(p_old), now() + interval '7 days')
  on conflict (fingerprint) do update set until = excluded.until;
  insert into public.login_security (auth_user_id, phone_changed_at) values (p_auth, now())
  on conflict (auth_user_id) do update set phone_changed_at = now();
  insert into public.contact_changes (auth_user_id, profile_id, kind, old_enc, new_enc)
  values (p_auth, v_me, 'phone', extensions.pgp_sym_encrypt(p_old, public.upi_key()), extensions.pgp_sym_encrypt(p_new, public.upi_key()));
  delete from auth.sessions where user_id = p_auth
    and created_at < now() - interval '5 seconds';   -- not the one the code just opened
  select nullif(email, '') into v_email from auth.users where id = p_auth and email_confirmed_at is not null;
  insert into public.account_notices (player_id, kind, phones, emails)
  values (v_me, 'phone_changed', array[p_old, p_new], case when v_email is null then '{}' else array[v_email] end);
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, 'phone_changed', 'profiles', v_me, null);
end;
$$;

-- Sign-ups, logins and number changes keep each profile on its login number.
create or replace function public.handle_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_phone     text := nullif(new.phone, '');
  v_confirmed boolean := new.phone_confirmed_at is not null or new.email_confirmed_at is not null;
  v_current   uuid;
  v_claimable uuid;
  v_name      text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    'Player');
begin
  if not v_confirmed then return new; end if;
  if new.phone_confirmed_at is null then v_phone := null; end if;

  -- G3: a confirmed login number changed to another one.
  if tg_op = 'UPDATE' and v_phone is not null and nullif(old.phone, '') is not null
     and old.phone_confirmed_at is not null and v_phone <> old.phone then
    if public.admin_undoing() then
      update public.profiles set phone = v_phone where auth_user_id = new.id;
    else
      perform public.after_number_change(new.id, old.phone, v_phone);
    end if;
    return new;
  end if;

  select id into v_current from public.profiles where auth_user_id = new.id;
  if v_phone is not null then
    select id into v_claimable from public.profiles
    where phone = v_phone and auth_user_id is null;
  end if;

  if v_current is null then
    if v_claimable is not null then
      -- Claim the profile a captain created for this number.
      update public.profiles
         set auth_user_id = new.id, verified_at = now()
       where id = v_claimable;
    else
      insert into public.profiles (auth_user_id, full_name, phone, verified_at)
      values (new.id, v_name, v_phone, now())
      on conflict (phone) do nothing;
    end if;
    select id into v_current from public.profiles where auth_user_id = new.id;
    perform public.restore_former(v_current, v_phone);
    return new;
  end if;

  -- Existing login (e.g. a Google user) has just verified its first phone number.
  if v_phone is not null then
    if v_claimable is not null then
      -- Move the login onto the captain-created profile if the current one is
      -- still empty (no teams, no money). Otherwise leave both alone; an admin
      -- can merge them.
      if not exists (select 1 from public.team_members where player_id = v_current)
         and not exists (select 1 from public.payments where player_id = v_current)
         and not exists (select 1 from public.expenses where paid_by = v_current) then
        delete from public.profiles where id = v_current;
        update public.profiles
           set auth_user_id = new.id, verified_at = now()
         where id = v_claimable;
        v_current := v_claimable;
      end if;
    else
      update public.profiles set phone = v_phone
       where id = v_current and (phone is null or phone <> v_phone)
         and not exists (select 1 from public.profiles where phone = v_phone);
    end if;
    perform public.restore_former(v_current, v_phone);
  end if;
  return new;
end;
$$;

-- Only a "Give up" brings a former number's record back automatically (decided 23 Nov).
create or replace function public.restore_former(p_profile uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v_former uuid;
begin
  if p_profile is null or p_phone is null then return; end if;
  select profile_id into v_former from public.former_numbers
   where fingerprint = public.phone_fingerprint(p_phone) and expires_at > now();
  if v_former is null or v_former = p_profile then return; end if;
  if not exists (select 1 from public.payments
                 where player_id = v_former and method = 'write_off' and direction = 'in'
                   and status = 'confirmed' and write_off_kind = 'give_up') then
    return;   -- a clean delete: the admin restores it if the player asks
  end if;
  begin
    perform public.merge_profiles(p_profile, v_former, 'restore_former_player');
    delete from public.former_numbers where profile_id = p_profile;
  exception when others then
    -- Never block a sign-up over this; the admin can merge by hand.
    raise warning 'Could not restore former player % into %: %', v_former, p_profile, sqlerrm;
  end;
end;
$$;

-- After an email is added or changed (its link tapped), or a Google login arrives.
create function public.after_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
  v_old text := case when tg_op = 'UPDATE' and old.email_confirmed_at is not null then nullif(old.email, '') end;
  v_new text := nullif(new.email, '');
  v_google boolean := coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
                      or coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google';
  v_phone text;
begin
  if new.email_confirmed_at is null or v_new is null then return new; end if;
  if tg_op = 'UPDATE' and v_new is not distinct from v_old then return new; end if;
  if public.admin_undoing() then
    insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at) values (new.id, now(), now())
    on conflict (auth_user_id) do update set email_verified_at = now(), email_trusted_at = now();
    return new;
  end if;

  -- Google vouches for its own emails; a link-verified one is trusted after 7 days.
  insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at, email_changed_at)
  values (new.id, now(), case when v_google and tg_op = 'INSERT' then now() else now() + interval '7 days' end,
          case when v_old is not null then now() end)   -- a first email isn't a change
  on conflict (auth_user_id) do update
    set email_verified_at = now(), email_trusted_at = excluded.email_trusted_at,
        email_changed_at = coalesce(excluded.email_changed_at, login_security.email_changed_at);
  if tg_op = 'INSERT' then return new; end if;

  -- G4: notices to the old and new email and the number, sign out every login, log.
  select id into v_me from public.profiles where auth_user_id = new.id;
  if v_me is null then return new; end if;
  v_phone := case when new.phone_confirmed_at is not null then nullif(new.phone, '') end;
  if v_old is not null then
    insert into public.contact_changes (auth_user_id, profile_id, kind, old_enc, new_enc)
    values (new.id, v_me, 'email', extensions.pgp_sym_encrypt(v_old, public.upi_key()), extensions.pgp_sym_encrypt(v_new, public.upi_key()));
  end if;
  delete from auth.sessions where user_id = new.id
    and created_at < now() - interval '5 seconds';   -- not the one the link just opened
  insert into public.account_notices (player_id, kind, phones, emails)
  values (v_me, case when v_old is null then 'email_added' else 'email_changed' end,
          case when v_phone is null then '{}' else array[v_phone] end,
          array_remove(array[v_old, v_new], null));
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, case when v_old is null then 'email_added' else 'email_changed' end, 'profiles', v_me, null);
  return new;
end;
$$;
create trigger after_email_change after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.after_email_change();

-- A held number can't sign up for 7 days (whatever the sign-ups switch says).
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
begin
  if v_phone is not null and exists (select 1 from public.held_numbers
                                     where fingerprint = public.phone_fingerprint(v_phone) and until > now()) then
    raise exception 'This number can''t be used yet' using errcode = '42501';
  end if;
  if public.app_open('signups_open') then return new; end if;
  if v_phone is not null and (
       exists (select 1 from public.profiles where phone = v_phone and deleted_at is null)
    or exists (select 1 from public.former_numbers
               where fingerprint = public.phone_fingerprint(v_phone) and expires_at > now())) then
    return new;
  end if;
  raise exception 'New sign-ups are paused' using errcode = '42501';
end;
$$;

-- -----------------------------------------------------------------------------
-- Number change, step by step (the app's /profile/number screen)
-- -----------------------------------------------------------------------------
-- Where the player stands: email state, a change in progress, when the next one is allowed.
create function public.my_number_change() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_auth uuid := auth.uid();
  v_me uuid := public.me();
  r public.contact_change_requests;
  s public.login_security;
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  select * into s from public.login_security where auth_user_id = v_auth;
  select * into r from public.contact_change_requests
   where auth_user_id = v_auth and kind = 'phone' and used_at is null and cancelled_at is null
     and (expires_at > now() or confirmed_at > now() - interval '15 minutes')
   order by created_at desc limit 1;
  return jsonb_build_object(
    'email', public.email_state(v_auth),
    'deletion_pending', (select deletion_requested_at is not null from public.profiles where id = v_me),
    'next_allowed', case when s.phone_changed_at > now() - interval '7 days' then s.phone_changed_at + interval '7 days' end,
    'request', case when r.id is null then null else jsonb_build_object(
      'target', r.target, 'confirmed', r.confirmed_at is not null,
      'code_until', r.confirmed_at + interval '15 minutes', 'link_until', r.expires_at) end
  );
end;
$$;

-- Starts a change: checks everything, then returns a one-time token for the
-- email link. Only the server can call it (it holds the key), so nobody can make
-- the link without receiving the email.
create function public.request_number_change(p_new_phone text, p_key text)
returns table (token text, email text, first_name text, target text)
language plpgsql security definer set search_path = public as $$
declare
  v_auth uuid := auth.uid();
  v_me uuid := public.me();
  v_phone text;
  v_email jsonb;
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  s public.login_security;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if v_me is null then perform public.deny('Please sign in first'); end if;
  if (select deletion_requested_at is not null from public.profiles where id = v_me) then
    raise exception 'Your account is waiting to be deleted. Cancel that first, then change your number';
  end if;
  v_email := public.email_state(v_auth);
  if v_email ->> 'state' = 'none' then raise exception 'Add & verify your email first'; end if;
  if v_email ->> 'state' = 'unverified' then raise exception 'Confirm your email first: tap the link we sent you'; end if;
  if (v_email ->> 'trusted_from')::timestamptz > now() then
    raise exception 'Your email can be used for this from %',
      to_char((v_email ->> 'trusted_from')::timestamptz at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI am');
  end if;
  select * into s from public.login_security where auth_user_id = v_auth;
  if s.phone_changed_at > now() - interval '7 days' then
    raise exception 'You can change your number again from %',
      to_char((s.phone_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY');
  end if;
  if (select count(*) from public.contact_change_requests where auth_user_id = v_auth and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many tries today. Please try again tomorrow';
  end if;
  v_phone := public.normalize_phone(p_new_phone);
  perform public.check_new_number(v_auth, v_phone);
  -- A login that asked for a code for this number but never finished signing in
  -- would block the change in Supabase: clear it.
  delete from auth.users u where u.phone = v_phone and u.id <> v_auth
     and u.phone_confirmed_at is null and u.email_confirmed_at is null
     and not exists (select 1 from public.profiles where auth_user_id = u.id);

  update public.contact_change_requests set cancelled_at = now()
   where auth_user_id = v_auth and used_at is null and cancelled_at is null;
  insert into public.contact_change_requests (auth_user_id, kind, target, token_hash)
  values (v_auth, 'phone', v_phone, encode(extensions.digest(v_token, 'sha256'), 'hex'));
  return query
    select v_token, u.email, split_part(btrim(p.full_name), ' ', 1), v_phone
    from auth.users u join public.profiles p on p.auth_user_id = u.id where u.id = v_auth;
end;
$$;

-- The email link: anyone holding the token (from the email) can confirm it.
create function public.confirm_contact_change(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.contact_change_requests;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return 'invalid'; end if;
  select * into r from public.contact_change_requests
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or r.cancelled_at is not null then return 'invalid'; end if;
  if r.used_at is not null then return 'used'; end if;
  if r.confirmed_at is not null then return 'confirmed'; end if;
  if r.expires_at <= now() then return 'expired'; end if;
  update public.contact_change_requests set confirmed_at = now() where id = r.id;
  return 'confirmed';
end;
$$;

-- What the email link's page shows before the player presses Confirm (mail
-- scanners open links by themselves, so opening it confirms nothing).
create function public.preview_contact_change(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.contact_change_requests;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into r from public.contact_change_requests where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or r.cancelled_at is not null then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object(
    'status', case when r.used_at is not null then 'used' when r.confirmed_at is not null then 'confirmed'
                   when r.expires_at <= now() then 'expired' else 'waiting' end,
    'target', public.mask_phone(r.target));
end;
$$;

create function public.cancel_number_change() returns void
language sql security definer set search_path = public as $$
  update public.contact_change_requests set cancelled_at = now()
   where auth_user_id = auth.uid() and used_at is null and cancelled_at is null;
$$;

-- For the WhatsApp code sender: may a code go to this new number? A login's first
-- number (e.g. a Google account) is always fine; a change needs the tapped link.
create function public.phone_code_allowed(p_user uuid, p_new_phone text, p_key text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_target text := regexp_replace(coalesce(p_new_phone, ''), '\D', '', 'g');
begin
  if not public.cron_key_ok(p_key) then return false; end if;
  if not exists (select 1 from auth.users where id = p_user and nullif(phone, '') is not null and phone_confirmed_at is not null) then
    return true;
  end if;
  return exists (select 1 from public.contact_change_requests
                 where auth_user_id = p_user and kind = 'phone' and target = v_target
                   and confirmed_at > now() - interval '15 minutes' and used_at is null and cancelled_at is null);
end;
$$;

-- G2: cancel an email that's waiting for its link.
create function public.cancel_email_change() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then perform public.deny('Please sign in first'); end if;
  update auth.users
     set email_change = '', email_change_token_new = '', email_change_token_current = '', email_change_confirm_status = 0
   where id = auth.uid();
end;
$$;

-- Profile: the email's trust date (only for the player himself).
create function public.my_email_trust() returns jsonb
language sql stable security definer set search_path = public as $$
  select public.email_state(auth.uid()) || jsonb_build_object(
    'fresh', public.recently_signed_in(),
    'next_allowed', (select s.email_changed_at + interval '7 days' from public.login_security s
                     where s.auth_user_id = auth.uid() and s.email_changed_at > now() - interval '7 days'))
$$;

-- -----------------------------------------------------------------------------
-- Notices: number and email changes go to the old and new places.
-- -----------------------------------------------------------------------------
drop function public.claim_account_notices(text);
create function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phones text[], emails text[])
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key); n record;
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  for n in
    select a.id, a.player_id, a.kind, a.created_at, a.phones, a.emails,
           split_part(btrim(p.full_name), ' ', 1) as first_name, p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null) as email
    from public.account_notices a join public.profiles p on p.id = a.player_id
    where a.claimed_at is null and (v_all or a.player_id = v_me)
    order by a.id
    for update of a skip locked
  loop
    -- The addresses are kept only until the notice is sent.
    update public.account_notices set claimed_at = now(), phones = null, emails = null where account_notices.id = n.id;
    id := n.id; player_id := n.player_id; kind := n.kind; created_at := n.created_at; first_name := n.first_name;
    phones := coalesce(n.phones, case when n.phone is null then '{}' else array[n.phone] end);
    emails := coalesce(n.emails, case when n.email is null then '{}' else array[n.email] end);
    return next;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin: recent login changes, and undo within 7 days
-- -----------------------------------------------------------------------------
create function public.admin_contact_changes()
returns table (id bigint, changed_at timestamptz, player_id uuid, player_name text, kind text,
               old_masked text, new_masked text, undone_at timestamptz, can_undo boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select c.id, c.changed_at, c.profile_id, coalesce(p.full_name, 'Former player'), c.kind,
           case c.kind when 'phone' then public.mask_phone(public.decrypt_upi(c.old_enc)) else public.mask_email(public.decrypt_upi(c.old_enc)) end,
           case c.kind when 'phone' then public.mask_phone(public.decrypt_upi(c.new_enc)) else public.mask_email(public.decrypt_upi(c.new_enc)) end,
           c.undone_at,
           c.undone_at is null and c.old_enc is not null and c.changed_at > now() - interval '7 days'
             and c.id = (select max(c2.id) from public.contact_changes c2 where c2.auth_user_id = c.auth_user_id and c2.kind = c.kind)
    from public.contact_changes c left join public.profiles p on p.id = c.profile_id
    where c.changed_at > now() - interval '30 days'
    order by c.changed_at desc;
end;
$$;

create function public.admin_undo_contact_change(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.contact_changes; v_old text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into c from public.contact_changes where id = p_id for update;
  if not found or c.undone_at is not null or c.old_enc is null or c.changed_at <= now() - interval '7 days' then
    raise exception 'This change can''t be undone any more';
  end if;
  if c.id <> (select max(id) from public.contact_changes where auth_user_id = c.auth_user_id and kind = c.kind) then
    raise exception 'Undo the newer change first';
  end if;
  v_old := public.decrypt_upi(c.old_enc);
  perform set_config('cricsplit.admin_undo', 'on', true);
  if c.kind = 'phone' then
    if exists (select 1 from auth.users where phone = v_old and id <> c.auth_user_id) then
      raise exception 'The old number is in use by another login now';
    end if;
    update auth.users set phone = v_old, phone_change = '', phone_confirmed_at = now() where id = c.auth_user_id;
    delete from public.held_numbers where fingerprint = public.phone_fingerprint(v_old);
    update public.login_security set phone_changed_at = null where auth_user_id = c.auth_user_id;
  else
    update auth.users
       set email = v_old, email_confirmed_at = now(), email_change = '', email_change_token_new = '',
           email_change_token_current = '', email_change_confirm_status = 0
     where id = c.auth_user_id;
    update public.login_security set email_changed_at = null where auth_user_id = c.auth_user_id;
  end if;
  perform set_config('cricsplit.admin_undo', '', true);
  delete from auth.sessions where user_id = c.auth_user_id;
  update public.contact_changes set undone_at = now(), undone_by = public.me() where id = c.id;
  perform public.admin_log(null, 'admin_undo_contact_change', 'profile', c.profile_id, jsonb_build_object('kind', c.kind));
end;
$$;

-- Nightly: wipe the old/new values after 7 days, forget held numbers and old requests.
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-login-changes';
  perform cron.schedule('cricsplit-login-changes', '25 22 * * *', $job$
    update public.contact_changes set old_enc = null, new_enc = null
     where changed_at < now() - interval '7 days' and old_enc is not null;
    delete from public.held_numbers where until < now();
    delete from public.contact_change_requests where created_at < now() - interval '30 days';
  $job$);
exception when others then
  raise notice 'Login change clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- Permissions --------------------------------------------------------------------
revoke execute on function public.cricsplit_number() from public, anon, authenticated;
revoke execute on function public.admin_undoing() from public, anon, authenticated;
revoke execute on function public.check_new_number(uuid, text) from public, anon, authenticated;
revoke execute on function public.email_state(uuid) from public, anon, authenticated;
revoke execute on function public.guard_contact_change() from public, anon, authenticated;
revoke execute on function public.after_number_change(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.after_email_change() from public, anon, authenticated;
revoke execute on function public.my_number_change() from public, anon;
revoke execute on function public.request_number_change(text, text) from public, anon;
revoke execute on function public.confirm_contact_change(text) from public;
revoke execute on function public.preview_contact_change(text) from public;
revoke execute on function public.cancel_number_change() from public, anon;
revoke execute on function public.phone_code_allowed(uuid, text, text) from public;
revoke execute on function public.cancel_email_change() from public, anon;
revoke execute on function public.my_email_trust() from public, anon;
revoke execute on function public.claim_account_notices(text) from public;
revoke execute on function public.admin_contact_changes() from public, anon;
revoke execute on function public.admin_undo_contact_change(bigint) from public, anon;
grant execute on function public.my_number_change() to authenticated;
grant execute on function public.request_number_change(text, text) to authenticated;
grant execute on function public.confirm_contact_change(text) to anon, authenticated;
grant execute on function public.preview_contact_change(text) to anon, authenticated;
grant execute on function public.cancel_number_change() to authenticated;
grant execute on function public.phone_code_allowed(uuid, text, text) to anon, authenticated;
grant execute on function public.cancel_email_change() to authenticated;
grant execute on function public.my_email_trust() to authenticated;
grant execute on function public.claim_account_notices(text) to anon, authenticated;
grant execute on function public.admin_contact_changes() to authenticated;
grant execute on function public.admin_undo_contact_change(bigint) to authenticated;

-- =============================================================================
-- Adding a FIRST email no longer signs the player out everywhere (seen on Beta,
-- 23 Nov: confirming a first email logged the phone out). Only a real change
-- (an email replacing another, or a new number) signs out every other login.
-- =============================================================================

create or replace function public.after_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid;
  v_old text := case when tg_op = 'UPDATE' and old.email_confirmed_at is not null then nullif(old.email, '') end;
  v_new text := nullif(new.email, '');
  v_google boolean := coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
                      or coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google';
  v_phone text;
begin
  if new.email_confirmed_at is null or v_new is null then return new; end if;
  if tg_op = 'UPDATE' and v_new is not distinct from v_old then return new; end if;
  if public.admin_undoing() then
    insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at) values (new.id, now(), now())
    on conflict (auth_user_id) do update set email_verified_at = now(), email_trusted_at = now();
    return new;
  end if;

  -- Google vouches for its own emails; a link-verified one is trusted after 7 days.
  insert into public.login_security (auth_user_id, email_verified_at, email_trusted_at, email_changed_at)
  values (new.id, now(), case when v_google and tg_op = 'INSERT' then now() else now() + interval '7 days' end,
          case when v_old is not null then now() end)   -- a first email isn't a change
  on conflict (auth_user_id) do update
    set email_verified_at = now(), email_trusted_at = excluded.email_trusted_at,
        email_changed_at = coalesce(excluded.email_changed_at, login_security.email_changed_at);
  if tg_op = 'INSERT' then return new; end if;

  -- G4: notices to the old and new email and the number, sign out every login, log.
  select id into v_me from public.profiles where auth_user_id = new.id;
  if v_me is null then return new; end if;
  v_phone := case when new.phone_confirmed_at is not null then nullif(new.phone, '') end;
  if v_old is not null then
    insert into public.contact_changes (auth_user_id, profile_id, kind, old_enc, new_enc)
    values (new.id, v_me, 'email', extensions.pgp_sym_encrypt(v_old, public.upi_key()), extensions.pgp_sym_encrypt(v_new, public.upi_key()));
  end if;
  -- A real change signs out every other login; adding a first email doesn't.
  if v_old is not null then
    delete from auth.sessions where user_id = new.id
      and created_at < now() - interval '5 seconds';   -- not the one the link just opened
  end if;
  insert into public.account_notices (player_id, kind, phones, emails)
  values (v_me, case when v_old is null then 'email_added' else 'email_changed' end,
          case when v_phone is null then '{}' else array[v_phone] end,
          array_remove(array[v_old, v_new], null));
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, case when v_old is null then 'email_added' else 'email_changed' end, 'profiles', v_me, null);
  return new;
end;
$$;

-- =============================================================================
-- Fix (seen on Beta, 23 Nov): "Email me the link" failed with "Structure of
-- query does not match function result type". Supabase keeps emails as
-- varchar(255), and request_number_change promised text: cast it.
-- =============================================================================

create or replace function public.request_number_change(p_new_phone text, p_key text)
returns table (token text, email text, first_name text, target text)
language plpgsql security definer set search_path = public as $$
declare
  v_auth uuid := auth.uid();
  v_me uuid := public.me();
  v_phone text;
  v_email jsonb;
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  s public.login_security;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if v_me is null then perform public.deny('Please sign in first'); end if;
  if (select deletion_requested_at is not null from public.profiles where id = v_me) then
    raise exception 'Your account is waiting to be deleted. Cancel that first, then change your number';
  end if;
  v_email := public.email_state(v_auth);
  if v_email ->> 'state' = 'none' then raise exception 'Add & verify your email first'; end if;
  if v_email ->> 'state' = 'unverified' then raise exception 'Confirm your email first: tap the link we sent you'; end if;
  if (v_email ->> 'trusted_from')::timestamptz > now() then
    raise exception 'Your email can be used for this from %',
      to_char((v_email ->> 'trusted_from')::timestamptz at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI am');
  end if;
  select * into s from public.login_security where auth_user_id = v_auth;
  if s.phone_changed_at > now() - interval '7 days' then
    raise exception 'You can change your number again from %',
      to_char((s.phone_changed_at + interval '7 days') at time zone 'Asia/Kolkata', 'DD Mon YYYY');
  end if;
  if (select count(*) from public.contact_change_requests where auth_user_id = v_auth and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many tries today. Please try again tomorrow';
  end if;
  v_phone := public.normalize_phone(p_new_phone);
  perform public.check_new_number(v_auth, v_phone);
  -- A login that asked for a code for this number but never finished signing in
  -- would block the change in Supabase: clear it.
  delete from auth.users u where u.phone = v_phone and u.id <> v_auth
     and u.phone_confirmed_at is null and u.email_confirmed_at is null
     and not exists (select 1 from public.profiles where auth_user_id = u.id);

  update public.contact_change_requests set cancelled_at = now()
   where auth_user_id = v_auth and used_at is null and cancelled_at is null;
  insert into public.contact_change_requests (auth_user_id, kind, target, token_hash)
  values (v_auth, 'phone', v_phone, encode(extensions.digest(v_token, 'sha256'), 'hex'));
  return query
    select v_token, u.email::text, split_part(btrim(p.full_name), ' ', 1), v_phone
    from auth.users u join public.profiles p on p.auth_user_id = u.id where u.id = v_auth;
end;
$$;

-- =============================================================================
-- Notifications: the bell (section H, agreed 23 Nov 2026)
--
--  * WhatsApp only for high-priority events; everything goes to the bell in the
--    app. Every event that has a WhatsApp message also gets a bell item.
--  * Bell items are written here, by triggers on the tables that change, in the
--    same transaction as the event: if the event happened, its item exists,
--    whatever WhatsApp does.
--  * A player reads only his own items. Nobody writes them directly.
--  * No item for something you did yourself (account-change notices excepted:
--    they're security notices). Only registered players get items.
--  * Plain text from cleaned names and amounts: no phone numbers, UPI IDs,
--    other players' totals or links. Free text (reasons, opponents) is left out
--    if it looks like a link.
--  * Kept 90 days (nightly job); deleted with the account.
--
-- Also: the new WhatsApp template cricsplit_payment_not_received (H3) for
-- "Not received" and "the money never arrived", never for "my mistake".
-- =============================================================================

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in (
               'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened',
               'match_finalized', 'fee_waived', 'dues_reminder',
               'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
               'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off',
               'amount_changed', 'adjustment_questioned', 'question_answered', 'account_changed')),
  team_id    uuid references public.teams (id) on delete cascade,
  match_id   uuid references public.matches (id) on delete cascade,
  payment_id uuid references public.payments (id) on delete cascade,
  title      text not null check (length(title) between 1 and 120),
  body       text not null default '' check (length(body) <= 300),
  link       text check (link ~ '^/[A-Za-z0-9/_-]*$'),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index on public.notifications (player_id, created_at desc);
create index notifications_unread on public.notifications (player_id) where read_at is null;
create index on public.notifications (created_at);
create index on public.notifications (payment_id) where payment_id is not null;

alter table public.notifications enable row level security;
create policy notifications_own on public.notifications for select to authenticated
  using (player_id = public.me());
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

-- How a rejection was meant: 'not_received' (In Review → Not received),
-- 'never_arrived' (approved, then the money never came) or 'mistake'.
alter table public.payments add column reject_kind text
  check (reject_kind in ('not_received', 'never_arrived', 'mistake'));

-- ---------------------------------------------------------------------------
-- Text helpers
-- ---------------------------------------------------------------------------

-- "₹1,20,000" or "₹409.50".
create function public.notif_rupees(p bigint) returns text
language plpgsql immutable set search_path = public as $$
declare r text := (abs(coalesce(p, 0)) / 100)::text; ps int := (abs(coalesce(p, 0)) % 100)::int; head text;
begin
  if length(r) > 3 then
    head := left(r, length(r) - 3);
    head := regexp_replace(head, '(\d)(?=(\d\d)+$)', '\1,', 'g');
    r := head || ',' || right(r, 3);
  end if;
  return '₹' || r || case when ps > 0 then '.' || lpad(ps::text, 2, '0') else '' end;
end;
$$;

-- Free text as it may appear in a bell item: one clean line, cut short, and
-- nothing at all if it looks like a link, email or UPI ID.
create function public.notif_text(p text, p_max int default 120) returns text
language sql immutable set search_path = public as $$
  select case when public.has_link(v) or v = '' then null
              when length(v) > p_max then rtrim(left(v, p_max - 1)) || '…' else v end
    from (select coalesce(public.clean_line(p), '') as v) x
$$;

create function public.notif_first_name(p_player uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'Someone')
    from public.profiles where id = p_player and deleted_at is null
$$;

-- "Sky Hawks vs Lions, 21 Nov".
create function public.notif_match_label(p_match uuid) returns text
language sql stable security definer set search_path = public as $$
  select t.name || coalesce(' vs ' || public.notif_text(m.opponent, 60), ' match') || ', ' || to_char(m.match_date, 'FMDD Mon')
    from public.matches m join public.teams t on t.id = m.team_id
   where m.id = p_match
$$;

-- ---------------------------------------------------------------------------
-- Writing an item (database only)
-- ---------------------------------------------------------------------------
create function public.notify(
  p_player uuid, p_kind text, p_title text, p_body text, p_link text,
  p_team uuid default null, p_match uuid default null, p_payment uuid default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_player is null then return; end if;
  -- Not for something you did yourself (security notices always).
  if p_kind <> 'account_changed' and p_player = public.me() then return; end if;
  -- Only registered players, not deleted ones.
  if not exists (select 1 from public.profiles where id = p_player and auth_user_id is not null and deleted_at is null) then
    return;
  end if;
  insert into public.notifications (player_id, kind, team_id, match_id, payment_id, title, body, link)
  values (p_player, p_kind, p_team, p_match, p_payment,
          left(coalesce(public.clean_line(p_title), ''), 120), left(coalesce(public.clean_line(p_body), ''), 300), p_link);
end;
$$;
revoke execute on function public.notify(uuid, text, text, text, text, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.notif_first_name(uuid) from public, anon, authenticated;
revoke execute on function public.notif_match_label(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reading and marking read (the signed-in player)
-- ---------------------------------------------------------------------------

-- The bell's badge: unread items, and the newest announcement (for its dot).
create function public.my_bell_status()
returns table (unread int, newest_announcement timestamptz)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.notifications where player_id = public.me() and read_at is null),
         (select max(a.created_at) from public.announcements a
           where a.place in ('both', 'home') and a.created_at > now() - interval '90 days')
   where public.me() is not null
$$;
revoke execute on function public.my_bell_status() from public, anon;
grant execute on function public.my_bell_status() to authenticated;

-- Mark the given items read, or all of them (p_all).
create function public.mark_notifications_read(p_ids uuid[] default null, p_all boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); n int;
begin
  update public.notifications set read_at = now()
   where player_id = v_me and read_at is null
     and (coalesce(p_all, false) or id = any(coalesce(p_ids, '{}')));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.mark_notifications_read(uuid[], boolean) from public, anon;
grant execute on function public.mark_notifications_read(uuid[], boolean) to authenticated;

-- Tapping an item: mark it read and say where to go (null if it isn't yours).
create function public.open_notification(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_link text; v_found boolean;
begin
  update public.notifications set read_at = coalesce(read_at, now())
   where id = p_id and player_id = v_me
  returning link, true into v_link, v_found;
  if not coalesce(v_found, false) then return null; end if;
  return coalesce(v_link, '/notifications');
end;
$$;
revoke execute on function public.open_notification(uuid) from public, anon;
grant execute on function public.open_notification(uuid) to authenticated;

-- Older than 90 days: gone (nightly).
create function public.delete_old_notifications() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.notifications where created_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.delete_old_notifications() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Events: payments
-- ---------------------------------------------------------------------------
create function public.notify_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_team text := (select name from public.teams where id = new.team_id);
  v_amt text := public.notif_rupees(new.amount_paise);
  v_reason text := public.notif_text(new.rejected_reason);
  v_pay text := '/teams/' || new.team_id || '/pay';
  v_collector uuid;
begin
  if tg_op = 'INSERT' then
    if new.method = 'write_off' then
      perform public.notify(new.player_id, 'write_off',
        case when new.write_off_kind = 'forgive' then 'Dues forgiven' else 'Dues written off' end,
        case when new.write_off_kind = 'forgive'
             then v_team || ' let you off ' || v_amt || '. It doesn''t count against your Form.'
             else v_team || ' wrote off ' || v_amt || ' as not paid. It counts against your Form until it''s settled.' end
          || coalesce(' Reason: ' || public.notif_text(new.note), ''),
        '/teams/' || new.team_id, new.team_id, null, new.id);
    elsif new.status = 'claimed' and new.direction = 'in' then
      perform public.notify(new.player_id, 'payment_in_review', 'Your payment is In Review',
        v_amt || ' to ' || v_team || ' is waiting for approval.', v_pay, new.team_id, null, new.id);
      select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = new.team_id;
      if v_collector is distinct from new.player_id then
        perform public.notify(v_collector, 'payment_to_approve', 'Payment to approve',
          public.notif_first_name(new.player_id) || ' paid ' || v_amt || ' to ' || v_team || '. Check it arrived, then approve it.',
          '/teams/' || new.team_id || '/payments', new.team_id, null, new.id);
      end if;
    elsif new.status = 'confirmed' then
      perform public.notify(new.player_id, 'payment_recorded',
        case when new.direction = 'out' then 'Money paid back to you' else 'Payment recorded' end,
        case when new.direction = 'out'
             then v_team || ' paid you back ' || v_amt || ' (' || case when new.method = 'cash' then 'cash' else 'UPI' end || ').'
             else 'Your ' || case when new.method = 'cash' then 'cash ' else 'UPI ' end || 'payment of ' || v_amt
                  || ' to ' || v_team || ' was recorded.' end,
        '/payments', new.team_id, null, new.id);
    end if;
    return null;
  end if;

  -- Status changes. Write-offs that are settled or reversed are told elsewhere.
  if new.status is not distinct from old.status or new.method = 'write_off' then return null; end if;
  if old.status = 'claimed' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_approved', 'Payment approved',
      v_amt || ' to ' || v_team || ' was approved.', '/payments', new.team_id, null, new.id);
  elsif new.status = 'rejected' and (new.reject_kind in ('not_received', 'never_arrived')
                                     or (new.reject_kind is null and old.status = 'claimed')) then
    perform public.notify(new.player_id, 'payment_not_received', 'Payment not received',
      'Your payment of ' || v_amt || ' to ' || v_team || ' was marked as not received'
        || coalesce('. Reason: ' || v_reason, '') || '. This amount is still due.',
      v_pay, new.team_id, null, new.id);
  elsif new.status = 'rejected' then
    perform public.notify(new.player_id, 'payment_reversed', 'Payment reversed',
      v_amt || ' to ' || v_team || ' was taken off: it was recorded by mistake' || coalesce('. Reason: ' || v_reason, '') || '.',
      '/payments', new.team_id, null, new.id);
  elsif old.status = 'rejected' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_restored', 'Payment counts again',
      'The Not received on ' || v_amt || ' to ' || v_team || ' was undone. It counts as paid.',
      '/payments', new.team_id, null, new.id);
  end if;
  return null;
end;
$$;
create trigger notify_payment after insert or update of status on public.payments
  for each row execute function public.notify_payment();

-- "Not received" and reversals now remember how they were meant.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid;
begin
  select team_id into v_team from public.payments where id = p_payment;
  if v_team is null or not (public.is_manager(v_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         reject_kind = case when status = 'claimed' then 'not_received'
                            when coalesce(p_never_arrived, false) then 'never_arrived' else 'mistake' end,
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- An undone rejection forgets how it was meant.
create function public.clear_reject_kind() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status <> 'rejected' then new.reject_kind := null; end if;
  return new;
end;
$$;
create trigger clear_reject_kind before update of status on public.payments
  for each row execute function public.clear_reject_kind();

-- ---------------------------------------------------------------------------
-- Events: a match is finalized (shares, waivers, reduced fees)
-- ---------------------------------------------------------------------------
create function public.notify_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; r record;
begin
  if not (old.status = 'draft' and new.status = 'finalized') then return null; end if;
  v_label := public.notif_match_label(new.id);
  for r in
    select mp.player_id, mp.waived, public.notif_text(mp.waive_reason) as waive_reason,
           coalesce(sum(s.amount_paise), 0)::bigint as share,
           bool_or(s.adjustment = 'fixed') as reduced,
           bool_or(s.adjustment = 'waived') as cost_waived
      from public.match_participants mp
      left join public.expenses e on e.match_id = mp.match_id
      left join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.match_id = new.id
     group by mp.player_id, mp.waived, mp.waive_reason
  loop
    if r.share > 0 then
      perform public.notify(r.player_id, 'match_finalized', 'Match costs are in',
        v_label || ': your share is ' || public.notif_rupees(r.share) || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
    if r.waived or r.reduced or r.cost_waived then
      perform public.notify(r.player_id, 'fee_waived',
        case when r.waived then 'Your fee was waived' when r.reduced then 'Your fee was reduced' else 'A cost was waived for you' end,
        v_label || case when r.waived then coalesce('. Reason: ' || r.waive_reason, '') else '' end || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
  end loop;
  return null;
end;
$$;
create trigger notify_match after update of status on public.matches
  for each row execute function public.notify_match();

-- ---------------------------------------------------------------------------
-- Events: team membership, roles, closing
-- ---------------------------------------------------------------------------
create function public.notify_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_team text := (select name from public.teams where id = new.team_id); v_by text;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'removed') then
    v_by := (select public.notif_first_name(public.me()));
    perform public.notify(new.player_id, 'team_added', 'Added to ' || v_team,
      coalesce(v_by || ' added you to the team.', 'You were added to the team.'),
      '/teams/' || new.team_id, new.team_id);
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'removed' then
    perform public.notify(new.player_id, 'team_removed', 'Removed from ' || v_team,
      'You''re no longer in this team. Anything you owe it still counts.', '/teams/' || new.team_id, new.team_id);
  end if;
  return null;
end;
$$;
create trigger notify_member after insert or update of status on public.team_members
  for each row execute function public.notify_member();

create function public.notify_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_link text := '/teams/' || new.id; m record;
begin
  if new.captain_id is distinct from old.captain_id then
    perform public.notify(new.captain_id, 'role_changed', 'You''re now captain of ' || new.name,
      'You run the team: players, matches and write-offs.', v_link, new.id);
  end if;
  if new.treasurer_id is distinct from old.treasurer_id then
    if new.treasurer_id is not null then
      perform public.notify(new.treasurer_id, 'role_changed', 'You''re now treasurer of ' || new.name,
        'Players'' payments now come to you to approve.', v_link, new.id);
    end if;
    if old.treasurer_id is not null and old.treasurer_id is distinct from new.captain_id then
      perform public.notify(old.treasurer_id, 'role_changed', 'You''re no longer treasurer of ' || new.name,
        'Payments now go to ' || coalesce(public.notif_first_name(coalesce(new.treasurer_id, new.captain_id)), 'the captain') || '.',
        v_link, new.id);
    end if;
  end if;
  if (new.closed_at is null) <> (old.closed_at is null) then
    for m in select player_id from public.team_members where team_id = new.id and status = 'active' loop
      if new.closed_at is not null then
        perform public.notify(m.player_id, 'team_closed', new.name || ' was closed',
          'Everything is settled. You''ll find it under Teams, Closed teams.', v_link, new.id);
      else
        perform public.notify(m.player_id, 'team_reopened', new.name || ' was reopened',
          'The team can have matches again.', v_link, new.id);
      end if;
    end loop;
  end if;
  return null;
end;
$$;
create trigger notify_team after update of captain_id, treasurer_id, closed_at on public.teams
  for each row execute function public.notify_team();

-- ---------------------------------------------------------------------------
-- Events: adjustments on locked matches, questions and answers
-- ---------------------------------------------------------------------------
create function public.notify_adjustment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; v_sign int; v_change text; x jsonb; v_amt bigint;
begin
  if tg_op = 'UPDATE' and not (new.status = 'cancelled' and old.status <> 'cancelled') then return null; end if;
  v_label := public.notif_match_label(new.match_id);
  v_sign := (case new.kind when 'extra' then 1 else -1 end) * (case when tg_op = 'UPDATE' then -1 else 1 end);
  v_change := case
    when tg_op = 'UPDATE' then 'Cancelled: ' || coalesce(public.notif_text(new.reason, 100), 'a change')
    when new.counts_from > now() + interval '1 minute'
      then coalesce(public.notif_text(new.reason, 100), 'Extra cost') || ', counts from '
           || to_char(new.counts_from at time zone 'Asia/Kolkata', 'FMDD Mon') || ' unless questioned'
    else coalesce(public.notif_text(new.reason, 100), case new.kind when 'extra' then 'Extra cost' else 'Refund' end) end;
  for x in select * from jsonb_array_elements(new.shares) loop
    v_amt := (x ->> 'amount_paise')::bigint;
    continue when coalesce(v_amt, 0) <= 0;
    perform public.notify((x ->> 'player_id')::uuid, 'amount_changed', 'Match amount changed',
      v_label || ': ' || v_change || '. Your share changed by ' || case when v_sign > 0 then '+' else '−' end
        || public.notif_rupees(v_amt) || '.',
      '/matches/' || new.match_id, new.team_id, new.match_id);
  end loop;
  return null;
end;
$$;
create trigger notify_adjustment after insert or update of status on public.match_adjustments
  for each row execute function public.notify_adjustment();

create function public.notify_question() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.match_adjustments;
begin
  select * into a from public.match_adjustments where id = new.adjustment_id;
  if tg_op = 'INSERT' then
    perform public.notify((select captain_id from public.teams where id = new.team_id), 'adjustment_questioned',
      public.notif_first_name(new.player_id) || ' questioned an extra cost',
      public.notif_match_label(a.match_id) || coalesce(': ' || public.notif_text(new.reason, 150), '') || '. It''s paused until you answer.',
      '/matches/' || a.match_id, new.team_id, a.match_id);
  elsif new.answered_at is not null and old.answered_at is null then
    perform public.notify(new.player_id, 'question_answered', 'Your captain answered',
      public.notif_match_label(a.match_id) || coalesce(': ' || public.notif_text(new.answer, 150), '') || '.',
      '/matches/' || a.match_id, new.team_id, a.match_id);
  end if;
  return null;
end;
$$;
create trigger notify_question after insert or update of answered_at on public.adjustment_questions
  for each row execute function public.notify_question();

-- ---------------------------------------------------------------------------
-- Events: number, email or UPI ID changed
-- ---------------------------------------------------------------------------
create function public.notify_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.player_id, 'account_changed',
    case new.kind
      when 'upi_changed' then 'Your UPI ID was changed'
      when 'upi_removed' then 'Your UPI ID was removed'
      when 'phone_changed' then 'Your login number was changed'
      when 'email_changed' then 'Your email was changed'
      else 'An email was added to your account' end,
    'If this wasn''t you, contact CricSplit straight away (Help, Contact us).', '/profile');
  return null;
end;
$$;
create trigger notify_account after insert on public.account_notices
  for each row execute function public.notify_account();

-- ---------------------------------------------------------------------------
-- Deleting an account deletes its bell items.
-- ---------------------------------------------------------------------------
create function public.forget_notifications() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.notifications where player_id = new.id;
  return null;
end;
$$;
create trigger forget_notifications after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.forget_notifications();

-- ---------------------------------------------------------------------------
-- Dues reminders: a bell item with each reminder (once per stage), and the new
-- WhatsApp template in the log.
-- ---------------------------------------------------------------------------
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received'));

create or replace function public.log_message(
  p_template text, p_player uuid, p_team uuid, p_status text, p_detail text default null,
  p_match uuid default null, p_stage int default null, p_amount_paise bigint default null, p_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.cron_key_ok(p_key) or public.is_admin() or (p_team is not null and public.is_manager(p_team))) then
    perform public.deny('Not allowed');
  end if;
  -- The bell gets the reminder too, the first time this stage comes round.
  if p_template = 'dues_reminder' and not exists (
       select 1 from public.message_log l where l.template = 'dues_reminder' and l.player_id = p_player
          and l.team_id = p_team and l.match_id is not distinct from p_match and l.stage is not distinct from p_stage) then
    perform public.notify(p_player, 'dues_reminder', 'Reminder: you owe ' || public.notif_rupees(p_amount_paise),
      'To ' || (select name from public.teams where id = p_team) || '. Tap to pay.',
      '/teams/' || p_team || '/pay', p_team, p_match);
  end if;
  insert into public.message_log (template, player_id, team_id, match_id, stage, amount_paise, status, detail)
  values (p_template, p_player, p_team, p_match, p_stage, p_amount_paise, p_status, left(p_detail, 300));
end;
$$;

-- What a "payment not received" message needs (captain/treasurer or admin, right
-- after marking it). Empty for "my mistake" reversals, write-offs, and players
-- who aren't registered or were deleted.
create function public.not_received_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, amount_paise bigint, team_name text,
               marked_by text, reason text)
language plpgsql stable security definer set search_path = public as $$
declare w public.payments;
begin
  select * into w from public.payments where id = p_payment;
  if not found or not (public.is_manager(w.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can do this');
  end if;
  return query
    select w.player_id, w.team_id, p.phone, split_part(btrim(p.full_name), ' ', 1), w.amount_paise, t.name,
           coalesce(public.notif_first_name(public.me()), 'Your treasurer'),
           coalesce(public.notif_text(w.rejected_reason, 200), 'No reason given')
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and w.status = 'rejected' and w.reject_kind in ('not_received', 'never_arrived')
      and w.direction = 'in' and w.method in ('upi', 'cash')
      and p.auth_user_id is not null and p.phone is not null and p.deleted_at is null
      and w.player_id is distinct from public.me();
end;
$$;
revoke execute on function public.not_received_message_data(uuid) from public, anon;
grant execute on function public.not_received_message_data(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Clean-up: 90 days
-- ---------------------------------------------------------------------------
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-notifications';
  perform cron.schedule('cricsplit-notifications', '25 22 * * *', 'select public.delete_old_notifications()');
exception when others then
  raise notice 'Notification clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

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

-- Reverse freezes 3 weeks after the match (owner, 25 Nov 2026).
-- Captains and treasurers can reverse an approved payment until the LATER of:
--   * 3 weeks after the match it paid for was finalized (costs in, collecting started).
--     If one payment paid for several matches, the newest of them counts.
--   * 7 days after the payment was approved (so a late payment can still be checked).
-- A payment that paid for no match (an advance, a pay-back) uses its own approval date
-- in place of the match. After that only the admin can reverse.
-- "Not received" on a payment still In Review, and the 7-day Undo, are unchanged.
-- Safe to run again (replaces the first, 30-day version of this file).

-- When Reverse freezes for one payment (null: not an approved payment).
-- Which matches a payment paid for: the same oldest-match-first rule as
-- match_payment_dates (20261114230000_match_statements.sql).
create or replace function public.payment_reverse_until(p_payment uuid) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare
  v        public.payments;
  v_at     timestamptz;
  v_total  bigint;
  v_all    bigint;
  v_before bigint;
  v_lo     bigint;
  v_hi     bigint;
  v_base   timestamptz;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.status <> 'confirmed' or v.method = 'write_off' then return null; end if;
  v_at := coalesce(v.confirmed_at, v.paid_at);

  if v.direction = 'in' and v.method in ('upi', 'cash') then
    -- Dues already covered (by payments and by other credits, which count first).
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) into v_total
      from public.balances_for(v.team_id, v.player_id) b;
    select coalesce(sum(p.amount_paise), 0) into v_all
      from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status = 'confirmed';
    select coalesce(sum(p.amount_paise), 0) into v_before
      from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
       and (coalesce(p.confirmed_at, p.paid_at), p.id) < (v_at, v.id);
    v_lo := greatest(0, coalesce(v_total, 0) - v_all) + v_before;
    v_hi := v_lo + v.amount_paise;

    with dues as (
      select m.id as mid, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
             m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
        from public.matches m
        join public.expenses e on e.match_id = m.id
        join public.expense_shares s on s.expense_id = e.id and s.player_id = v.player_id
       where m.team_id = v.team_id and m.status = 'finalized'
       group by m.id
      having sum(s.amount_paise) > 0
    ),
    slots as (
      select fin, sum(amt) over (order by match_date, created_at, mid) - amt as lo,
             sum(amt) over (order by match_date, created_at, mid) as hi
        from dues
    )
    select max(fin) into v_base from slots
     where slots.lo < v_hi and slots.hi > v_lo and v_lo < coalesce(v_total, 0);
  end if;

  return greatest(coalesce(v_base, v_at) + interval '21 days', v_at + interval '7 days');
end;
$$;
revoke execute on function public.payment_reverse_until(uuid) from public, anon, authenticated;

-- For the Payments screen: when Reverse freezes, for each approved payment in a team.
create or replace function public.team_reverse_until(p_team uuid)
returns table (payment_id uuid, reverse_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can see this');
  end if;
  return query
    select p.id, public.payment_reverse_until(p.id)
      from public.payments p
     where p.team_id = p_team and p.status = 'confirmed' and p.method <> 'write_off';
end;
$$;
revoke execute on function public.team_reverse_until(uuid) from public, anon;
grant execute on function public.team_reverse_until(uuid) to authenticated;

-- Same function as before (20261123200000_notifications.sql) plus the freeze.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off'
     and now() >= public.payment_reverse_until(p_payment)
     and not public.is_admin() then
    raise exception 'Reversing is frozen for this payment (3 weeks after the match). Contact the admin if something''s wrong';
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         reject_kind = case when status = 'claimed' then 'not_received'
                            when coalesce(p_never_arrived, false) then 'never_arrived' else 'mistake' end,
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- Who owes what: more detail per player on a finalized match (owner, 25 Nov 2026).
-- Changes the 19 Nov rule ("no amounts left, no dates", 20261119120000_match_transparency.sql):
--   * everyone who played now sees, for each player, how much of his share of this
--     match is covered and the dates of the payments that covered it;
--   * the captain, treasurer and admin also see how each was paid (app name or cash,
--     never a UPI ID or UTR) and since when a payment has been In Review.
-- Still private: phone numbers, UPI IDs, UTRs, a player's dues in other matches.

-- One player's approved payments that went to one match (oldest match first, the
-- same rule as match_payment_dates), with how each was paid.
create or replace function public.match_payments_for(p_team uuid, p_player uuid, p_match uuid)
returns table (ts timestamptz, method text, pay_app text)
language sql stable security definer set search_path = public as $$
  with dues as (
    select m.id as mid, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3
    having sum(s.amount_paise) > 0
  ),
  this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from dues d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise, p.method::text as method, p.pay_app,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
    from public.balances_for(p_team, p_player) b
  ),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select pays.ts, pays.method, pays.pay_app
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
  order by pays.ts
$$;
revoke execute on function public.match_payments_for(uuid, uuid, uuid) from public, anon, authenticated;

-- For the "Who owes what" list. Anyone who played, the captain, treasurer or admin.
create or replace function public.match_pay_details(p_match uuid)
returns table (player_id uuid, status text, amt bigint, paid bigint, paid_dates date[], methods text[], review_since timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_status text; v_collector uuid; v_all boolean;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  v_all := public.is_admin() or public.is_manager(v_team);
  if not (v_all or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = public.me())) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  select a.player_id,
         case when a.player_id = v_collector then 'collector'
              when a.paid >= a.amt then 'paid'
              when a.paid_review >= a.amt then 'review'
              when a.paid > 0 then 'part'
              else 'unpaid' end,
         a.amt, a.paid,
         case when a.paid > 0 and a.player_id <> v_collector then
           (select coalesce(array_agg(distinct (f.ts at time zone 'Asia/Kolkata')::date order by (f.ts at time zone 'Asia/Kolkata')::date), '{}')
              from public.match_payments_for(v_team, a.player_id, p_match) f) end,
         case when v_all and a.paid > 0 and a.player_id <> v_collector then
           (select coalesce(array_agg(distinct coalesce(f.pay_app, f.method)), '{}')
              from public.match_payments_for(v_team, a.player_id, p_match) f) end,
         case when v_all and a.paid_review > a.paid then
           (select min(p.paid_at) from public.payments p
             where p.team_id = v_team and p.player_id = a.player_id and p.status = 'claimed' and p.direction = 'in') end
  from public.match_allocation(v_team) a
  where a.match_id = p_match;
end;
$$;
revoke execute on function public.match_pay_details(uuid) from public, anon;
grant execute on function public.match_pay_details(uuid) to authenticated;

-- Security round (25 Nov 2026).
--
-- 1. Login code limits. Every WhatsApp login code costs money and a bot can ask
--    for thousands. The code sender (/api/auth/send-sms) asks login_code_allowed()
--    before each send:
--      - per number: 5 an hour, 10 a day;
--      - for the whole site: 300 an hour (a bot cycling through many numbers).
--    The limits live in rate_limits, so they can be changed without new code.
--    Only a one-way fingerprint (hash) of each number is kept, for one day.
-- 2. match_archived() and match_original_total() were callable by any logged-in
--    player for any match. Only other database functions use them, so players
--    can no longer call them directly.
-- 3. Seven small helper functions get a fixed search_path (Supabase warning).

-- ---------------------------------------------------------------------------
-- 1: login code limits
-- ---------------------------------------------------------------------------
insert into public.rate_limits (action, max_count, per) values
  ('login_code_number_hour', 5, interval '1 hour'),
  ('login_code_number_day', 10, interval '1 day'),
  ('login_code_all_hour', 300, interval '1 hour')
on conflict (action) do nothing;

create table public.code_sends (
  phone_hash text not null,
  at         timestamptz not null default now()
);
create index code_sends_phone on public.code_sends (phone_hash, at);
create index code_sends_at on public.code_sends (at);
alter table public.code_sends enable row level security;
revoke all on public.code_sends from anon, authenticated;

-- 'ok' (and the send is counted), 'number' (this number has had too many),
-- 'busy' (too many for the whole site), or 'denied' (wrong server key).
create function public.login_code_allowed(p_phone text, p_key text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_hash text := encode(extensions.digest('cricsplit-code:' || regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 'sha256'), 'hex');
  r public.rate_limits;
begin
  if not public.cron_key_ok(p_key) then return 'denied'; end if;
  delete from public.code_sends where at < now() - interval '1 day';
  -- One check at a time, so two quick requests can't both slip under a limit.
  perform pg_advisory_xact_lock(hashtext('cricsplit_login_codes'));

  select * into r from public.rate_limits where action = 'login_code_number_hour';
  if found and (select count(*) from public.code_sends where phone_hash = v_hash and at > now() - r.per) >= r.max_count then
    return 'number';
  end if;
  select * into r from public.rate_limits where action = 'login_code_number_day';
  if found and (select count(*) from public.code_sends where phone_hash = v_hash and at > now() - r.per) >= r.max_count then
    return 'number';
  end if;
  select * into r from public.rate_limits where action = 'login_code_all_hour';
  if found and (select count(*) from public.code_sends where at > now() - r.per) >= r.max_count then
    return 'busy';
  end if;

  insert into public.code_sends (phone_hash) values (v_hash);
  return 'ok';
end;
$$;
revoke execute on function public.login_code_allowed(text, text) from public;
-- The code sender calls it with the publishable key; the server key is the lock.
grant execute on function public.login_code_allowed(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2: internal match helpers are no longer callable by players
-- ---------------------------------------------------------------------------
revoke execute on function public.match_archived(uuid) from public, anon, authenticated;
revoke execute on function public.match_original_total(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3: fixed search_path on small helpers
-- ---------------------------------------------------------------------------
alter function public.admin_undoing() set search_path = public;
alter function public.cricsplit_number() set search_path = public;
alter function public.deny(text) set search_path = public;
alter function public.mask_phone(text) set search_path = public;
alter function public.mask_upi(text) set search_path = public;
alter function public.normalize_phone(text) set search_path = public;
alter function public.profiles_upi_follow() set search_path = public;

-- "Your payments": which match(es) each of my payments paid for (owner, 26 Nov 2026).
-- Text only on the player's own payments (Payments tab and a team's Pay screen).
-- Same oldest-match-first rule as everywhere (match_payments_for): other credits count
-- first, then approved payments in the order they were approved, then payments still
-- In Review (the matches they will cover once approved). A payment that reaches past
-- every match he owes for has no match ("Paid ahead"). Rejected payments and pay-backs
-- get nothing here.
create or replace function public.my_payment_matches(p_team uuid default null)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_team uuid;
begin
  if v_me is null then return; end if;
  for v_team in
    select distinct p.team_id from public.payments p
     where p.player_id = v_me and (p_team is null or p.team_id = p_team)
  loop
    return query
    with dues as (
      select m.id as mid, m.opponent, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
        from public.matches m
        join public.expenses e on e.match_id = m.id
        join public.expense_shares s on s.expense_id = e.id and s.player_id = v_me
       where m.team_id = v_team and m.status = 'finalized'
       group by m.id
      having sum(s.amount_paise) > 0
    ),
    slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from dues d
    ),
    covered as (
      select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
        from public.balances_for(v_team, v_me) b
    ),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v_team and p.player_id = v_me and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (
      select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum
        from mine
    ),
    base as (
      select greatest(0, coalesce((select total from covered), 0)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date)
                     order by slots.match_date desc)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;
  end loop;
end;
$$;
revoke execute on function public.my_payment_matches(uuid) from public, anon;
grant execute on function public.my_payment_matches(uuid) to authenticated;

-- Notifications: announcements a player hasn't seen yet sit at the top (owner, 26 Nov 2026, option B).
-- Seen is kept per player in the database (so it holds on every phone and browser):
-- profiles.announcements_seen_at = the newest announcement he has seen. Until he first
-- opens Notifications, anything posted after he joined counts as not seen.
-- Once seen, an announcement moves into the list by its date.

alter table public.profiles add column if not exists announcements_seen_at timestamptz;

-- Same as before (20261118130000_bell_and_activity.sql) plus "seen". Older apps ignore the extra column.
drop function if exists public.recent_announcements();
create function public.recent_announcements()
returns table (id uuid, title text, body text, created_at timestamptz, showing boolean, seen boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.title, a.body, a.created_at,
         a.ended_at is null and (a.ends_at is null or a.ends_at > now()),
         a.created_at <= coalesce(pr.announcements_seen_at, pr.created_at)
    from public.announcements a
    join public.profiles pr on pr.id = public.me()
   where a.place in ('both', 'home')
     and a.created_at > now() - interval '90 days'
   order by a.created_at desc
   limit 10
$$;
revoke execute on function public.recent_announcements() from public, anon;
grant execute on function public.recent_announcements() to authenticated;

-- Opening Notifications: everything up to the newest announcement shown counts as seen.
-- Never moves backwards, never past now.
create or replace function public.mark_announcements_seen(p_upto timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  update public.profiles
     set announcements_seen_at = greatest(coalesce(announcements_seen_at, '-infinity'), least(p_upto, now()))
   where id = v_me;
end;
$$;
revoke execute on function public.mark_announcements_seen(timestamptz) from public, anon;
grant execute on function public.mark_announcements_seen(timestamptz) to authenticated;

-- =============================================================================
-- Group 1 of the security round (owner, 26 Nov 2026)
--
-- A. Text rules on everything people type (the database decides; the website and
--    app only explain). Text is tidied first (clean_line: letters normalised,
--    hidden characters removed, spaces squashed), then:
--      player names      English letters, spaces and . ' -  (2-50 characters)
--      team / opponent   the same plus numbers                 (2-40 characters)
--      ground            letters, numbers, spaces, . , ' - / ( ) # &  (2-80)
--      everything else   English letters, numbers and simple punctuation,
--                        no emojis or other symbols, with a length limit each
--    No Indian or other scripts anywhere in names (owner's decision). Web links,
--    emails and UPI IDs stay refused where WhatsApp repeats the text.
-- B. A new match needs its opponent and ground. Older matches keep theirs as they
--    are until someone edits them.
-- C. No double saves: the same thing saved twice by the same person within
--    15 seconds (a double tap, a slow network, two tabs) is refused the second
--    time with "That was already saved a moment ago". Saves inside one database
--    transaction (e.g. a write-off over several matches) are never counted as
--    repeats.
-- Existing text is left as it is; the rules apply from the next save.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- A. Text rules
-- ---------------------------------------------------------------------------

-- A player's name. Returns the tidied name or refuses it.
create or replace function public.clean_name(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter a name'); end if;
  if v !~ '^[A-Za-z .''-]+$' then
    perform public.deny('Names can only use English letters, spaces and . '' -');
  end if;
  if v !~ '^[A-Za-z]' or length(regexp_replace(v, '[^A-Za-z]', '', 'g')) < 2 then
    perform public.deny('Enter a name that starts with a letter, at least 2 letters long');
  end if;
  if v ~ '([.''-])\1' then perform public.deny('A name can''t repeat . '' or - like that'); end if;
  if length(v) > 50 then perform public.deny('Keep the name to 50 characters'); end if;
  if public.has_link(v) then perform public.deny('Web links, email addresses and UPI IDs aren''t allowed in a name'); end if;
  return v;
end;
$$;

-- A team's or an opponent's name (numbers allowed, e.g. "Royal XI", "11 Stars").
create or replace function public.clean_team_name(p text, p_what text default 'Team names') returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter a name'); end if;
  if v !~ '^[A-Za-z0-9 .''-]+$' then
    perform public.deny(p_what || ' can only use English letters, numbers, spaces and . '' -');
  end if;
  if v !~ '^[A-Za-z0-9]' or v !~ '[A-Za-z]' or length(v) < 2 then
    perform public.deny('Enter a name with at least one letter, 2 characters or more');
  end if;
  if v ~ '([.''-])\1' then perform public.deny('A name can''t repeat . '' or - like that'); end if;
  if length(v) > 40 then perform public.deny('Keep the name to 40 characters'); end if;
  if public.has_link(v) then perform public.deny('Web links aren''t allowed in a name'); end if;
  return v;
end;
$$;

-- The ground (venue).
create or replace function public.clean_ground(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_line(p);
begin
  if v is null or v = '' then perform public.deny('Enter the ground'); end if;
  if v !~ '^[A-Za-z0-9 .,''/()#&-]+$' then
    perform public.deny('The ground can only use English letters, numbers, spaces and . , '' - / ( ) # &');
  end if;
  if v !~ '[A-Za-z]' or length(v) < 2 then perform public.deny('Enter the ground''s name'); end if;
  if length(v) > 80 then perform public.deny('Keep the ground to 80 characters'); end if;
  return v;
end;
$$;

-- Any other text (reasons, notes, questions, announcements): English letters, numbers
-- and simple punctuation, no emojis or symbols, at most p_max characters. Empty -> null.
-- Line breaks only where p_lines (announcement text).
create or replace function public.clean_free_text(p text, p_max int, p_lines boolean default false) returns text
language plpgsql stable set search_path = public as $$
declare v text := case when p_lines then public.clean_multiline(p) else public.clean_line(p) end;
begin
  if v is null or v = '' then return null; end if;
  if (not p_lines and v !~ '^[A-Za-z0-9 .,''"!?:;()/&%+#₹-]+$')
     or (p_lines and v !~ E'^[A-Za-z0-9 \n.,''"!?:;()/&%+#₹-]+$') then
    perform public.deny('Only English letters, numbers and simple punctuation are allowed here (no emojis or symbols)');
  end if;
  if length(v) > p_max then perform public.deny('Keep it to ' || p_max || ' characters'); end if;
  return v;
end;
$$;

-- Same, for text our WhatsApp messages repeat: no links either.
create or replace function public.clean_message_text(p text) returns text
language plpgsql stable set search_path = public as $$
declare v text := public.clean_free_text(p, 200);
begin
  if public.has_link(v) then
    perform public.deny('Web links, email addresses and UPI IDs aren''t allowed here: this text goes into WhatsApp messages');
  end if;
  return v;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['clean_team_name(text, text)', 'clean_ground(text)', 'clean_free_text(text, integer, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Player names. A brand-new login creating its own profile (e.g. a Google name) is
-- tidied to the rules instead of refused, so signing up never fails.
create or replace function public.clean_profile_text() returns trigger language plpgsql set search_path = public as $$
declare v text;
begin
  if public.me() is null then
    v := btrim(regexp_replace(regexp_replace(coalesce(public.clean_line(new.full_name), ''), '[^A-Za-z .''-]', '', 'g'), ' {2,}', ' ', 'g'));
    v := btrim(regexp_replace(v, '^[^A-Za-z]+', ''));
    new.full_name := case when length(regexp_replace(v, '[^A-Za-z]', '', 'g')) >= 2 then left(v, 50) else 'Player' end;
  else
    new.full_name := public.clean_name(new.full_name);
  end if;
  return new;
end $$;

create or replace function public.clean_team_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.name := public.clean_team_name(new.name, 'Team names');
  return new;
end $$;

-- B: opponent and ground required on a new match (and can't be emptied later).
create or replace function public.clean_match_text() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.opponent is distinct from old.opponent then
    if nullif(btrim(coalesce(new.opponent, '')), '') is null then perform public.deny('Enter the opponent''s name'); end if;
    new.opponent := public.clean_team_name(new.opponent, 'The opponent''s name');
  end if;
  if tg_op = 'INSERT' or new.venue is distinct from old.venue then
    if nullif(btrim(coalesce(new.venue, '')), '') is null then perform public.deny('Enter the ground'); end if;
    new.venue := public.clean_ground(new.venue);
  end if;
  return new;
end $$;

create or replace function public.clean_expense_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.description := public.clean_free_text(new.description, 80);
  return new;
end $$;

create or replace function public.clean_adjustment_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.reason := public.clean_message_text(new.reason);
  if new.reason is null or length(new.reason) < 3 then perform public.deny('Enter a reason players will see'); end if;
  if new.closed_note is not null then new.closed_note := public.clean_message_text(new.closed_note); end if;
  return new;
end $$;

create or replace function public.clean_question_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.reason := public.clean_free_text(new.reason, 300);
  if new.reason is null or length(new.reason) < 3 then perform public.deny('Enter a reason'); end if;
  new.answer := public.clean_free_text(new.answer, 300);
  return new;
end $$;

create or replace function public.clean_waive_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.waive_reason := public.clean_free_text(new.waive_reason, 100);
  return new;
end $$;

create or replace function public.clean_share_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.adjustment_reason := public.clean_free_text(new.adjustment_reason, 100);
  return new;
end $$;

create or replace function public.clean_payment_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.note := public.clean_free_text(new.note, 200);
  new.rejected_reason := public.clean_free_text(new.rejected_reason, 200);
  return new;
end $$;

create or replace function public.clean_transfer_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.note := public.clean_free_text(new.note, 200);
  return new;
end $$;

create or replace function public.clean_announcement_text() returns trigger language plpgsql set search_path = public as $$
begin
  new.title := public.clean_free_text(new.title, 80);
  new.body := public.clean_free_text(new.body, 400, true);
  if new.title is null or new.body is null then perform public.deny('Enter a title and a message'); end if;
  return new;
end $$;

-- Photos and team logos: only CricSplit's own storage, in the person's / team's folder
-- (was "contains the folder name", which a web address elsewhere could also contain).
create or replace function public.storage_url_ok(p_url text, p_bucket text, p_owner uuid) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_url, '') ~ ('^(https://[a-z0-9]+\.supabase\.co|http://(localhost|127\.0\.0\.1)(:[0-9]+)?)/storage/v1/object/public/'
                                || p_bucket || '/' || p_owner::text || '/[A-Za-z0-9._-]+(\?[A-Za-z0-9=&._-]*)?$')
$$;
revoke execute on function public.storage_url_ok(text, text, uuid) from public, anon;

create or replace function public.set_my_avatar(p_avatar_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me();
begin
  if nullif(btrim(p_avatar_url), '') is not null and not public.storage_url_ok(btrim(p_avatar_url), 'avatars', v_me) then
    raise exception 'That image isn''t in your photo folder';
  end if;
  update public.profiles set avatar_url = nullif(btrim(p_avatar_url), '') where id = v_me;
end;
$$;

create or replace function public.set_team_logo(p_team uuid, p_logo_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can change the team logo'); end if;
  if nullif(btrim(p_logo_url), '') is not null and not public.storage_url_ok(btrim(p_logo_url), 'team-logos', p_team) then
    raise exception 'That image isn''t in this team''s logo folder';
  end if;
  update public.teams set logo_url = nullif(btrim(p_logo_url), '') where id = p_team;
end;
$$;

-- ---------------------------------------------------------------------------
-- C. No double saves
-- ---------------------------------------------------------------------------
-- p_key says what "the same thing" means for that table. The lock makes a second,
-- simultaneous request wait for the first to finish, then see it.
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
                     where t.created_by = $1 and t.created_at > now() - interval ''15 seconds'' and t.created_at <> now()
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

do $$
declare t text;
begin
  foreach t in array array['payments', 'expenses', 'matches', 'match_adjustments', 'money_transfers', 'teams', 'announcements'] loop
    execute format('drop trigger if exists z_refuse_repeat on public.%I', t);
    -- "z_": runs after the text is tidied, so "Home XI" and "Home  XI" count as the same.
    execute format('create trigger z_refuse_repeat before insert on public.%I for each row execute function public.refuse_repeat()', t);
  end loop;
end $$;

-- =============================================================================
-- Security round, group 2: account safety (owner, 26 Nov 2026; decisions in
-- docs/NEXT-BUILDS.md section S).
--
--  1. Phone numbers: Indian mobiles only (10 digits starting 6-9), no junk
--     (all one digit, 1234567890-style runs). Applies to adding players, editing
--     numbers, number changes and new sign-ups. Existing numbers are untouched.
--  2. "Not on WhatsApp": when WhatsApp says a number can't get messages (Meta
--     error 131026, straight away or later through the webhook), the player is
--     flagged; the captain sees it on Players, and team invites to that number
--     stop. Logging in (a WhatsApp code) clears it.
--  3. Adding players, per captain: 20 an hour, 30 a day; 50 current players per
--     team (the admin can raise it per team); 3 unreachable numbers in a day
--     pause adding for 24 hours.
--  4. Deleting an account: the number can't sign up again for 30 days, and a
--     number can be deleted at most twice in 12 months. Dues still have to be
--     settled first (as before), and a "Give up" still comes back.
--  5. Logins: one app login and one browser login at a time (the newest wins),
--     a bell + email alert for every new login on a new device, "Log out
--     everywhere", and a list of your logins.
--  6. A number unused for 6 months whose account has an email: the next login
--     also needs a code sent to that email before anything works (protects
--     players whose old SIM went to someone else).
--  7. The admin: an email code on every new login before admin powers work.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Which login this request comes from (Supabase puts session_id in every token).
-- -----------------------------------------------------------------------------
create function public.my_session_id() returns uuid
language sql stable set search_path = public as $$
  select nullif(coalesce(
    nullif(current_setting('request.jwt.claim.session_id', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::json ->> 'session_id'), '')::uuid
$$;
revoke execute on function public.my_session_id() from public, anon;
grant execute on function public.my_session_id() to authenticated;

-- A login that was ended (newer login, "Log out everywhere", number change) stops
-- working at once, not only when its token runs out.
create function public.session_live() returns boolean
language sql stable security definer set search_path = public as $$
  select case when s is null then true else exists (select 1 from auth.sessions where id = s) end
  from (select public.my_session_id() as s) x
$$;
revoke execute on function public.session_live() from public, anon, authenticated;

-- Emailed codes: "dormant" (number unused for 6 months; blocks the whole account
-- until passed) and "admin" (each admin login, per login).
create table public.email_checks (
  id              bigserial primary key,
  auth_user_id    uuid not null references auth.users (id) on delete cascade,
  session_id      uuid,
  reason          text not null check (reason in ('dormant', 'admin')),
  code_hash       text,
  code_expires_at timestamptz,
  attempts        int not null default 0,
  sends           int not null default 0,
  last_sent_at    timestamptz,
  created_at      timestamptz not null default now(),
  passed_at       timestamptz
);
create unique index email_checks_dormant_open on public.email_checks (auth_user_id) where reason = 'dormant' and passed_at is null;
create unique index email_checks_admin_session on public.email_checks (session_id) where reason = 'admin';
alter table public.email_checks enable row level security;   -- no policies: only through the functions below
revoke all on public.email_checks from anon, authenticated;

-- Everything a signed-in player does goes through me(): an ended login or an
-- unfinished email check means "not signed in".
create or replace function public.me() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.auth_user_id = auth.uid()
    and public.session_live()
    and not exists (select 1 from public.email_checks c
                    where c.auth_user_id = auth.uid() and c.reason = 'dormant' and c.passed_at is null)
$$;

-- Admin powers also need this login's email code. (Every Supabase login token
-- carries its session id; one without could only be made with the project's own
-- signing key, like the test copies' tokens, so those count as checked.)
create function public.admin_email_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_session_id() is null
      or exists (select 1 from public.email_checks
                 where reason = 'admin' and session_id = public.my_session_id()
                   and auth_user_id = auth.uid() and passed_at is not null)
$$;
revoke execute on function public.admin_email_ok() from public, anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_account()
     and public.session_live()
     and exists (select 1 from auth.users where id = auth.uid() and last_sign_in_at > now() - interval '30 minutes')
     and public.admin_email_ok()
$$;

-- Our record of each login: app or browser, and which device.
create table public.session_logins (
  session_id   uuid primary key,   -- auth.sessions.id (rows for ended logins are tidied up by claim_session)
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  kind         text check (kind in ('app', 'web')),
  label        text not null default 'a new device',
  created_at   timestamptz not null default now()
);
create index on public.session_logins (auth_user_id);
alter table public.session_logins enable row level security;
revoke all on public.session_logins from anon, authenticated;

alter table public.login_security add column last_active_at timestamptz;
insert into public.login_security (auth_user_id, last_active_at)
select u.id, greatest(u.last_sign_in_at,
         (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
            from auth.sessions s where s.user_id = u.id))
from auth.users u
on conflict (auth_user_id) do update set last_active_at = excluded.last_active_at;

-- "Chrome on Android", "the CricSplit app", ... from the login's browser details.
create function public.device_label(p_ua text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_ua is null or btrim(p_ua) = '' then 'a new device'
    when p_ua ~* 'okhttp|CFNetwork|Darwin|Expo|CricSplit' and p_ua !~* 'Mozilla' then 'the CricSplit app'
    else
      case when p_ua ~* 'Edg/' then 'Edge' when p_ua ~* 'OPR/|Opera' then 'Opera' when p_ua ~* 'SamsungBrowser' then 'Samsung Internet'
           when p_ua ~* 'Firefox|FxiOS' then 'Firefox' when p_ua ~* 'Chrome|CriOS' then 'Chrome' when p_ua ~* 'Safari' then 'Safari'
           else 'A browser' end
      || case when p_ua ~* 'Android' then ' on Android' when p_ua ~* 'iPhone|iPad' then ' on iPhone'
              when p_ua ~* 'Windows' then ' on Windows' when p_ua ~* 'Macintosh|Mac OS' then ' on Mac'
              when p_ua ~* 'Linux' then ' on Linux' else '' end
  end
$$;

-- India time, e.g. "26 Nov, 8:15 pm".
create function public.india_time(p timestamptz) returns text
language sql stable set search_path = public as $$
  select to_char(p at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI ') || lower(to_char(p at time zone 'Asia/Kolkata', 'AM'))
$$;

-- Login alerts can carry a short detail (the device).
alter table public.account_notices add column detail text check (length(detail) <= 120);
alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login'));

-- -----------------------------------------------------------------------------
-- Every new login (a row in auth.sessions). Never stops a login.
-- -----------------------------------------------------------------------------
create function public.after_new_session() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_label   text := public.device_label(new.user_agent);
  v_profile uuid;
  v_created timestamptz;
  v_email   text;
  v_prev    timestamptz;
  v_same    boolean;
begin
  begin
    insert into public.session_logins (session_id, auth_user_id, label) values (new.id, new.user_id, v_label)
    on conflict (session_id) do nothing;
    select id into v_profile from public.profiles where auth_user_id = new.user_id and deleted_at is null;
    select u.created_at, case when u.email_confirmed_at is not null then nullif(u.email, '') end
      into v_created, v_email from auth.users u where u.id = new.user_id;

    -- When this login (number) was last used, before now.
    select greatest(
             (select last_active_at from public.login_security where auth_user_id = new.user_id),
             (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
                from auth.sessions s where s.user_id = new.user_id and s.id <> new.id))
      into v_prev;
    -- The same browser or app (same details and network) used in the last day:
    -- a re-confirm, not a new device.
    v_same := new.user_agent is not null and exists (
      select 1 from auth.sessions s
      where s.user_id = new.user_id and s.id <> new.id
        and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip
        and greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC') > now() - interval '1 day');

    insert into public.login_security (auth_user_id, last_active_at) values (new.user_id, now())
    on conflict (auth_user_id) do update set last_active_at = now();
    -- A WhatsApp code got through: the number has WhatsApp after all.
    update public.profiles set whatsapp_unreachable_at = null
     where auth_user_id = new.user_id and whatsapp_unreachable_at is not null;

    if v_profile is null or v_created > now() - interval '10 minutes' then
      return new;   -- signing up just now: nothing to warn about
    end if;

    -- Unused for 6 months and there's an email: prove it's the same person.
    if v_prev < now() - interval '6 months' and v_email is not null then
      insert into public.email_checks (auth_user_id, session_id, reason) values (new.user_id, new.id, 'dormant')
      on conflict (auth_user_id) where reason = 'dormant' and passed_at is null do nothing;
    end if;

    -- The admin re-confirming on the same browser keeps this login's email check (12 hours).
    if v_same then
      insert into public.email_checks (auth_user_id, session_id, reason, passed_at)
      select new.user_id, new.id, 'admin', now()
      where exists (select 1 from public.email_checks c join auth.sessions s on s.id = c.session_id
                    where c.auth_user_id = new.user_id and c.reason = 'admin' and c.passed_at > now() - interval '12 hours'
                      and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip)
      on conflict (session_id) where reason = 'admin' do nothing;
    elsif coalesce(current_setting('cricsplit.quiet_logins', true), '') <> 'on' then
      perform public.notify(v_profile, 'account_changed', 'New login: ' || v_label,
        public.india_time(now()) || '. Not you? Tap here and log out everywhere.', '/profile/logins');
      insert into public.account_notices (player_id, kind, phones, emails, detail)
      values (v_profile, 'new_login', '{}', case when v_email is null then '{}' else array[v_email] end, v_label);
    end if;
  exception when others then
    raise warning 'Login bookkeeping failed for %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke execute on function public.after_new_session() from public, anon, authenticated;
create trigger after_new_session after insert on auth.sessions
  for each row execute function public.after_new_session();

-- -----------------------------------------------------------------------------
-- The website and the app say which kind of login this is, right after logging
-- in (and the website every few minutes). The newest login of each kind wins.
-- Also tells the screen whether an email code is needed first.
-- -----------------------------------------------------------------------------
create function public.email_check_needed() returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.email_checks
                 where auth_user_id = auth.uid() and reason = 'dormant' and passed_at is null) then 'dormant'
    when public.is_admin_account() and not public.admin_email_ok() then 'admin'
  end
$$;
revoke execute on function public.email_check_needed() from public, anon, authenticated;

create function public.claim_session(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid := public.my_session_id();
  v_created timestamptz;
begin
  if v_uid is null then perform public.deny('Please sign in first'); end if;
  if p_kind is null or p_kind not in ('app', 'web') then raise exception 'Say app or web'; end if;
  if v_sid is null then
    return jsonb_build_object('ended', false, 'check', public.email_check_needed());
  end if;
  select created_at into v_created from auth.sessions where id = v_sid and user_id = v_uid;
  if not found then return jsonb_build_object('ended', true); end if;

  delete from public.session_logins l
   where l.auth_user_id = v_uid and not exists (select 1 from auth.sessions s where s.id = l.session_id);
  insert into public.session_logins (session_id, auth_user_id, kind) values (v_sid, v_uid, p_kind)
  on conflict (session_id) do update set kind = excluded.kind;
  -- A newer login of the same kind: this one has been replaced.
  if exists (select 1 from public.session_logins l join auth.sessions s on s.id = l.session_id
             where l.auth_user_id = v_uid and l.kind = p_kind and l.session_id <> v_sid and s.created_at > v_created) then
    delete from auth.sessions where id = v_sid;
    return jsonb_build_object('ended', true);
  end if;
  delete from auth.sessions s using public.session_logins l
   where l.session_id = s.id and l.auth_user_id = v_uid and l.kind = p_kind and s.id <> v_sid;
  insert into public.login_security (auth_user_id, last_active_at) values (v_uid, now())
  on conflict (auth_user_id) do update set last_active_at = now();
  return jsonb_build_object('ended', false, 'check', public.email_check_needed());
end;
$$;
revoke execute on function public.claim_session(text) from public, anon;
grant execute on function public.claim_session(text) to authenticated;

-- Your logins (Profile, "Your logins").
create function public.my_logins()
returns table (kind text, label text, created_at timestamptz, last_active_at timestamptz, this_one boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.me() is null then perform public.deny('Please sign in first'); end if;
  return query
    select l.kind, coalesce(l.label, public.device_label(s.user_agent)), s.created_at,
           greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'),
           s.id = public.my_session_id()
    from auth.sessions s left join public.session_logins l on l.session_id = s.id
    where s.user_id = auth.uid()
    order by (s.id = public.my_session_id()) desc, s.created_at desc;
end;
$$;
revoke execute on function public.my_logins() from public, anon;
grant execute on function public.my_logins() to authenticated;

-- Ends every login of this account, this one included.
create function public.log_out_everywhere() returns int
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); n int;
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  delete from auth.sessions where user_id = auth.uid();
  get diagnostics n = row_count;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, 'logged_out_everywhere', 'profiles', v_me, jsonb_build_object('logins', n));
  return n;
end;
$$;
revoke execute on function public.log_out_everywhere() from public, anon;
grant execute on function public.log_out_everywhere() to authenticated;

-- -----------------------------------------------------------------------------
-- Email codes (dormant numbers and admin logins)
-- -----------------------------------------------------------------------------
create function public.my_email_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'needed', public.email_check_needed(),
    'email', (select public.mask_email(u.email::text) from auth.users u
              where u.id = auth.uid() and u.email_confirmed_at is not null and nullif(u.email, '') is not null),
    'code_until', (select c.code_expires_at from public.email_checks c
                   where c.auth_user_id = auth.uid() and c.passed_at is null and c.code_expires_at > now()
                     and (c.reason = 'dormant' or c.session_id = public.my_session_id())
                   order by c.id desc limit 1))
$$;
revoke execute on function public.my_email_check() from public, anon;
grant execute on function public.my_email_check() to authenticated;

-- Makes a new code. Only the server can call it (it holds the key), because
-- the code is returned so the server can email it.
create function public.start_email_check(p_key text)
returns table (email text, code text, first_name text, reason text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_reason text := public.email_check_needed();
  v_email text;
  c public.email_checks;
  v_code text;
begin
  if not public.cron_key_ok(p_key) or v_uid is null then perform public.deny('Not allowed'); end if;
  if v_reason is null then raise exception 'There''s nothing to confirm'; end if;
  select u.email::text into v_email from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null and nullif(u.email, '') is not null;
  if v_email is null then raise exception 'This account has no confirmed email. Email % for help', 'hello@cricsplit.com'; end if;

  if v_reason = 'admin' then
    if public.my_session_id() is null then perform public.deny('Not allowed'); end if;
    insert into public.email_checks (auth_user_id, session_id, reason) values (v_uid, public.my_session_id(), 'admin')
    on conflict (session_id) where reason = 'admin' do nothing;
    select * into c from public.email_checks where session_id = public.my_session_id() and reason = 'admin' for update;
  else
    select * into c from public.email_checks
     where auth_user_id = v_uid and reason = 'dormant' and passed_at is null for update;
  end if;

  if c.last_sent_at > now() - interval '60 seconds' then
    raise exception 'A code was sent a moment ago. Please wait a minute before asking again';
  end if;
  if c.last_sent_at > now() - interval '1 day' and c.sends >= 10 then
    raise exception 'Too many codes asked for today. Please try again tomorrow';
  end if;
  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  update public.email_checks
     set code_hash = encode(extensions.digest(v_code || ':' || c.id, 'sha256'), 'hex'),
         code_expires_at = now() + interval '10 minutes', attempts = 0,
         sends = case when last_sent_at > now() - interval '1 day' then sends + 1 else 1 end,
         last_sent_at = now()
   where id = c.id;
  return query select v_email, v_code,
    (select split_part(btrim(p.full_name), ' ', 1) from public.profiles p where p.auth_user_id = v_uid), v_reason;
end;
$$;
revoke execute on function public.start_email_check(text) from public, anon;
grant execute on function public.start_email_check(text) to authenticated;

-- 'ok', 'wrong', 'expired', 'too_many' or 'none' (no code asked for yet).
create function public.verify_email_check(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); c public.email_checks;
begin
  if v_uid is null then perform public.deny('Please sign in first'); end if;
  select * into c from public.email_checks
   where auth_user_id = v_uid and passed_at is null and code_hash is not null
     and (reason = 'dormant' or (reason = 'admin' and session_id = public.my_session_id()))
   order by (reason = 'dormant') desc, id desc limit 1 for update;
  if not found then return 'none'; end if;
  if c.code_expires_at <= now() then return 'expired'; end if;
  if c.attempts >= 5 then return 'too_many'; end if;
  if encode(extensions.digest(coalesce(p_code, '') || ':' || c.id, 'sha256'), 'hex') <> c.code_hash then
    update public.email_checks set attempts = attempts + 1 where id = c.id;
    return 'wrong';
  end if;
  update public.email_checks set passed_at = now(), code_hash = null where id = c.id;
  if c.reason = 'dormant' then
    insert into public.login_security (auth_user_id, last_active_at) values (v_uid, now())
    on conflict (auth_user_id) do update set last_active_at = now();
  end if;
  return 'ok';
end;
$$;
revoke execute on function public.verify_email_check(text) from public, anon;
grant execute on function public.verify_email_check(text) to authenticated;

-- The admin lets a player in who can't reach his old email (after checking by other means).
create function public.admin_clear_email_check(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  update public.email_checks set passed_at = now(), code_hash = null
   where reason = 'dormant' and passed_at is null
     and auth_user_id = (select auth_user_id from public.profiles where id = p_player);
  if not found then raise exception 'This player isn''t waiting for an email code'; end if;
  perform public.admin_log(null, 'admin_clear_email_check', 'profiles', p_player, null);
end;
$$;
revoke execute on function public.admin_clear_email_check(uuid) from public, anon;
grant execute on function public.admin_clear_email_check(uuid) to authenticated;

-- What the /admin page needs, now with the email step.
create or replace function public.admin_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin_account() then jsonb_build_object('admin', false)
  else jsonb_build_object(
    'admin', true,
    'fresh_until', (select u.last_sign_in_at + interval '30 minutes' from auth.users u
                    where u.id = auth.uid() and u.last_sign_in_at > now() - interval '30 minutes'),
    'login_phone', (select nullif(u.phone, '') from auth.users u where u.id = auth.uid()),
    'email_ok', public.admin_email_ok(),
    'email', (select public.mask_email(u.email::text) from auth.users u
              where u.id = auth.uid() and u.email_confirmed_at is not null and nullif(u.email, '') is not null))
  end
$$;

-- Login alerts ("new_login") carry the device; the list now says so.
drop function public.claim_account_notices(text);
create function public.claim_account_notices(p_key text default null)
returns table (id bigint, player_id uuid, kind text, created_at timestamptz, first_name text, phones text[], emails text[],
               detail text)
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_all boolean := public.cron_key_ok(p_key); n record;
begin
  if not v_all and v_me is null then perform public.deny('Not allowed'); end if;
  for n in
    select a.id, a.player_id, a.kind, a.created_at, a.phones, a.emails, a.detail,
           split_part(btrim(p.full_name), ' ', 1) as first_name, p.phone,
           (select u.email from auth.users u
             where u.id = p.auth_user_id and u.email_confirmed_at is not null and nullif(u.email, '') is not null) as email
    from public.account_notices a join public.profiles p on p.id = a.player_id
    where a.claimed_at is null and (v_all or a.player_id = v_me)
    order by a.id
    for update of a skip locked
  loop
    update public.account_notices set claimed_at = now(), phones = null, emails = null where account_notices.id = n.id;
    id := n.id; player_id := n.player_id; kind := n.kind; created_at := n.created_at; first_name := n.first_name;
    phones := coalesce(n.phones, case when n.phone is null then '{}' else array[n.phone] end);
    emails := coalesce(n.emails, case when n.email is null then '{}' else array[n.email::text] end);
    detail := n.detail;
    return next;
  end loop;
end;
$$;
revoke execute on function public.claim_account_notices(text) from public;
grant execute on function public.claim_account_notices(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Indian mobile numbers only, no junk
-- -----------------------------------------------------------------------------
create function public.junk_mobile(p_ten text) returns boolean
language sql immutable set search_path = public as $$
  select p_ten ~ '^([0-9])\1{9}$'                         -- 9999999999
      or p_ten ~ '^[0-9]([0-9])\1{8}$'                    -- 9000000000
      or position(p_ten in '01234567890123456789') > 0    -- 6789012345
      or position(p_ten in '98765432109876543210') > 0    -- 9876543210
$$;

create or replace function public.normalize_phone(p_phone text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if length(v) = 11 and left(v, 1) = '0' then v := substr(v, 2); end if;
  if length(v) = 10 then v := '91' || v; end if;
  if v !~ '^91[6-9][0-9]{9}$' then
    raise exception 'Enter a valid mobile number: 10 digits starting with 6, 7, 8 or 9' using errcode = '22023';
  end if;
  if public.junk_mobile(substr(v, 3)) then
    raise exception 'That doesn''t look like a real mobile number' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- New sign-ups: Indian mobiles only. Held numbers (just changed away from, or
-- deleted in the last 30 days) can't sign up yet.
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
begin
  if v_phone is not null then
    begin
      perform public.normalize_phone(v_phone);
    exception when others then
      raise exception 'This number can''t be used' using errcode = '42501';
    end;
  end if;
  if v_phone is not null and exists (select 1 from public.held_numbers
                                     where fingerprint = public.phone_fingerprint(v_phone) and until > now()) then
    raise exception 'This number can''t be used yet' using errcode = '42501';
  end if;
  if public.app_open('signups_open') then return new; end if;
  if v_phone is not null and (
       exists (select 1 from public.profiles where phone = v_phone and deleted_at is null)
    or exists (select 1 from public.former_numbers
               where fingerprint = public.phone_fingerprint(v_phone) and expires_at > now())) then
    return new;
  end if;
  raise exception 'New sign-ups are paused' using errcode = '42501';
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Not on WhatsApp
-- -----------------------------------------------------------------------------
alter table public.profiles add column whatsapp_unreachable_at timestamptz;

alter table public.message_log
  add column sent_by uuid references public.profiles (id) on delete set null,
  add column meta_id text check (length(meta_id) <= 200),
  add column unreachable_at timestamptz;
create index on public.message_log (meta_id) where meta_id is not null;
create index on public.message_log (sent_by, unreachable_at) where unreachable_at is not null;

-- Meta's "this number can't get WhatsApp messages".
create function public.undeliverable_code(p_detail text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_detail, '') ~ '\(131026[:)]'
$$;

drop function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text);
create function public.log_message(
  p_template text, p_player uuid, p_team uuid, p_status text, p_detail text default null,
  p_match uuid default null, p_stage int default null, p_amount_paise bigint default null, p_key text default null,
  p_meta_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_unreachable boolean := p_status = 'failed' and public.undeliverable_code(p_detail);
begin
  if not (public.cron_key_ok(p_key) or public.is_admin() or (p_team is not null and public.is_manager(p_team))) then
    perform public.deny('Not allowed');
  end if;
  -- The bell gets the reminder too, the first time this stage comes round.
  if p_template = 'dues_reminder' and not exists (
       select 1 from public.message_log l where l.template = 'dues_reminder' and l.player_id = p_player
          and l.team_id = p_team and l.match_id is not distinct from p_match and l.stage is not distinct from p_stage) then
    perform public.notify(p_player, 'dues_reminder', 'Reminder: you owe ' || public.notif_rupees(p_amount_paise),
      'To ' || (select name from public.teams where id = p_team) || '. Tap to pay.',
      '/teams/' || p_team || '/pay', p_team, p_match);
  end if;
  insert into public.message_log (template, player_id, team_id, match_id, stage, amount_paise, status, detail,
                                  sent_by, meta_id, unreachable_at)
  values (p_template, p_player, p_team, p_match, p_stage, p_amount_paise, p_status, left(p_detail, 300),
          case when p_key is null then public.me() end, left(p_meta_id, 200),
          case when v_unreachable and p_template = 'team_invite' then now() end);
  if v_unreachable then
    update public.profiles set whatsapp_unreachable_at = now() where id = p_player and auth_user_id is null;
  end if;
end;
$$;
revoke execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text, text) from public;
grant execute on function public.log_message(text, uuid, uuid, text, text, uuid, int, bigint, text, text) to anon, authenticated;

-- WhatsApp tells us later that a message never arrived (the webhook, with the server's key).
create function public.whatsapp_undeliverable(p_key text, p_meta_id text, p_code int) returns void
language plpgsql security definer set search_path = public as $$
declare l public.message_log;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  update public.message_log
     set status = 'failed', detail = left('WhatsApp couldn''t deliver it (' || coalesce(p_code::text, '?') || ')', 300),
         unreachable_at = case when p_code = 131026 and template = 'team_invite' then coalesce(unreachable_at, now()) end
   where meta_id = p_meta_id
   returning * into l;
  if l.id is not null and p_code = 131026 then
    update public.profiles set whatsapp_unreachable_at = coalesce(whatsapp_unreachable_at, now())
     where id = l.player_id and auth_user_id is null;
  end if;
end;
$$;
revoke execute on function public.whatsapp_undeliverable(text, text, int) from public;
grant execute on function public.whatsapp_undeliverable(text, text, int) to anon, authenticated;

-- No invites to a number WhatsApp has already refused.
create or replace function public.invite_message_data(p_team uuid, p_player uuid)
returns table (phone text, first_name text, captain_name text, team_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can invite players'); end if;
  return query
    select p.phone, split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select c.full_name from public.profiles c where c.id = t.captain_id)), ' ', 1), t.name
    from public.profiles p
    join public.team_members tm on tm.player_id = p.id and tm.team_id = p_team and tm.status = 'active'
    join public.teams t on t.id = p_team
    where p.id = p_player and p.auth_user_id is null and p.phone is not null and p.deleted_at is null
      and p.whatsapp_unreachable_at is null
      and not exists (select 1 from public.message_log l where l.template = 'team_invite'
                      and l.player_id = p_player and l.team_id = p_team and l.status = 'sent');
end;
$$;

-- The roster tells the captain and treasurer who can't get WhatsApp messages.
drop function public.team_roster(uuid);
create function public.team_roster(p_team uuid)
returns table (
  player_id uuid, full_name text, avatar_url text, verified boolean,
  member_status public.member_status, role text, upi_id text, phone text,
  player_types text[], pay_grade text, dues_count int, whatsapp_ok boolean
)
language plpgsql stable security definer set search_path = public as $$
declare v_manager boolean := public.is_manager(p_team);
begin
  if not (public.is_member(p_team) or public.is_admin()) then
    perform public.deny('You are not in this team');
  end if;
  return query
    select p.id, p.full_name, p.avatar_url, p.verified_at is not null, tm.status,
           case when p.id = t.captain_id then 'captain'
                when p.id = t.treasurer_id then 'treasurer'
                else 'player' end,
           case when v_manager or public.is_admin() or p.id in (t.captain_id, t.treasurer_id) or p.id = public.me()
                then p.upi_id end,
           case when v_manager or p.id = public.me() then p.phone
                when public.is_admin() then public.mask_phone(p.phone) end,
           p.player_types, p.pay_grade, p.dues_count,
           case when v_manager or public.is_admin() then p.whatsapp_unreachable_at is null end
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id
    join public.teams t on t.id = tm.team_id
    where tm.team_id = p_team
    order by tm.status, p.full_name;
end;
$$;
revoke execute on function public.team_roster(uuid) from public, anon;
grant execute on function public.team_roster(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Adding players: per-captain limits, team size, unreachable pause
-- -----------------------------------------------------------------------------
update public.rate_limits set max_count = 20 where action = 'add_player';
insert into public.rate_limits (action, max_count, per) values ('add_player_day', 30, interval '1 day')
on conflict (action) do nothing;

alter table public.teams add column max_players int check (max_players between 2 and 500);

-- The rate is now checked inside add_player (re-adding a removed player counts too).
drop trigger if exists limit_actions on public.team_members;
drop function if exists public.limit_add_player();

-- 3 numbers he added couldn't get WhatsApp in the last 24 hours: paused until the
-- oldest of those three is a day old.
create function public.adding_paused_until(p_captain uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (array_agg(unreachable_at order by unreachable_at desc))[3] + interval '24 hours'
  from public.message_log
  where sent_by = p_captain and template = 'team_invite' and unreachable_at > now() - interval '24 hours'
  having count(*) >= 3
$$;
revoke execute on function public.adding_paused_until(uuid) from public, anon, authenticated;

create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me      uuid := public.require_me();
  v_phone   text := public.normalize_phone(p_phone);
  v_captain boolean := public.is_captain(p_team);
  v_admin   boolean := public.is_admin();
  v_player  uuid;
  v_was     public.member_status;
  v_max     int;
  v_until   timestamptz;
  v_hour    public.rate_limits;
  v_day     public.rate_limits;
begin
  if not (v_captain or v_admin) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is not null then
    select status into v_was from public.team_members where team_id = p_team and player_id = v_player;
  end if;

  -- Limits, only when this really adds someone (not the captain himself, not the admin).
  if v_was is distinct from 'active' and v_player is distinct from v_me and not v_admin then
    select coalesce(max_players, 50) into v_max from public.teams where id = p_team;
    if (select count(*) from public.team_members where team_id = p_team and status = 'active') >= v_max then
      perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
        'or email hello@cricsplit.com to raise the limit', v_max));
    end if;
    v_until := public.adding_paused_until(v_me);
    if v_until is not null then
      perform public.deny('Adding players is paused until ' || public.india_time(v_until)
        || ': 3 numbers you added today couldn''t get WhatsApp messages. Check the numbers with your players');
    end if;
    select * into v_hour from public.rate_limits where action = 'add_player';
    select * into v_day from public.rate_limits where action = 'add_player_day';
    if v_hour.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_hour.per) >= v_hour.max_count then
      perform public.deny(format('You can add up to %s players an hour. Please try again a little later', v_hour.max_count));
    end if;
    if v_day.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_day.per) >= v_day.max_count then
      perform public.deny(format('You can add up to %s players a day. Please try again tomorrow', v_day.max_count));
    end if;
    insert into public.rate_events (actor, action) values (v_me, 'add_player');
  end if;

  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';

  if not v_captain and v_was is distinct from 'active' then
    perform public.admin_log(p_team, 'admin_add_player', 'team_members', v_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = v_player)));
  end if;
  return v_player;
end;
$$;

-- What the Add player screen shows: how many places are left today and in the team.
create function public.add_player_allowance(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_max int;
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can add players'); end if;
  select coalesce(max_players, 50) into v_max from public.teams where id = p_team;
  return jsonb_build_object(
    'team_max', v_max,
    'team_count', (select count(*) from public.team_members where team_id = p_team and status = 'active'),
    'hour_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 hour')),
    'day_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player_day')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 day')),
    'paused_until', public.adding_paused_until(v_me));
end;
$$;
revoke execute on function public.add_player_allowance(uuid) from public, anon;
grant execute on function public.add_player_allowance(uuid) to authenticated;

-- The admin raises (or resets, with null) one team's player limit.
create function public.admin_set_team_max_players(p_team uuid, p_max int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_max is not null and (p_max < 2 or p_max > 500) then raise exception 'Pick a number from 2 to 500'; end if;
  update public.teams set max_players = p_max where id = p_team;
  if not found then raise exception 'Team not found'; end if;
  perform public.admin_log(p_team, 'admin_set_team_max_players', 'teams', p_team, jsonb_build_object('max', p_max));
end;
$$;
revoke execute on function public.admin_set_team_max_players(uuid, int) from public, anon;
grant execute on function public.admin_set_team_max_players(uuid, int) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Deleting an account: 30 days before the number can sign up again, at most
--    2 deletions in 12 months.
-- -----------------------------------------------------------------------------
create table public.number_deletions (
  fingerprint text not null,
  deleted_at  timestamptz not null default now()
);
create index on public.number_deletions (fingerprint, deleted_at);
alter table public.number_deletions enable row level security;
revoke all on public.number_deletions from anon, authenticated;

create or replace function public.try_complete_deletion(p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_auth uuid; v_phone text; r record; v_fp text;
begin
  select auth_user_id, phone into v_auth, v_phone from public.profiles
   where id = p_player and deletion_requested_at is not null and deleted_at is null;
  if not found then return false; end if;
  -- Still owes a team, or holds team money that has to be handed over first.
  if exists (select 1 from public.balances_for(null, p_player) where net_paise > 0) then
    return false;
  end if;

  -- Anything a team still owes him is given up, and recorded as such.
  for r in select team_id, net_paise from public.balances_for(null, p_player) where net_paise < 0 loop
    insert into public.payments
      (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by)
    values
      (r.team_id, p_player, -r.net_paise, 'out', 'write_off', 'Refund given up: account deleted', 'confirmed', now(),
       coalesce(public.me(), p_player), now(), coalesce(public.me(), p_player));
  end loop;

  -- Remember the number for 12 months, as a fingerprint only; hold it for 30 days.
  if v_phone is null and v_auth is not null then
    select nullif(phone, '') into v_phone from auth.users where id = v_auth;
  end if;
  if v_phone is not null then
    v_fp := public.phone_fingerprint(v_phone);
    insert into public.former_numbers (fingerprint, profile_id)
    values (v_fp, p_player)
    on conflict (fingerprint) do update
      set profile_id = excluded.profile_id, deleted_at = now(), expires_at = now() + interval '12 months';
    insert into public.number_deletions (fingerprint) values (v_fp);
    insert into public.held_numbers (fingerprint, until) values (v_fp, now() + interval '30 days')
    on conflict (fingerprint) do update set until = greatest(held_numbers.until, excluded.until);
  end if;

  update public.teams set treasurer_id = null where treasurer_id = p_player;
  update public.team_members set status = 'removed', left_at = now()
   where player_id = p_player and status = 'active';
  update public.profiles
     set full_name = 'Former player', phone = null, upi_id = null, upi_enc = null, avatar_url = null,
         player_types = '{}', auth_user_id = null, history_consent_at = null, deleted_at = now()
   where id = p_player;

  if v_auth is not null then
    begin
      delete from auth.users where id = v_auth;
    exception when others then
      raise warning 'Could not delete login %: %', v_auth, sqlerrm;
    end;
  end if;
  return true;
end;
$$;
revoke execute on function public.try_complete_deletion(uuid) from public, anon, authenticated;

-- When this number may be deleted again (null: now).
create function public.deletion_allowed_from(p_phone text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (array_agg(deleted_at order by deleted_at desc))[2] + interval '12 months'
  from public.number_deletions
  where fingerprint = public.phone_fingerprint(p_phone) and deleted_at > now() - interval '12 months'
  having count(*) >= 2
$$;
revoke execute on function public.deletion_allowed_from(text) from public, anon, authenticated;

create or replace function public.request_account_deletion() returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_phone text; v_from timestamptz;
begin
  if exists (select 1 from public.teams where captain_id = v_me) then
    perform public.deny('Hand over captaincy of your teams before deleting your account');
  end if;
  select coalesce(p.phone, nullif(u.phone, '')) into v_phone
    from public.profiles p left join auth.users u on u.id = p.auth_user_id where p.id = v_me;
  v_from := case when v_phone is not null then public.deletion_allowed_from(v_phone) end;
  if v_from is not null then
    perform public.deny('This number has already been deleted from CricSplit twice in the last 12 months. You can delete it again from '
      || to_char(v_from at time zone 'Asia/Kolkata', 'FMDD Mon YYYY'));
  end if;
  if not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp';
  end if;
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = v_me;
  return case when public.try_complete_deletion(v_me) then 'deleted' else 'pending' end;
end;
$$;

create or replace function public.forget_expired_numbers() returns int
language sql security definer set search_path = public as $$
  with d as (delete from public.former_numbers where expires_at <= now() returning 1),
       n as (delete from public.number_deletions where deleted_at <= now() - interval '12 months' returning 1)
  select ((select count(*) from d) + (select count(*) from n))::int
$$;
revoke execute on function public.forget_expired_numbers() from public, anon, authenticated;

revoke execute on function public.device_label(text) from public, anon, authenticated;
revoke execute on function public.india_time(timestamptz) from public, anon, authenticated;
revoke execute on function public.junk_mobile(text) from public, anon, authenticated;
revoke execute on function public.undeliverable_code(text) from public, anon, authenticated;

-- =============================================================================
-- Security round, group 3a: account standing (owner, 26 Nov 2026; decisions in
-- docs/NEXT-BUILDS.md section S, group 3).
--
--  1. Only the admin warns, holds, bans or lifts. Every step has a reason, is
--     logged, and the player gets an email (and a bell item, except a ban).
--  2. Warning: nothing else changes; on his record for 12 months.
--  3. 14-day hold: he can log in, see everything and pay what he owes, but can't
--     create or change anything else. Captain/treasurer powers stop while it lasts.
--     Ends by itself.
--  4. Ban: every login ends, he can't log in again (the code sender refuses his
--     number with the usual "can't send a code" wording), and his number can't
--     sign up or be moved onto another account. His dues stay on the team's books.
--  5. A held or banned captain: the team's treasurer takes over as captain; with
--     no treasurer the team shows "Needs a captain" in Admin.
--  6. Automatic signals (adding paused, unreachable numbers, login-code floods)
--     only show as flags in Admin; nothing happens by itself.
--  7. Records are deleted after 12 months, except while a ban lasts.
-- =============================================================================

alter table public.profiles
  add column suspended_until timestamptz,
  add column banned_at timestamptz;

create table public.account_actions (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted')),
  reason text not null check (length(reason) between 5 and 200),
  until timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index account_actions_player_idx on public.account_actions (player_id, created_at desc);
alter table public.account_actions enable row level security;
revoke all on public.account_actions from anon, authenticated;

-- Notices for the player (email; bell for all but a ban).
alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login',
                  'warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted'));
alter table public.account_notices drop constraint account_notices_detail_check;
alter table public.account_notices add constraint account_notices_detail_check check (length(detail) <= 300);

-- -----------------------------------------------------------------------------
-- Where a player stands: 'banned', 'held' or 'ok'.
-- -----------------------------------------------------------------------------
create function public.standing_of(p_player uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.banned_at is not null then 'banned'
              when p.suspended_until > now() then 'held'
              else 'ok' end
  from public.profiles p where p.id = p_player
$$;
revoke execute on function public.standing_of(uuid) from public, anon, authenticated;

create function public.hold_message(p_until timestamptz) returns text
language sql stable set search_path = public as $$
  select 'Your account is on hold until ' || to_char(p_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      || ', so you can''t do this. You can still see your teams and pay what you owe. To appeal, email hello@cricsplit.com'
$$;
revoke execute on function public.hold_message(timestamptz) from public, anon, authenticated;

-- Banned accounts are nobody: every check that starts from me() sees no one.
create or replace function public.me() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.auth_user_id = auth.uid()
    and p.banned_at is null
    and public.session_live()
    and not exists (select 1 from public.email_checks c
                    where c.auth_user_id = auth.uid() and c.reason = 'dormant' and c.passed_at is null)
$$;

-- me(), but nobody while on hold (captain/treasurer powers stop).
create function public.me_active() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.id = public.me() and (p.suspended_until is null or p.suspended_until <= now())
$$;
revoke execute on function public.me_active() from public, anon;
grant execute on function public.me_active() to authenticated;

create or replace function public.is_manager(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.teams
    where id = p_team and public.me_active() in (captain_id, treasurer_id)
  )
$$;

create or replace function public.is_captain(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teams where id = p_team and captain_id = public.me_active())
$$;

-- The old require_me (signed in, not held by a "Give up"): paying and reading
-- notifications still work on a 14-day hold.
create function public.require_me_to_pay() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.me(); v_until timestamptz;
begin
  if v is null then raise exception 'Please sign in first' using errcode = '42501'; end if;
  select on_hold_until into v_until from public.profiles where id = v;
  if v_until > now() then
    perform public.deny('Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      || ' because of an unpaid debt a team wrote off. Settle it with the captain to lift the hold sooner');
  end if;
  return v;
end;
$$;
revoke execute on function public.require_me_to_pay() from public, anon;
grant execute on function public.require_me_to_pay() to authenticated;

-- Everything else that changes something stops on a 14-day hold.
create or replace function public.require_me() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid := public.require_me_to_pay(); v_until timestamptz;
begin
  select suspended_until into v_until from public.profiles where id = v;
  if v_until > now() then perform public.deny(public.hold_message(v_until)); end if;
  return v;
end;
$$;

-- A held captain who tries a captain's job hears why, not "Only the captain can".
create function public.my_hold_message() returns text
language sql stable security definer set search_path = public as $$
  select public.hold_message(p.suspended_until) from public.profiles p
  where p.id = public.me() and p.suspended_until > now()
$$;
revoke execute on function public.my_hold_message() from public;
grant execute on function public.my_hold_message() to anon, authenticated;

create or replace function public.deny(p_message text) returns void
language plpgsql set search_path = public as $$
declare v text;
begin
  -- Captain/treasurer refusals ("Only the captain or treasurer can…") become the
  -- hold message for someone on hold; every other refusal keeps its own words.
  if p_message ~ '^Only (the|a) captain' then v := public.my_hold_message(); end if;
  raise exception '%', coalesce(v, p_message) using errcode = '42501';
end;
$$;

-- The one captain check that didn't go through is_captain().
create or replace function public.fix_unverified_player(p_player uuid, p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.team_members tm join public.teams t on t.id = tm.team_id
    where tm.player_id = p_player and t.captain_id = public.me_active()
  ) then
    perform public.deny('Only a captain of this player''s team can edit them');
  end if;
  if exists (select 1 from public.profiles where id = p_player and verified_at is not null) then
    perform public.deny('This player has verified their account; only they can change their details');
  end if;
  update public.profiles
     set full_name = btrim(p_full_name), phone = public.normalize_phone(p_phone)
   where id = p_player;
end;
$$;

-- A held or banned player can't be made captain or treasurer.
create function public.guard_team_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.captain_id is distinct from old.captain_id and public.standing_of(new.captain_id) <> 'ok' then
    raise exception 'This player''s account is on hold or banned, so he can''t be captain' using errcode = '42501';
  end if;
  if new.treasurer_id is not null and new.treasurer_id is distinct from old.treasurer_id
     and public.standing_of(new.treasurer_id) <> 'ok' then
    raise exception 'This player''s account is on hold or banned, so he can''t be treasurer' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger guard_roles before update of captain_id, treasurer_id on public.teams
  for each row execute function public.guard_team_roles();

-- -----------------------------------------------------------------------------
-- Paying, notifications and announcements keep working on a hold.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_payment(p_team uuid, p_amount_paise bigint, p_method payment_method, p_app text, p_utr text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team))
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$function$

;
CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[], p_all boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := public.require_me_to_pay(); n int;
begin
  update public.notifications set read_at = now()
   where player_id = v_me and read_at is null
     and (coalesce(p_all, false) or id = any(coalesce(p_ids, '{}')));
  get diagnostics n = row_count;
  return n;
end;
$function$

;
CREATE OR REPLACE FUNCTION public.open_notification(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := public.require_me_to_pay(); v_link text; v_found boolean;
begin
  update public.notifications set read_at = coalesce(read_at, now())
   where id = p_id and player_id = v_me
  returning link, true into v_link, v_found;
  if not coalesce(v_found, false) then return null; end if;
  return coalesce(v_link, '/notifications');
end;
$function$

;
CREATE OR REPLACE FUNCTION public.mark_announcements_seen(p_upto timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := public.require_me_to_pay();
begin
  update public.profiles
     set announcements_seen_at = greatest(coalesce(announcements_seen_at, '-infinity'), least(p_upto, now()))
   where id = v_me;
end;
$function$

;
CREATE OR REPLACE FUNCTION public.accept_history_visibility()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.profiles set history_consent_at = coalesce(history_consent_at, now())
  where id = public.require_me_to_pay();
$function$

;

-- -----------------------------------------------------------------------------
-- Logins: a banned account's logins end at once, and no new code goes to it.
-- -----------------------------------------------------------------------------
create or replace function public.claim_session(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid := public.my_session_id();
  v_created timestamptz;
begin
  if v_uid is null then perform public.deny('Please sign in first'); end if;
  if p_kind is null or p_kind not in ('app', 'web') then raise exception 'Say app or web'; end if;
  if exists (select 1 from public.profiles where auth_user_id = v_uid and banned_at is not null) then
    delete from auth.sessions where user_id = v_uid;
    return jsonb_build_object('ended', true, 'banned', true);
  end if;
  if v_sid is null then
    return jsonb_build_object('ended', false, 'check', public.email_check_needed());
  end if;
  select created_at into v_created from auth.sessions where id = v_sid and user_id = v_uid;
  if not found then return jsonb_build_object('ended', true); end if;

  delete from public.session_logins l
   where l.auth_user_id = v_uid and not exists (select 1 from auth.sessions s where s.id = l.session_id);
  insert into public.session_logins (session_id, auth_user_id, kind) values (v_sid, v_uid, p_kind)
  on conflict (session_id) do update set kind = excluded.kind;
  -- A newer login of the same kind: this one has been replaced.
  if exists (select 1 from public.session_logins l join auth.sessions s on s.id = l.session_id
             where l.auth_user_id = v_uid and l.kind = p_kind and l.session_id <> v_sid and s.created_at > v_created) then
    delete from auth.sessions where id = v_sid;
    return jsonb_build_object('ended', true);
  end if;
  delete from auth.sessions s using public.session_logins l
   where l.session_id = s.id and l.auth_user_id = v_uid and l.kind = p_kind and s.id <> v_sid;
  insert into public.login_security (auth_user_id, last_active_at) values (v_uid, now())
  on conflict (auth_user_id) do update set last_active_at = now();
  return jsonb_build_object('ended', false, 'check', public.email_check_needed());
end;
$$;

create or replace function public.login_code_allowed(p_phone text, p_key text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_hash text := encode(extensions.digest('cricsplit-code:' || v_digits, 'sha256'), 'hex');
  r public.rate_limits;
begin
  if not public.cron_key_ok(p_key) then return 'denied'; end if;
  -- A banned account gets no code (the screen shows the usual "can't send a code" words).
  if exists (select 1 from public.profiles where phone = v_digits and banned_at is not null) then
    return 'banned';
  end if;
  delete from public.code_sends where at < now() - interval '1 day';
  -- One check at a time, so two quick requests can't both slip under a limit.
  perform pg_advisory_xact_lock(hashtext('cricsplit_login_codes'));

  select * into r from public.rate_limits where action = 'login_code_number_hour';
  if found and (select count(*) from public.code_sends where phone_hash = v_hash and at > now() - r.per) >= r.max_count then
    return 'number';
  end if;
  select * into r from public.rate_limits where action = 'login_code_number_day';
  if found and (select count(*) from public.code_sends where phone_hash = v_hash and at > now() - r.per) >= r.max_count then
    return 'number';
  end if;
  select * into r from public.rate_limits where action = 'login_code_all_hour';
  if found and (select count(*) from public.code_sends where at > now() - r.per) >= r.max_count then
    return 'busy';
  end if;

  insert into public.code_sends (phone_hash) values (v_hash);
  return 'ok';
end;
$$;

-- -----------------------------------------------------------------------------
-- The admin's buttons: Warn, Hold (14 days), Ban, Lift.
-- -----------------------------------------------------------------------------

-- The checks every button shares; returns the cleaned reason.
create function public.standing_target(p_player uuid, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare v_reason text; p public.profiles;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into p from public.profiles where id = p_player;
  if not found or p.deleted_at is not null then raise exception 'Player not found'; end if;
  if p.is_admin then raise exception 'An admin account can''t be warned, held or banned'; end if;
  v_reason := public.clean_free_text(p_reason, 200);
  if v_reason is null or length(v_reason) < 5 then raise exception 'Give a reason (at least 5 characters)'; end if;
  return v_reason;
end;
$$;
revoke execute on function public.standing_target(uuid, text) from public, anon, authenticated;

-- The player hears about it by email (the bell too, except for a ban).
create function public.standing_notice(p_player uuid, p_kind text, p_reason text) returns void
language sql security definer set search_path = public as $$
  insert into public.account_notices (player_id, kind, phones, emails, detail)
  values (p_player, p_kind, '{}', null, p_reason);
$$;
revoke execute on function public.standing_notice(uuid, text, text) from public, anon, authenticated;

-- A held or banned captain: the treasurer takes over (if he's in good standing).
-- With no treasurer, the team shows "Needs a captain" in Admin.
create function public.hand_over_teams(p_player uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.teams t
     set captain_id = t.treasurer_id, treasurer_id = null
   where t.captain_id = p_player and t.closed_at is null and t.treasurer_id is not null
     and public.standing_of(t.treasurer_id) = 'ok';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.hand_over_teams(uuid) from public, anon, authenticated;

create function public.admin_warn(p_player uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.standing_target(p_player, p_reason);
begin
  if public.standing_of(p_player) = 'banned' then raise exception 'This player is already banned'; end if;
  insert into public.account_actions (player_id, kind, reason, created_by) values (p_player, 'warning', v_reason, public.me());
  perform public.standing_notice(p_player, 'warning', v_reason);
  perform public.admin_log(null, 'admin_warn', 'profiles', p_player, jsonb_build_object('reason', v_reason));
end;
$$;

create function public.admin_hold(p_player uuid, p_reason text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.standing_target(p_player, p_reason); v_until timestamptz := now() + interval '14 days';
  v_now timestamptz;
begin
  case public.standing_of(p_player)
    when 'banned' then raise exception 'This player is already banned';
    when 'held' then
      select suspended_until into v_now from public.profiles where id = p_player;
      raise exception 'This player is already on hold until %', to_char(v_now at time zone 'Asia/Kolkata', 'DD Mon YYYY');
    else null;
  end case;
  update public.profiles set suspended_until = v_until where id = p_player;
  insert into public.account_actions (player_id, kind, reason, until, created_by)
  values (p_player, 'hold', v_reason, v_until, public.me());
  perform public.hand_over_teams(p_player);
  perform public.standing_notice(p_player, 'hold', v_reason);
  perform public.admin_log(null, 'admin_hold', 'profiles', p_player, jsonb_build_object('reason', v_reason, 'until', v_until));
  return v_until;
end;
$$;

create function public.admin_ban(p_player uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_reason text := public.standing_target(p_player, p_reason); p public.profiles;
begin
  if public.standing_of(p_player) = 'banned' then raise exception 'This player is already banned'; end if;
  update public.profiles set banned_at = now(), suspended_until = null where id = p_player returning * into p;
  insert into public.account_actions (player_id, kind, reason, created_by) values (p_player, 'ban', v_reason, public.me());
  -- Every login ends now.
  if p.auth_user_id is not null then delete from auth.sessions where user_id = p.auth_user_id; end if;
  -- His number stays held while the ban lasts (even if the account is later deleted).
  if p.phone is not null then
    insert into public.held_numbers (fingerprint, until) values (public.phone_fingerprint(p.phone), 'infinity');
  end if;
  perform public.hand_over_teams(p_player);
  perform public.standing_notice(p_player, 'ban', v_reason);
  perform public.admin_log(null, 'admin_ban', 'profiles', p_player, jsonb_build_object('reason', v_reason));
end;
$$;

-- Ends a hold or a ban early (an appeal by email, or a mistake). The note is the reason.
create function public.admin_lift(p_player uuid, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare v_note text := public.standing_target(p_player, p_note); v_state text := public.standing_of(p_player);
  p public.profiles;
begin
  if v_state = 'banned' then
    update public.profiles set banned_at = null where id = p_player returning * into p;
    if p.phone is not null then
      delete from public.held_numbers where fingerprint = public.phone_fingerprint(p.phone) and until = 'infinity';
    end if;
  elsif v_state = 'held' then
    update public.profiles set suspended_until = null where id = p_player;
  else
    raise exception 'This player isn''t on hold or banned';
  end if;
  insert into public.account_actions (player_id, kind, reason, created_by)
  values (p_player, case v_state when 'banned' then 'ban_lifted' else 'hold_lifted' end, v_note, public.me());
  perform public.standing_notice(p_player, case v_state when 'banned' then 'ban_lifted' else 'hold_lifted' end, v_note);
  perform public.admin_log(null, 'admin_lift', 'profiles', p_player, jsonb_build_object('was', v_state, 'note', v_note));
  return v_state;
end;
$$;

revoke execute on function public.admin_warn(uuid, text), public.admin_hold(uuid, text), public.admin_ban(uuid, text),
  public.admin_lift(uuid, text) from public, anon;
grant execute on function public.admin_warn(uuid, text), public.admin_hold(uuid, text), public.admin_ban(uuid, text),
  public.admin_lift(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- What the admin sees: everyone with a record or a flag, and one player's history.
-- -----------------------------------------------------------------------------
create function public.standing_flags(p_player uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when public.adding_paused_until(p.id) > now() then 'Adding players paused' end,
    case when (select count(*) from public.profiles x
               where x.created_by = p.id and x.whatsapp_unreachable_at > now() - interval '7 days') >= 3
         then 'Added 3+ numbers not on WhatsApp (7 days)' end,
    case when p.phone is not null and (select count(*) from public.code_sends c
               where c.phone_hash = encode(extensions.digest('cricsplit-code:' || p.phone, 'sha256'), 'hex')) >= 10
         then 'Asked for 10+ login codes today' end
  ], null)
  from public.profiles p where p.id = p_player
$$;
revoke execute on function public.standing_flags(uuid) from public, anon, authenticated;

create function public.admin_standings()
returns table (player_id uuid, full_name text, avatar_url text, state text, until timestamptz,
               warnings integer, flags text[], last_kind text, last_reason text, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select p.id, p.full_name, p.avatar_url, public.standing_of(p.id), p.suspended_until,
           (select count(*)::int from public.account_actions a
             where a.player_id = p.id and a.kind = 'warning' and a.created_at > now() - interval '12 months'),
           public.standing_flags(p.id), l.kind, l.reason, l.created_at
    from public.profiles p
    left join lateral (select a.kind, a.reason, a.created_at from public.account_actions a
                       where a.player_id = p.id order by a.created_at desc limit 1) l on true
    where p.deleted_at is null and not p.is_admin
      and (p.banned_at is not null or p.suspended_until > now() or l.kind is not null
           or cardinality(public.standing_flags(p.id)) > 0)
    order by (p.banned_at is not null or p.suspended_until > now()) desc, coalesce(l.created_at, p.created_at) desc
    limit 200;
end;
$$;

create function public.admin_player_standing(p_player uuid)
returns table (kind text, reason text, until timestamptz, created_at timestamptz, by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select a.kind, a.reason, a.until, a.created_at, b.full_name
    from public.account_actions a left join public.profiles b on b.id = a.created_by
    where a.player_id = p_player
    order by a.created_at desc;
end;
$$;
revoke execute on function public.admin_standings(), public.admin_player_standing(uuid) from public, anon;
grant execute on function public.admin_standings(), public.admin_player_standing(uuid) to authenticated;

-- The player's own hold, for the strip on every page.
create function public.my_standing() returns table (state text, until timestamptz)
language sql stable security definer set search_path = public as $$
  select 'held', p.suspended_until from public.profiles p
  where p.id = public.me() and p.suspended_until > now()
$$;
revoke execute on function public.my_standing() from public, anon;
grant execute on function public.my_standing() to authenticated;

-- Records go after 12 months, except while a ban lasts (the daily run, with its key).
create function public.cron_forget_account_actions(p_key text) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  delete from public.account_actions a
   where a.created_at < now() - interval '12 months'
     and not exists (select 1 from public.profiles p where p.id = a.player_id and p.banned_at is not null);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cron_forget_account_actions(text) from public;
grant execute on function public.cron_forget_account_actions(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- The bell for standing notices (not for a ban: he can't log in to see it).
-- -----------------------------------------------------------------------------
create or replace function public.notify_account() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  if new.kind = 'ban' then return null; end if;
  if new.kind = 'hold' then
    select suspended_until into v_until from public.profiles where id = new.player_id;
  end if;
  perform public.notify(new.player_id, 'account_changed',
    case new.kind
      when 'upi_changed' then 'Your UPI ID was changed'
      when 'upi_removed' then 'Your UPI ID was removed'
      when 'phone_changed' then 'Your login number was changed'
      when 'email_changed' then 'Your email was changed'
      when 'warning' then 'A warning on your account'
      when 'hold' then 'Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      when 'hold_lifted' then 'The hold on your account was lifted'
      when 'ban_lifted' then 'The ban on your account was lifted'
      else 'An email was added to your account' end,
    case when new.kind in ('warning', 'hold', 'hold_lifted', 'ban_lifted')
      then coalesce(new.detail, '') || case when new.kind in ('warning', 'hold') then ' To appeal, email hello@cricsplit.com.' else '' end
      else 'If this wasn''t you, contact CricSplit straight away (Help, Contact us).' end,
    '/profile');
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Admin: teams whose captain is held or banned.
-- -----------------------------------------------------------------------------
create or replace function public.admin_attention()
returns table (kind text, title text, detail text, team_id uuid, ref_id uuid, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select 'review'::text, 'Payment In Review for over 3 days', t.name || ': ' || p.full_name || ', ₹' || (pm.amount_paise / 100)::text,
           pm.team_id, pm.id, pm.created_at
    from public.payments pm join public.teams t on t.id = pm.team_id join public.profiles p on p.id = pm.player_id
    where pm.status = 'claimed' and pm.created_at < now() - interval '3 days'
    union all
    select 'captain', 'Captain can''t log in', t.name || ': ' || c.full_name || case when c.deleted_at is not null then ' (deleted)' else ' (not registered)' end,
           t.id, t.id, t.created_at
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and (c.auth_user_id is null or c.deleted_at is not null)
    union all
    select 'captain', 'Team needs a captain',
           t.name || ': ' || c.full_name || case when c.banned_at is not null then ' is banned' else ' is on hold' end,
           t.id, t.id, coalesce(c.banned_at, c.suspended_until - interval '14 days')
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and c.deleted_at is null and (c.banned_at is not null or c.suspended_until > now())
    union all
    select 'draft', 'Draft match not finalized for over 7 days', t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
           m.team_id, m.id, m.created_at
    from public.matches m join public.teams t on t.id = m.team_id
    where m.status = 'draft' and m.created_at < now() - interval '7 days'
    union all
    select 'deletion', 'Waiting to be deleted (still owes)', p.full_name, null::uuid, p.id, p.deletion_requested_at
    from public.profiles p
    where p.deletion_requested_at is not null and p.deleted_at is null
    union all
    select 'question', 'Extra cost questioned, still open', t.name || ': ' || a.reason || ', ₹' || (a.amount_paise / 100)::text,
           a.team_id, a.match_id, a.created_at
    from public.match_adjustments a join public.teams t on t.id = a.team_id
    where a.status = 'questioned' and a.counts_from <= now()
    order by 6;
end;
$$;

drop function public.admin_team_list(text, text);
create function public.admin_team_list(p_filter text default 'active', p_query text default null)
returns table (team_id uuid, name text, logo_url text, created_at timestamptz, closed_at timestamptz, captain_id uuid,
               captain_name text, captain_can_login boolean, treasurer_name text, players integer, unregistered integer,
               matches integer, finalized integer, drafts integer, costs_paise bigint, outstanding_paise bigint,
               in_review integer, last_activity timestamptz, captain_standing text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at, t.closed_at,
           t.captain_id, c.full_name, c.auth_user_id is not null and c.deleted_at is null, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'draft'),
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
                     where e.team_id = t.id), 0),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed'),
           greatest(t.created_at, (select max(a.created_at) from public.audit_log a where a.team_id = t.id)),
           nullif(public.standing_of(t.captain_id), 'ok')
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    where (p_filter = 'all' or (p_filter = 'closed') = (t.closed_at is not null))
      and (nullif(btrim(coalesce(p_query, '')), '') is null or t.name ilike '%' || btrim(p_query) || '%')
    order by 18 desc nulls last, t.name;
end;
$$;
revoke execute on function public.admin_team_list(text, text) from public, anon;
grant execute on function public.admin_team_list(text, text) to authenticated;

-- =============================================================================
-- Fixes found in testing (owner, 27 Nov 2026):
--  1. A new login put two items in the bell: "New login: …" (its own) and, wrongly,
--     "An email was added to your account" (the account notice's bell step didn't
--     know login alerts and fell through to its last case). Since group 2.
--  2. "Log out everywhere" ends every OTHER login (app and other browsers); the one
--     it's pressed on stays logged in.
-- =============================================================================

create or replace function public.notify_account() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  -- A login alert has its own bell item ("New login: …"); a banned player can't log in to see one.
  if new.kind in ('new_login', 'ban') then return null; end if;
  if new.kind = 'hold' then
    select suspended_until into v_until from public.profiles where id = new.player_id;
  end if;
  perform public.notify(new.player_id, 'account_changed',
    case new.kind
      when 'upi_changed' then 'Your UPI ID was changed'
      when 'upi_removed' then 'Your UPI ID was removed'
      when 'phone_changed' then 'Your login number was changed'
      when 'email_changed' then 'Your email was changed'
      when 'email_added' then 'An email was added to your account'
      when 'warning' then 'A warning on your account'
      when 'hold' then 'Your account is on hold until ' || to_char(v_until at time zone 'Asia/Kolkata', 'DD Mon YYYY')
      when 'hold_lifted' then 'The hold on your account was lifted'
      when 'ban_lifted' then 'The ban on your account was lifted'
      else 'Your account details were changed' end,
    case when new.kind in ('warning', 'hold', 'hold_lifted', 'ban_lifted')
      then coalesce(new.detail, '') || case when new.kind in ('warning', 'hold') then ' To appeal, email hello@cricsplit.com.' else '' end
      else 'If this wasn''t you, contact CricSplit straight away (Help, Contact us).' end,
    '/profile');
  return null;
end;
$$;

-- Ends every other login of this account; this one carries on.
create or replace function public.log_out_everywhere() returns integer
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_sid uuid := public.my_session_id(); n int;
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  delete from auth.sessions where user_id = auth.uid() and id is distinct from v_sid;
  get diagnostics n = row_count;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, v_me, 'logged_out_everywhere', 'profiles', v_me, jsonb_build_object('logins', n));
  return n;
end;
$$;

-- =============================================================================
-- Security round, group 3b: reports and money disputes (owner, 26-27 Nov 2026;
-- decisions in docs/NEXT-BUILDS.md section S, group 3).
--
--  1. "Report a problem" on a payment, a match or a teammate: a reason from a short
--     list + an optional note (200, the usual text rules). Money reasons on a payment
--     or a match are a dispute; the rest are reports.
--  2. 5 a day per player, one open report per item each; held players can't report.
--  3. Everything goes straight to the admin (Admin, Reports): Open → Looking into it →
--     Resolved (note) / Dismissed (note). The person who raised it gets a bell item
--     when it's closed. The team's captain and treasurer see their team's disputes
--     (and get a bell item when one is raised) but don't decide them.
--  4. A dispute never changes amounts; fixes go through the usual adjustments.
--  5. Reports about a player that the admin upheld show as a flag on him (nothing
--     happens by itself). Closed reports are deleted after 12 months.
-- =============================================================================

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  kind text not null check (kind in ('report', 'dispute')),
  target_kind text not null check (target_kind in ('payment', 'match', 'player')),
  payment_id uuid references public.payments(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  player_id uuid references public.profiles(id) on delete cascade,
  reason text not null,
  note text check (length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'looking', 'resolved', 'dismissed', 'withdrawn')),
  resolution text check (length(resolution) <= 200),
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_one_target check (
    (target_kind = 'payment') = (payment_id is not null)
    and (target_kind = 'match') = (match_id is not null)
    and (target_kind = 'player') = (player_id is not null)),
  constraint reports_reason check (
    (target_kind = 'payment' and reason in ('paid_not_counted', 'wrong_amount', 'not_mine', 'other'))
    or (target_kind = 'match' and reason in ('did_not_play', 'wrong_share', 'wrong_details', 'other'))
    or (target_kind = 'player' and reason in ('fake_player', 'impersonation', 'abusive', 'other')))
);
create index reports_status_idx on public.reports (status, created_at desc);
create index reports_team_idx on public.reports (team_id) where kind = 'dispute';
create unique index reports_one_open on public.reports
  (reporter_id, target_kind, coalesce(payment_id, match_id, player_id))
  where status in ('open', 'looking');
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values ('report', 5, interval '1 day')
on conflict (action) do nothing;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed'));

-- Money reasons are disputes; the rest are reports.
create function public.report_kind(p_target_kind text, p_reason text) returns text
language sql immutable set search_path = public as $$
  select case when (p_target_kind = 'payment' and p_reason in ('paid_not_counted', 'wrong_amount', 'not_mine'))
                or (p_target_kind = 'match' and p_reason in ('did_not_play', 'wrong_share'))
              then 'dispute' else 'report' end
$$;
revoke execute on function public.report_kind(text, text) from public, anon, authenticated;

-- What a player may report, and where it belongs. Refuses anything he can't see.
create function public.report_target(p_target_kind text, p_target uuid)
returns table (team_id uuid, team_name text, label text, payment_id uuid, match_id uuid, player_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then perform public.deny('Please sign in first'); end if;
  if p_target_kind = 'payment' then
    return query
      select p.team_id, t.name,
             'Payment of ₹' || to_char(p.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
               || to_char(p.paid_at at time zone 'Asia/Kolkata', 'DD Mon') || ' (' || t.name || ')',
             p.id, null::uuid, null::uuid
      from public.payments p join public.teams t on t.id = p.team_id
      where p.id = p_target and (p.player_id = v_me or public.is_manager(p.team_id));
  elsif p_target_kind = 'match' then
    return query
      select m.team_id, t.name,
             t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
             null::uuid, m.id, null::uuid
      from public.matches m join public.teams t on t.id = m.team_id
      where m.id = p_target and public.is_member(m.team_id);
  elsif p_target_kind = 'player' then
    return query
      select t.id, t.name, x.full_name, null::uuid, null::uuid, x.id
      from public.profiles x
      join public.team_members them on them.player_id = x.id and them.status = 'active'
      join public.team_members us on us.team_id = them.team_id and us.player_id = v_me and us.status = 'active'
      join public.teams t on t.id = them.team_id
      where x.id = p_target and x.id <> v_me and x.deleted_at is null
      order by t.created_at
      limit 1;
  end if;
  if not found then raise exception 'You can''t report this' using errcode = '42501'; end if;
end;
$$;
revoke execute on function public.report_target(text, uuid) from public, anon;
grant execute on function public.report_target(text, uuid) to authenticated;

create function public.raise_report(p_target_kind text, p_target uuid, p_reason text, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); t record; v_note text := public.clean_free_text(p_note, 200);
  v_kind text; v_id uuid;
begin
  select * into t from public.report_target(p_target_kind, p_target);
  if p_reason is null or p_reason = '' then raise exception 'Pick what the problem is'; end if;
  if p_reason = 'other' and v_note is null then raise exception 'Say what the problem is in the note'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = v_me and r.status in ('open', 'looking')
             and r.target_kind = p_target_kind and coalesce(r.payment_id, r.match_id, r.player_id) = p_target) then
    raise exception 'You''ve already reported this. We''ll let you know when it''s looked at';
  end if;
  perform public.rate_limit('report');
  v_kind := public.report_kind(p_target_kind, p_reason);
  insert into public.reports (reporter_id, team_id, kind, target_kind, payment_id, match_id, player_id, reason, note)
  values (v_me, t.team_id, v_kind, p_target_kind, t.payment_id, t.match_id, t.player_id, p_reason, v_note)
  returning id into v_id;
  -- The captain and treasurer see their team's disputes (they don't decide them).
  if v_kind = 'dispute' then
    perform public.notify(x.id, 'dispute_raised', 'A player disputed ' || case p_target_kind when 'payment' then 'a payment' else 'a match' end,
      t.label || '. CricSplit will look into it; you''ll see the outcome here.', '/teams/' || t.team_id || '/payments', t.team_id)
    from (select captain_id as id from public.teams where id = t.team_id
          union select treasurer_id from public.teams where id = t.team_id and treasurer_id is not null) x
    where x.id <> v_me;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.raise_report(text, uuid, text, text) from public, anon;
grant execute on function public.raise_report(text, uuid, text, text) to authenticated;

-- Taking it back while it's still open.
create function public.withdraw_report(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.reports set status = 'withdrawn', closed_at = now(), closed_by = public.me()
   where id = p_id and reporter_id = public.me() and status in ('open', 'looking');
  if not found then raise exception 'This report can''t be taken back now'; end if;
end;
$$;
revoke execute on function public.withdraw_report(uuid) from public, anon;
grant execute on function public.withdraw_report(uuid) to authenticated;

-- A player's own reports (Profile, Your reports).
create function public.my_reports()
returns table (id uuid, kind text, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, label text)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at,
         case r.target_kind
           when 'payment' then (select '₹' || to_char(p.amount_paise / 100.0, 'FM999,99,99,990.00') || ', ' || t.name
                                from public.payments p join public.teams t on t.id = p.team_id where p.id = r.payment_id)
           when 'match' then (select t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
                              from public.matches m join public.teams t on t.id = m.team_id where m.id = r.match_id)
           else (select full_name from public.profiles where id = r.player_id) end
  from public.reports r
  where r.reporter_id = public.me() and r.status <> 'withdrawn'
  order by r.created_at desc
  limit 50
$$;
revoke execute on function public.my_reports() from public, anon;
grant execute on function public.my_reports() to authenticated;

-- The team's disputes, for its captain and treasurer (who raised it, about what, the outcome).
create function public.team_disputes(p_team uuid)
returns table (id uuid, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, reporter_name text, label text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    select r.id, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at, x.full_name,
           case r.target_kind
             when 'payment' then (select '₹' || to_char(p.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
                                    || to_char(p.paid_at at time zone 'Asia/Kolkata', 'DD Mon')
                                  from public.payments p where p.id = r.payment_id)
             else (select 'vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
                   from public.matches m where m.id = r.match_id) end
    from public.reports r join public.profiles x on x.id = r.reporter_id
    where r.team_id = p_team and r.kind = 'dispute' and r.status <> 'withdrawn'
      and (r.status in ('open', 'looking') or r.closed_at > now() - interval '90 days')
    order by (r.status in ('open', 'looking')) desc, r.created_at desc;
end;
$$;
revoke execute on function public.team_disputes(uuid) from public, anon;
grant execute on function public.team_disputes(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Admin, Reports.
-- -----------------------------------------------------------------------------
create function public.admin_reports(p_filter text default 'open')
returns table (id uuid, kind text, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, team_id uuid, team_name text, match_id uuid,
               reporter_id uuid, reporter_name text, about_id uuid, about_name text, label text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select r.id, r.kind, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at,
           r.team_id, t.name, coalesce(r.match_id, null), r.reporter_id, rp.full_name,
           coalesce(r.player_id, pay.player_id), ab.full_name,
           case r.target_kind
             when 'payment' then '₹' || to_char(pay.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
                                 || to_char(pay.paid_at at time zone 'Asia/Kolkata', 'DD Mon')
                                 || case when pay.utr is not null then ', UTR ••••' || right(pay.utr, 4) else '' end
             when 'match' then 'vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
             else ab.full_name end
    from public.reports r
    join public.teams t on t.id = r.team_id
    join public.profiles rp on rp.id = r.reporter_id
    left join public.payments pay on pay.id = r.payment_id
    left join public.matches m on m.id = r.match_id
    left join public.profiles ab on ab.id = coalesce(r.player_id, pay.player_id)
    where case p_filter when 'open' then r.status in ('open', 'looking')
                        when 'closed' then r.status in ('resolved', 'dismissed')
                        else r.status <> 'withdrawn' end
    order by (r.status in ('open', 'looking')) desc, r.created_at desc
    limit 200;
end;
$$;

-- Looking into it, Resolved (note) or Dismissed (note). The person who raised it hears when it's closed.
create function public.admin_set_report(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reports; v_note text := public.clean_free_text(p_note, 200);
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into r from public.reports where id = p_id for update;
  if not found then raise exception 'Report not found'; end if;
  if r.status not in ('open', 'looking') then raise exception 'This report is already closed'; end if;
  if p_status = 'looking' then
    update public.reports set status = 'looking' where id = p_id;
  elsif p_status in ('resolved', 'dismissed') then
    if v_note is null or length(v_note) < 5 then raise exception 'Add a short note (at least 5 characters); the player sees it'; end if;
    update public.reports set status = p_status, resolution = v_note, closed_by = public.me(), closed_at = now() where id = p_id;
    perform public.notify(r.reporter_id, 'report_closed',
      case when r.kind = 'dispute' then 'Your dispute was ' else 'Your report was ' end
        || case p_status when 'resolved' then 'resolved' else 'closed' end,
      v_note, '/profile/reports', r.team_id);
  else
    raise exception 'Pick looking, resolved or dismissed';
  end if;
  perform public.admin_log(r.team_id, 'admin_report_' || p_status, 'reports', p_id, jsonb_build_object('note', v_note));
end;
$$;
revoke execute on function public.admin_reports(text), public.admin_set_report(uuid, text, text) from public, anon;
grant execute on function public.admin_reports(text), public.admin_set_report(uuid, text, text) to authenticated;

-- Closed reports go after 12 months (the daily run).
create function public.cron_forget_reports(p_key text) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  delete from public.reports where status not in ('open', 'looking') and coalesce(closed_at, created_at) < now() - interval '12 months';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cron_forget_reports(text) from public;
grant execute on function public.cron_forget_reports(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Flags: reports about a player that the admin upheld (90 days). Nothing happens by itself.
-- -----------------------------------------------------------------------------
create or replace function public.standing_flags(p_player uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when public.adding_paused_until(p.id) > now() then 'Adding players paused' end,
    case when (select count(*) from public.profiles x
               where x.created_by = p.id and x.whatsapp_unreachable_at > now() - interval '7 days') >= 3
         then 'Added 3+ numbers not on WhatsApp (7 days)' end,
    case when p.phone is not null and (select count(*) from public.code_sends c
               where c.phone_hash = encode(extensions.digest('cricsplit-code:' || p.phone, 'sha256'), 'hex')) >= 10
         then 'Asked for 10+ login codes today' end,
    (select 'Reports about him upheld (90 days): ' || count(*) from public.reports r
      where r.player_id = p.id and r.status = 'resolved' and r.closed_at > now() - interval '90 days'
      having count(*) >= 1)
  ], null)
  from public.profiles p where p.id = p_player
$$;

-- Admin, Needs attention: open reports and disputes.
create or replace function public.admin_attention()
returns table (kind text, title text, detail text, team_id uuid, ref_id uuid, since timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select 'review'::text, 'Payment In Review for over 3 days', t.name || ': ' || p.full_name || ', ₹' || (pm.amount_paise / 100)::text,
           pm.team_id, pm.id, pm.created_at
    from public.payments pm join public.teams t on t.id = pm.team_id join public.profiles p on p.id = pm.player_id
    where pm.status = 'claimed' and pm.created_at < now() - interval '3 days'
    union all
    select 'captain', 'Captain can''t log in', t.name || ': ' || c.full_name || case when c.deleted_at is not null then ' (deleted)' else ' (not registered)' end,
           t.id, t.id, t.created_at
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and (c.auth_user_id is null or c.deleted_at is not null)
    union all
    select 'captain', 'Team needs a captain',
           t.name || ': ' || c.full_name || case when c.banned_at is not null then ' is banned' else ' is on hold' end,
           t.id, t.id, coalesce(c.banned_at, c.suspended_until - interval '14 days')
    from public.teams t join public.profiles c on c.id = t.captain_id
    where t.closed_at is null and c.deleted_at is null and (c.banned_at is not null or c.suspended_until > now())
    union all
    select 'report', case r.kind when 'dispute' then 'Money dispute to look at' else 'Report to look at' end,
           t.name || ': from ' || rp.full_name, r.team_id, r.id, r.created_at
    from public.reports r join public.teams t on t.id = r.team_id join public.profiles rp on rp.id = r.reporter_id
    where r.status in ('open', 'looking')
    union all
    select 'draft', 'Draft match not finalized for over 7 days', t.name || ' vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon'),
           m.team_id, m.id, m.created_at
    from public.matches m join public.teams t on t.id = m.team_id
    where m.status = 'draft' and m.created_at < now() - interval '7 days'
    union all
    select 'deletion', 'Waiting to be deleted (still owes)', p.full_name, null::uuid, p.id, p.deletion_requested_at
    from public.profiles p
    where p.deletion_requested_at is not null and p.deleted_at is null
    union all
    select 'question', 'Extra cost questioned, still open', t.name || ': ' || a.reason || ', ₹' || (a.amount_paise / 100)::text,
           a.team_id, a.match_id, a.created_at
    from public.match_adjustments a join public.teams t on t.id = a.team_id
    where a.status = 'questioned' and a.counts_from <= now()
    order by 6;
end;
$$;

-- Payment reference (owner, 27 Nov 2026; idea from the upi-gateway repo).
-- Every payment a player makes to his team's collector gets a short reference such as
-- "CS-7K2Q9A". The Pay screen puts it in the UPI payment note, so the treasurer can spot
-- it in his bank or UPI app, and the payment row keeps it so the In Review card can say
-- what to look for. Later it can be used to match payments automatically.
--
-- The reference is worked out, not stored in advance: it depends on the team, the
-- player and how many payments he has submitted there. So it stays the same while he
-- pays (even if the Pay screen reloads after the UPI app) and changes once he submits.
-- It is a label, not a secret.

alter table public.payments add column if not exists pay_ref text;
alter table public.payments drop constraint if exists payments_pay_ref_format;
alter table public.payments add constraint payments_pay_ref_format
  check (pay_ref is null or pay_ref ~ '^CS-[0-9A-F]{6}$');
grant select (pay_ref) on public.payments to authenticated;

-- The reference for the next payment this player submits in this team.
create or replace function public.pay_ref_for(p_team uuid, p_player uuid)
returns text
language sql stable security definer set search_path = public as $$
  select 'CS-' || upper(substr(md5(
    p_team::text || ':' || p_player::text || ':' ||
    (select count(*) from public.payments p
      where p.team_id = p_team and p.player_id = p_player and p.claimed_by_player)::text
  ), 1, 6));
$$;
revoke execute on function public.pay_ref_for(uuid, uuid) from public, anon, authenticated;

-- For the Pay screen: my next reference in a team I'm in (null otherwise).
create or replace function public.my_pay_ref(p_team uuid)
returns text
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null or not public.is_member(p_team) then return null; end if;
  return public.pay_ref_for(p_team, v_me);
end;
$$;
revoke execute on function public.my_pay_ref(uuid) from public, anon;
grant execute on function public.my_pay_ref(uuid) to authenticated;

-- Same as before (20261127090000_account_standing.sql), plus the reference on the row.
-- Same arguments, so the app keeps working unchanged.
create or replace function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method payment_method, p_app text, p_utr text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is null or v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by, pay_ref)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$function$;

-- The UPI payment note (owner, 27 Nov 2026): "CS-DB559E Sky Hawks v Royal Strikers 4 Nov".
-- For the Pay screen: the matches I still owe for in a team, oldest first, with what's left
-- on each after everything I've paid or submitted (approved or In Review). Same oldest-first
-- rule as "Your payments" (my_payment_matches): other credits count first, then my payments.
-- The Pay screen walks this list with the amount being paid to name the match(es) it covers.
create or replace function public.my_open_matches(p_team uuid)
returns table (opponent text, match_date date, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  return query
  with dues as (
    select m.id as mid, m.opponent, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
      from public.matches m
      join public.expenses e on e.match_id = m.id
      join public.expense_shares s on s.expense_id = e.id and s.player_id = v_me
     where m.team_id = p_team and m.status = 'finalized'
     group by m.id
    having sum(s.amount_paise) > 0
  ),
  slots as (
    select d.opponent, d.match_date, d.created_at, d.mid,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
      from dues d
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
      from public.balances_for(p_team, v_me) b
  ),
  mine as (
    select p.amount_paise, p.status
      from public.payments p
     where p.team_id = p_team and p.player_id = v_me and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
  ),
  done as (
    select greatest(0, coalesce((select total from covered), 0)
                       - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0))
           + coalesce((select sum(amount_paise) from mine), 0) as upto
  )
  select slots.opponent::text, slots.match_date, (slots.hi - greatest(slots.lo, done.upto))::bigint
    from slots cross join done
   where slots.hi > done.upto
   order by slots.match_date, slots.created_at, slots.mid;
end;
$$;
revoke execute on function public.my_open_matches(uuid) from public, anon;
grant execute on function public.my_open_matches(uuid) to authenticated;

-- Paying by QR (owner, 28 Nov 2026).
-- On the first real match every UPI app refused CricSplit's "Make Payment" links to a personal
-- UPI ID ("You've exceeded the bank limit"): UPI apps no longer let another app start a payment
-- to a person. A QR code the player scans himself works (tested with ₹1 on PhonePe, Google Pay
-- and CRED). So:
--   1. The UTR is optional when a player says he paid by UPI (it is still checked when given).
--   2. When a match is finalized, each player who owes gets a WhatsApp message with his own QR
--      code (template cricsplit_match_due): data from match_due_message_data, logged as 'match_due'.

-- 1. Same as 20261127170000_payment_reference.sql, except the UTR may be left out.
create or replace function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method payment_method, p_app text, p_utr text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is not null and v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if v_utr is not null and exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by, pay_ref)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$function$;

-- 2. The new WhatsApp message in the log.
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due'));

-- Who gets the "match finalized, here's your QR" message, with what goes in it. For the captain
-- or treasurer who finalized (or the admin), right after finalize_match. Only players who have
-- logged in (and so accepted the Terms), who had a share in this match and still owe the team;
-- never the collector, and once per player and match. payee_upi is the collector's real UPI ID:
-- it goes only into the QR code, never on screen or in the message text.
create or replace function public.match_due_message_data(p_match uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, team_name text, opponent text,
               match_date date, share_paise bigint, owed_paise bigint, pay_ref text, payee_name text, payee_upi text)
language plpgsql stable security definer set search_path = public as $$
declare m public.matches; v_collector uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not (public.is_manager(m.team_id) or public.is_admin()) then perform public.deny('Not allowed'); end if;
  if m.status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = m.team_id;
  return query
  with shares as (
    select s.player_id as pid, sum(s.amount_paise)::bigint as amt
      from public.expenses e
      join public.expense_shares s on s.expense_id = e.id
     where e.match_id = p_match
     group by s.player_id
    having sum(s.amount_paise) > 0
  )
  select pr.id, m.team_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1), t.name, nullif(btrim(m.opponent), ''),
         m.match_date, sh.amt,
         greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(m.team_id, pr.id) b), 0))::bigint,
         public.pay_ref_for(m.team_id, pr.id),
         c.full_name, public.decrypt_upi(c.upi_enc)
    from shares sh
    join public.profiles pr on pr.id = sh.pid
    join public.teams t on t.id = m.team_id
    join public.profiles c on c.id = v_collector
   where pr.id <> v_collector
     and pr.phone is not null and pr.deleted_at is null
     and pr.auth_user_id is not null
     and c.upi_enc is not null
     and exists (select 1 from public.team_members tm where tm.team_id = m.team_id and tm.player_id = pr.id and tm.status = 'active')
     and greatest(0, coalesce((select b.balance_paise - b.pending_claims_paise from public.balances_for(m.team_id, pr.id) b), 0)) > 0
     and not exists (select 1 from public.message_log l
                      where l.template = 'match_due' and l.match_id = p_match and l.player_id = pr.id and l.status = 'sent');
end;
$$;
revoke execute on function public.match_due_message_data(uuid) from public, anon;
grant execute on function public.match_due_message_data(uuid) to authenticated;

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

-- Section Q (owner, 3 Dec 2026): "Last seen" and WhatsApp delivery ticks.
--
-- Last seen: profiles.last_seen_at, set at most once an hour per player (the website's middleware and,
-- after the app round, the app on open). Only the latest time is kept, no visit history. The admin sees it
-- on Admin → Players and Admin home. Captains and treasurers see it on their own squad's cards only while
-- the admin switch "last_seen_captains" is on (off by default); the database enforces the switch.
--
-- Delivery ticks: message_log.delivered_at / read_at, filled from Meta's webhook (delivered and read
-- statuses) with the server key. Account-change notices now save Meta's message id so they get ticks too.

-- -----------------------------------------------------------------------------
-- 1. Last seen
-- -----------------------------------------------------------------------------
alter table public.profiles add column last_seen_at timestamptz;
-- (Not readable from the table: profiles uses column grants, and this column gets none.)

-- The signed-in player was here. Cheap: writes at most once an hour.
create function public.touch_last_seen() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  update public.profiles set last_seen_at = now()
   where auth_user_id = auth.uid() and deleted_at is null
     and (last_seen_at is null or last_seen_at < now() - interval '1 hour');
end;
$$;
revoke execute on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;

-- The admin switch, off by default.
alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains'));
insert into public.app_settings (key, on_value) values ('last_seen_captains', false) on conflict (key) do nothing;

-- Is the switch on? (A missing row counts as off.) Anyone may ask: the Privacy page says so only while it's on.
create function public.last_seen_shared() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'last_seen_captains'), false)
$$;
revoke execute on function public.last_seen_shared() from public;
grant execute on function public.last_seen_shared() to anon, authenticated;

-- "Last seen" for one team's current players: for its captain and treasurer (and the admin), only while
-- the switch is on. Otherwise nothing. Before a player has a last-seen time, his last login.
create function public.team_last_seen(p_team uuid)
returns table (player_id uuid, last_seen timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.last_seen_shared() then return; end if;
  if not (public.is_manager(p_team) or public.is_admin()) then return; end if;
  return query
    select p.id, coalesce(p.last_seen_at, u.last_sign_in_at)
    from public.team_members tm
    join public.profiles p on p.id = tm.player_id and p.deleted_at is null
    left join auth.users u on u.id = p.auth_user_id
    where tm.team_id = p_team and tm.status = 'active' and p.auth_user_id is not null;
end;
$$;
revoke execute on function public.team_last_seen(uuid) from public, anon;
grant execute on function public.team_last_seen(uuid) to authenticated;

-- Admin home: "Active this week" now counts verified players seen in the last 7 days.
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select jsonb_build_object(
    'players_registered', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null),
    'players_not_registered', (select count(*) from public.profiles where auth_user_id is null and deleted_at is null),
    'players_deleted', (select count(*) from public.profiles where deleted_at is not null),
    'new_players_7d', (select count(*) from public.profiles where auth_user_id is not null and deleted_at is null and created_at > now() - interval '7 days'),
    'active_players_7d', (select count(*) from public.profiles p left join auth.users u on u.id = p.auth_user_id
                            where p.auth_user_id is not null and p.deleted_at is null
                              and coalesce(p.last_seen_at, u.last_sign_in_at) > now() - interval '7 days'),
    'teams_active', (select count(*) from public.teams where closed_at is null),
    'teams_closed', (select count(*) from public.teams where closed_at is not null),
    'matches_draft', (select count(*) from public.matches where status = 'draft'),
    'matches_finalized', (select count(*) from public.matches where status = 'finalized'),
    'matches_7d', (select count(*) from public.matches where created_at > now() - interval '7 days'),
    'costs_paise', (select coalesce(sum(e.amount_paise), 0) from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'),
    'collected_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'confirmed' and direction = 'in' and method <> 'write_off'),
    'outstanding_paise', (select coalesce(sum(greatest(b.net_paise, 0)), 0) from public.teams t
                            cross join lateral public.balances_for(t.id, null) b
                            where b.player_id <> coalesce(t.treasurer_id, t.captain_id)),
    'in_review', (select count(*) from public.payments where status = 'claimed'),
    'in_review_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'claimed'),
    'deletion_pending', (select count(*) from public.profiles where deletion_requested_at is not null and deleted_at is null)
  ) into v;
  return v;
end;
$$;

-- Admin → Players: "last_active" is now Last seen (or the last login before that), and the list can be
-- sorted: 'recent' (newest first, the default), 'away' (longest away first), 'name'.
drop function public.admin_players(text, text, text, int, int);
create function public.admin_players(
  p_query text default null, p_filter text default 'all', p_grade text default null,
  p_limit int default 30, p_offset int default 0, p_sort text default 'recent'
)
returns table (
  player_id uuid, full_name text, avatar_url text, status text,
  phone text, phone_verified boolean, email text, email_verified boolean,
  teams text, team_count int, pay_grade text, dues_count int, owes_paise bigint,
  joined_at timestamptz, last_active timestamptz, total bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
  with base as (
    select p.*, u.phone as u_phone, u.phone_confirmed_at, u.email as u_email, u.email_confirmed_at,
           coalesce(p.last_seen_at, u.last_sign_in_at) as seen,
           case when p.deleted_at is not null then 'deleted'
                when p.deletion_requested_at is not null then 'deletion_pending'
                when p.auth_user_id is not null then 'registered'
                else 'not_registered' end as st
    from public.profiles p
    left join auth.users u on u.id = p.auth_user_id
  ),
  filtered as (
    select * from base b
    where (p_filter is null or p_filter = 'all' and b.st <> 'deleted' or b.st = p_filter)
      and (p_grade is null or (p_grade = 'unrated' and b.pay_grade is null) or b.pay_grade = p_grade)
      and (v_q is null or b.full_name ilike '%' || v_q || '%'
           or (length(v_digits) >= 4 and coalesce(b.phone, b.u_phone, '') like '%' || v_digits || '%')
           or b.id::text = v_q)
  )
  select f.id, f.full_name, f.avatar_url, f.st,
         public.mask_phone(coalesce(nullif(f.u_phone, ''), f.phone)),
         f.phone_confirmed_at is not null and coalesce(f.u_phone, '') <> '',
         public.mask_email(f.u_email),
         f.email_confirmed_at is not null and f.u_email is not null,
         (select string_agg(t.name || case when tm.status = 'removed' then ' (left)' else '' end, ', ' order by t.name)
            from public.team_members tm join public.teams t on t.id = tm.team_id where tm.player_id = f.id),
         (select count(*)::int from public.team_members tm where tm.player_id = f.id and tm.status = 'active'),
         f.pay_grade, f.dues_count,
         coalesce((select sum(greatest(b.balance_paise, 0))::bigint from public.balances_for(null, f.id) b), 0),
         f.created_at, f.seen,
         count(*) over ()
  from filtered f
  order by case when p_sort = 'name' then lower(f.full_name) end,
           case when p_sort = 'away' then f.seen end asc nulls first,
           case when p_sort not in ('away', 'name') or p_sort is null then f.seen end desc nulls last,
           f.full_name
  limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_players(text, text, text, int, int, text) from public, anon;
grant execute on function public.admin_players(text, text, text, int, int, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. WhatsApp delivery ticks
-- -----------------------------------------------------------------------------
alter table public.message_log add column delivered_at timestamptz, add column read_at timestamptz;

-- Meta's webhook says a message was delivered or read (with the server key). Read means delivered too.
-- A failed message stays failed; times only ever fill in once.
create function public.whatsapp_status(p_key text, p_meta_id text, p_status text, p_at timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := least(coalesce(p_at, now()), now());
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if p_meta_id is null or p_status not in ('delivered', 'read') then return; end if;
  update public.message_log
     set delivered_at = coalesce(delivered_at, v_at),
         read_at = case when p_status = 'read' then coalesce(read_at, v_at) else read_at end
   where meta_id = p_meta_id and status = 'sent';
end;
$$;
revoke execute on function public.whatsapp_status(text, text, text, timestamptz) from public;
grant execute on function public.whatsapp_status(text, text, text, timestamptz) to anon, authenticated;

-- Fix: account-change notices didn't save Meta's message id (0 of 6 on Live, 3 Dec), so they couldn't get ticks.
drop function public.log_account_notice(bigint, text, text, text, text);
create function public.log_account_notice(
  p_notice bigint, p_channel text, p_status text, p_detail text default null, p_key text default null,
  p_meta_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid;
begin
  select player_id into v_player from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or v_player = public.me()) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values ('account_changed', p_channel, v_player, p_status, left(p_detail, 300),
          case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;
revoke execute on function public.log_account_notice(bigint, text, text, text, text, text) from public;
grant execute on function public.log_account_notice(bigint, text, text, text, text, text) to anon, authenticated;

-- Admin → Messages: each message's delivered and read times.
drop function public.admin_messages(int, int);
create function public.admin_messages(p_limit int default 50, p_offset int default 0)
returns table (id bigint, created_at timestamptz, template text, player_name text, team_name text, stage int,
               amount_paise bigint, status text, detail text, delivered_at timestamptz, read_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select l.id, l.created_at, l.template || case when l.channel = 'email' then '_email' else '' end,
           coalesce(p.full_name, 'Former player'), t.name, l.stage, l.amount_paise,
           l.status, l.detail, l.delivered_at, l.read_at, count(*) over ()
    from public.message_log l
    left join public.profiles p on p.id = l.player_id
    left join public.teams t on t.id = l.team_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_messages(int, int) from public, anon;
grant execute on function public.admin_messages(int, int) to authenticated;

-- Admin → Messages top line: WhatsApp messages in the last N days (sent includes delivered and read).
create function public.admin_message_totals(p_days int default 30)
returns table (sent bigint, delivered bigint, read bigint, failed bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select count(*) filter (where l.status = 'sent'),
           count(*) filter (where l.status = 'sent' and l.delivered_at is not null),
           count(*) filter (where l.status = 'sent' and l.read_at is not null),
           count(*) filter (where l.status = 'failed')
    from public.message_log l
    where l.channel = 'whatsapp' and l.created_at > now() - make_interval(days => greatest(1, least(p_days, 365)));
end;
$$;
revoke execute on function public.admin_message_totals(int) from public, anon;
grant execute on function public.admin_message_totals(int) to authenticated;

-- A treasurer needs a UPI ID (owner, 4 Dec 2026).
--
-- 1. A captain can make someone treasurer only if that player has saved a UPI ID (so only verified players:
--    a UPI ID is added by the player himself after logging in). Otherwise nothing changes and the captain is
--    told to ask him to add one first. Removing the treasurer (back to the captain) is always allowed.
-- 2. While someone is treasurer of an open team he can change his UPI ID but not remove it.
-- (The captain's own "Add your UPI ID" reminder on the team page needs no SQL.)
-- Existing treasurers are left as they are (Live had none on 4 Dec).

create or replace function public.set_treasurer(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can appoint the treasurer'); end if;
  if p_player is not null and not exists (
    select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active'
  ) then
    raise exception 'The treasurer must be an active member of the team';
  end if;
  if p_player is not null then
    select split_part(full_name, ' ', 1) into v_name from public.profiles where id = p_player and upi_enc is null;
    if found then
      raise exception '% hasn''t added a UPI ID yet. He needs one to collect money. Ask him to add it in Profile, then make him treasurer', v_name
        using errcode = 'P0001';
    end if;
  end if;
  update public.teams set treasurer_id = p_player where id = p_team;
end;
$$;

-- Saving your details: as before (20261123120000_upi_change_guard.sql), plus the treasurer check.
create or replace function public.update_my_profile(
  p_full_name text, p_upi_id text, p_player_types text[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_upi text := nullif(btrim(coalesce(p_upi_id, '')), '');
  v_old text;
  v_changed_before timestamptz;
  v_kind text;
  v_teams text;
begin
  if v_upi is not null and v_upi !~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$' then
    raise exception 'That UPI ID doesn''t look right. It should look like name@okaxis';
  end if;
  select public.decrypt_upi(upi_enc), upi_changed_at into v_old, v_changed_before
    from public.profiles where id = v_me for update;

  -- Upper/lower case doesn't make a different UPI ID.
  v_kind := case
    when v_old is not null and v_upi is null then 'upi_removed'
    when v_old is not null and lower(v_old) <> lower(v_upi) then 'upi_changed'
    when v_old is null and v_upi is not null and v_changed_before is not null then 'upi_changed'
    when v_old is null and v_upi is not null then 'upi_added'
  end;

  -- Players pay the treasurer by his UPI ID: he can change it, not remove it.
  if v_kind = 'upi_removed' then
    select string_agg(name, ' and ' order by name) into v_teams
      from public.teams where treasurer_id = v_me and closed_at is null;
    if v_teams is not null then
      raise exception 'You''re the treasurer of %. Players pay you by this UPI ID, so you can change it but not remove it. Ask the captain to pick another treasurer first', v_teams;
    end if;
  end if;

  if v_kind in ('upi_changed', 'upi_removed') and not public.recently_signed_in() then
    raise exception 'Confirm it''s you first: enter the code we send on WhatsApp to change your UPI ID';
  end if;

  update public.profiles
     set full_name = btrim(p_full_name),
         upi_id = case when v_kind is null then upi_id else public.mask_upi(v_upi) end,
         upi_enc = case when v_kind is null then upi_enc
                        when v_upi is null then null
                        else extensions.pgp_sym_encrypt(v_upi, public.upi_key()) end,
         upi_changed_at = case when v_kind in ('upi_changed', 'upi_removed') then now() else upi_changed_at end,
         player_types = case
           when p_player_types is null then player_types
           else (select coalesce(array_agg(distinct t order by t), '{}') from unnest(p_player_types) t)
         end
   where id = v_me;

  if v_kind is not null then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (null, v_me, v_kind, 'profiles', v_me, null);
  end if;
  if v_kind in ('upi_changed', 'upi_removed') then
    insert into public.account_notices (player_id, kind) values (v_me, v_kind);
  end if;
end;
$$;

-- =============================================================================
-- Section T: payment screenshot on the Pay page (owner, 4 Dec 2026; docs/NEXT-BUILDS.md T).
--
--  1. A UPI payment needs a screenshot or a UTR (or both). Cash: no screenshot.
--  2. Screenshots go through CricSplit's server (PNG/JPG checked, re-drawn as a clean JPG
--     without hidden data or location), into the private bucket payment-proofs. Players
--     can't write to storage themselves: the server first asks start_payment_proof (with
--     the server key, CRON_SECRET, and the player's login) for a one-off file name; only
--     that name, for 2 minutes, can be uploaded.
--  3. Seen only by the player and his team's captain/treasurer (5-minute signed links),
--     and by the admin only in a dispute where the player or captain ticked "Let the
--     CricSplit admin see the payment screenshot" (each view logged, both told).
--  4. Changed up to 3 times while In Review (old file deleted); never after.
--  5. Deleted 30 days after the payment is approved or marked Not received (never while a
--     dispute about it is open), unattached uploads after a day, a deleted player's files.
--     The nightly run marks the files, deletes them through the Storage API, then records it.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Where screenshots live
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.payments
  add column proof_path text,
  add column proof_hash text check (proof_hash is null or proof_hash ~ '^[0-9a-f]{64}$'),
  add column proof_added_at timestamptz,
  add column proof_changes int not null default 0 check (proof_changes between 0 and 3),
  add column proof_changed_at timestamptz,
  add column proof_deleted_at timestamptz;
create unique index payments_proof_path on public.payments (proof_path) where proof_path is not null;
create index payments_proof_hash on public.payments (proof_hash) where proof_hash is not null;
-- Whether there is (or was) a screenshot; the file name itself stays server-side.
grant select (proof_added_at, proof_changes, proof_changed_at, proof_deleted_at) on public.payments to authenticated;

-- Every uploaded file, attached to a payment or not yet. Only the functions below touch it.
create table public.payment_proof_files (
  path text primary key,
  player_id uuid references public.profiles (id) on delete set null,
  team_id uuid references public.teams (id) on delete set null,
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  payment_id uuid references public.payments (id) on delete set null,
  -- Set just before the file is deleted (replaced, removed, or due); the Storage API may then delete it.
  delete_marked_at timestamptz
);
create index payment_proof_files_payment on public.payment_proof_files (payment_id);
alter table public.payment_proof_files enable row level security;
revoke all on public.payment_proof_files from anon, authenticated;

-- Each time the admin opened a screenshot in a dispute.
create table public.payment_proof_views (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.reports (id) on delete cascade,
  payment_id uuid not null references public.payments (id) on delete cascade,
  path text not null,
  viewer_id uuid references public.profiles (id) on delete set null,
  viewed_at timestamptz not null default now()
);
create index payment_proof_views_path on public.payment_proof_views (path, viewed_at desc);
alter table public.payment_proof_views enable row level security;
revoke all on public.payment_proof_views from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values ('payment_proof', 10, interval '1 hour')
on conflict (action) do nothing;

alter table public.reports add column share_proof boolean not null default false;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed'));

-- -----------------------------------------------------------------------------
-- 2. Who may upload, see and delete a file (storage policies)
-- -----------------------------------------------------------------------------
-- The one-off name the server was just given for this player.
create function public.can_upload_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.player_id = public.me() and f.payment_id is null
                    and f.delete_marked_at is null and f.created_at > now() - interval '2 minutes')
$$;

-- The player himself and his team's captain/treasurer while it's kept; his own fresh upload;
-- the admin for 5 minutes after a logged view in a dispute.
create function public.can_see_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payments p
                  where p.proof_path = p_name and p.proof_deleted_at is null
                    and (p.player_id = public.me() or public.is_manager(p.team_id)))
      or exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.payment_id is null and f.delete_marked_at is null and f.player_id = public.me())
      or (public.is_admin() and exists (select 1 from public.payment_proof_views v
                                          where v.path = p_name and v.viewer_id = public.me()
                                            and v.viewed_at > now() - interval '5 minutes'))
$$;

-- Marked for deletion in the last 2 minutes: anyone may then delete it (nothing else is allowed
-- on it), so the nightly run can, without a key that bypasses the rules.
create function public.proof_marked_for_delete(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.delete_marked_at > now() - interval '2 minutes')
$$;
revoke execute on function public.can_upload_payment_proof(text), public.can_see_payment_proof(text),
  public.proof_marked_for_delete(text) from public;
grant execute on function public.can_upload_payment_proof(text), public.can_see_payment_proof(text) to authenticated;
grant execute on function public.proof_marked_for_delete(text) to anon, authenticated;

create policy "payment proofs: one-off upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-proofs' and public.can_upload_payment_proof(name));
create policy "payment proofs: who may see" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs' and (public.can_see_payment_proof(name) or public.proof_marked_for_delete(name)));
create policy "payment proofs: being deleted" on storage.objects
  for select to anon
  using (bucket_id = 'payment-proofs' and public.proof_marked_for_delete(name));
create policy "payment proofs: delete marked" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'payment-proofs' and public.proof_marked_for_delete(name));

-- -----------------------------------------------------------------------------
-- 3. Uploading, attaching, changing, removing
-- -----------------------------------------------------------------------------
-- Server only (the key) for the logged-in player: checks, the limit, and the file name to use.
create function public.start_payment_proof(p_key text, p_team uuid, p_hash text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid; v_path text;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  v_me := public.require_me_to_pay();
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Pick a PNG or JPG screenshot'; end if;
  if exists (select 1 from public.payments where proof_hash = p_hash and status <> 'rejected') then
    raise exception 'This screenshot was already used for another payment';
  end if;
  perform public.rate_limit('payment_proof');
  v_path := p_team || '/' || v_me || '/' || encode(extensions.gen_random_bytes(16), 'hex') || '.jpg';
  insert into public.payment_proof_files (path, player_id, team_id, hash) values (v_path, v_me, p_team, p_hash);
  return v_path;
end;
$$;
revoke execute on function public.start_payment_proof(text, uuid, text) from public, anon;
grant execute on function public.start_payment_proof(text, uuid, text) to authenticated;

-- A just-uploaded file of mine, ready to attach to a payment (not counting p_payment itself). Its hash.
create function public.take_payment_proof(p_path text, p_team uuid, p_me uuid, p_payment uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare f public.payment_proof_files;
begin
  select * into f from public.payment_proof_files where path = p_path for update;
  if not found or f.player_id is distinct from p_me or f.team_id is distinct from p_team
     or f.payment_id is not null or f.delete_marked_at is not null then
    raise exception 'This screenshot can''t be used. Add it again' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'Your screenshot didn''t finish uploading. Add it again';
  end if;
  if exists (select 1 from public.payments where proof_hash = f.hash and status <> 'rejected'
              and id is distinct from p_payment) then
    raise exception 'This screenshot was already used for another payment';
  end if;
  return f.hash;
end;
$$;
revoke execute on function public.take_payment_proof(text, uuid, uuid, uuid) from public, anon, authenticated;

-- "I've paid": now with the screenshot. Old app builds (no p_proof) still work by name.
drop function public.claim_payment(uuid, bigint, public.payment_method, text, text);
create function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text,
                                     p_utr text, p_proof text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is not null and v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if v_proof is null and v_utr is null then
      raise exception 'Add your payment screenshot, or the UTR if you can''t';
    end if;
    if v_utr is not null and exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
    if v_proof is not null then v_hash := public.take_payment_proof(v_proof, p_team, v_me); end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
    v_proof := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by,
     pay_ref, proof_path, proof_hash, proof_added_at)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end,
          v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;
revoke execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text, text) from public, anon;
grant execute on function public.claim_payment(uuid, bigint, public.payment_method, text, text, text) to authenticated;

-- Change (or add) the screenshot of my own UPI payment while it's In Review. The payment keeps its
-- time; at most 3 changes. Returns the old file's name (now marked, for the server to delete).
create function public.replace_payment_proof(p_payment uuid, p_proof text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); p public.payments; v_hash text; v_new text := nullif(btrim(coalesce(p_proof, '')), '');
begin
  select * into p from public.payments where id = p_payment for update;
  if not found or p.player_id is distinct from v_me or not p.claimed_by_player then
    perform public.deny('You can only change your own payment');
  end if;
  if p.status <> 'claimed' then raise exception 'The screenshot can only be changed while the payment is In Review'; end if;
  if p.method <> 'upi' then raise exception 'Only UPI payments have a screenshot'; end if;
  if v_new is null then raise exception 'Add your payment screenshot'; end if;
  if p.proof_path is not null and p.proof_changes >= 3 then
    raise exception 'You''ve changed this screenshot 3 times already. Ask your captain if something''s wrong';
  end if;
  v_hash := public.take_payment_proof(v_new, p.team_id, v_me, p_payment);
  update public.payments
     set proof_path = v_new, proof_hash = v_hash, proof_added_at = coalesce(proof_added_at, now()),
         proof_changes = proof_changes + case when p.proof_path is null then 0 else 1 end,
         proof_changed_at = case when p.proof_path is null then proof_changed_at else now() end
   where id = p_payment;
  update public.payment_proof_files set payment_id = p_payment where path = v_new;
  update public.payment_proof_files set payment_id = null, delete_marked_at = now() where path = p.proof_path;
  return p.proof_path;
end;
$$;
revoke execute on function public.replace_payment_proof(uuid, text) from public, anon;
grant execute on function public.replace_payment_proof(uuid, text) to authenticated;

-- "Remove" on the Pay page, before submitting: my own unattached upload is marked for deletion.
create function public.discard_payment_proof(p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.payment_proof_files set delete_marked_at = now()
   where path = p_path and player_id = public.me() and payment_id is null;
end;
$$;
revoke execute on function public.discard_payment_proof(text) from public, anon;
grant execute on function public.discard_payment_proof(text) to authenticated;

-- The file names behind payments I may see (to make short signed links on the server).
create function public.payment_proof_paths(p_payments uuid[])
returns table (payment_id uuid, path text)
language sql stable security definer set search_path = public as $$
  select p.id, p.proof_path from public.payments p
   where p.id = any(p_payments) and p.proof_path is not null and p.proof_deleted_at is null
     and (p.player_id = public.me() or public.is_manager(p.team_id))
$$;
revoke execute on function public.payment_proof_paths(uuid[]) from public, anon;
grant execute on function public.payment_proof_paths(uuid[]) to authenticated;

-- The collector's bell says when there's a screenshot.
create or replace function public.notify_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_team text := (select name from public.teams where id = new.team_id);
  v_amt text := public.notif_rupees(new.amount_paise);
  v_reason text := public.notif_text(new.rejected_reason);
  v_pay text := '/teams/' || new.team_id || '/pay';
  v_collector uuid;
begin
  if tg_op = 'INSERT' then
    if new.method = 'write_off' then
      perform public.notify(new.player_id, 'write_off',
        case when new.write_off_kind = 'forgive' then 'Dues forgiven' else 'Dues written off' end,
        case when new.write_off_kind = 'forgive'
             then v_team || ' let you off ' || v_amt || '. It doesn''t count against your Form.'
             else v_team || ' wrote off ' || v_amt || ' as not paid. It counts against your Form until it''s settled.' end
          || coalesce(' Reason: ' || public.notif_text(new.note), ''),
        '/teams/' || new.team_id, new.team_id, null, new.id);
    elsif new.status = 'claimed' and new.direction = 'in' then
      perform public.notify(new.player_id, 'payment_in_review', 'Your payment is In Review',
        v_amt || ' to ' || v_team || ' is waiting for approval.', v_pay, new.team_id, null, new.id);
      select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = new.team_id;
      if v_collector is distinct from new.player_id then
        perform public.notify(v_collector, 'payment_to_approve', 'Payment to approve',
          public.notif_first_name(new.player_id) || ' paid ' || v_amt || ' to ' || v_team
            || case when new.proof_path is not null then ' (screenshot added)' else '' end || '. Check it arrived, then approve it.',
          '/teams/' || new.team_id || '/payments', new.team_id, null, new.id);
      end if;
    elsif new.status = 'confirmed' then
      perform public.notify(new.player_id, 'payment_recorded',
        case when new.direction = 'out' then 'Money paid back to you' else 'Payment recorded' end,
        case when new.direction = 'out'
             then v_team || ' paid you back ' || v_amt || ' (' || case when new.method = 'cash' then 'cash' else 'UPI' end || ').'
             else 'Your ' || case when new.method = 'cash' then 'cash ' else 'UPI ' end || 'payment of ' || v_amt
                  || ' to ' || v_team || ' was recorded.' end,
        '/payments', new.team_id, null, new.id);
    end if;
    return null;
  end if;

  -- Status changes. Write-offs that are settled or reversed are told elsewhere.
  if new.status is not distinct from old.status or new.method = 'write_off' then return null; end if;
  if old.status = 'claimed' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_approved', 'Payment approved',
      v_amt || ' to ' || v_team || ' was approved.', '/payments', new.team_id, null, new.id);
  elsif new.status = 'rejected' and (new.reject_kind in ('not_received', 'never_arrived')
                                     or (new.reject_kind is null and old.status = 'claimed')) then
    perform public.notify(new.player_id, 'payment_not_received', 'Payment not received',
      'Your payment of ' || v_amt || ' to ' || v_team || ' was marked as not received'
        || coalesce('. Reason: ' || v_reason, '') || '. This amount is still due.',
      v_pay, new.team_id, null, new.id);
  elsif new.status = 'rejected' then
    perform public.notify(new.player_id, 'payment_reversed', 'Payment reversed',
      v_amt || ' to ' || v_team || ' was taken off: it was recorded by mistake' || coalesce('. Reason: ' || v_reason, '') || '.',
      '/payments', new.team_id, null, new.id);
  elsif old.status = 'rejected' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_restored', 'Payment counts again',
      'The Not received on ' || v_amt || ' to ' || v_team || ' was undone. It counts as paid.',
      '/payments', new.team_id, null, new.id);
  end if;
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Disputes: "Let the CricSplit admin see the payment screenshot"
-- -----------------------------------------------------------------------------
drop function public.raise_report(text, uuid, text, text);
create function public.raise_report(p_target_kind text, p_target uuid, p_reason text, p_note text default null,
                                    p_share_proof boolean default false)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); t record; v_note text := public.clean_free_text(p_note, 200);
  v_kind text; v_id uuid;
begin
  select * into t from public.report_target(p_target_kind, p_target);
  if p_reason is null or p_reason = '' then raise exception 'Pick what the problem is'; end if;
  if p_reason = 'other' and v_note is null then raise exception 'Say what the problem is in the note'; end if;
  if exists (select 1 from public.reports r where r.reporter_id = v_me and r.status in ('open', 'looking')
             and r.target_kind = p_target_kind and coalesce(r.payment_id, r.match_id, r.player_id) = p_target) then
    raise exception 'You''ve already reported this. We''ll let you know when it''s looked at';
  end if;
  perform public.rate_limit('report');
  v_kind := public.report_kind(p_target_kind, p_reason);
  insert into public.reports (reporter_id, team_id, kind, target_kind, payment_id, match_id, player_id, reason, note, share_proof)
  values (v_me, t.team_id, v_kind, p_target_kind, t.payment_id, t.match_id, t.player_id, p_reason, v_note,
          coalesce(p_share_proof, false) and v_kind = 'dispute' and p_target_kind = 'payment'
            and exists (select 1 from public.payments p where p.id = t.payment_id and p.proof_path is not null and p.proof_deleted_at is null))
  returning id into v_id;
  -- The captain and treasurer see their team's disputes (they don't decide them).
  if v_kind = 'dispute' then
    perform public.notify(x.id, 'dispute_raised', 'A player disputed ' || case p_target_kind when 'payment' then 'a payment' else 'a match' end,
      t.label || '. CricSplit will look into it; you''ll see the outcome here.', '/teams/' || t.team_id || '/payments', t.team_id)
    from (select captain_id as id from public.teams where id = t.team_id
          union select treasurer_id from public.teams where id = t.team_id and treasurer_id is not null) x
    where x.id <> v_me;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.raise_report(text, uuid, text, text, boolean) from public, anon;
grant execute on function public.raise_report(text, uuid, text, text, boolean) to authenticated;

-- Whether the report form should offer the tick box (a payment of mine/my team with a screenshot).
create function public.payment_has_proof(p_payment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payments p
                  where p.id = p_payment and p.proof_path is not null and p.proof_deleted_at is null
                    and (p.player_id = public.me() or public.is_manager(p.team_id)))
$$;
revoke execute on function public.payment_has_proof(uuid) from public, anon;
grant execute on function public.payment_has_proof(uuid) to authenticated;

drop function public.admin_reports(text);
create function public.admin_reports(p_filter text default 'open')
returns table (id uuid, kind text, target_kind text, reason text, note text, status text, resolution text,
               created_at timestamptz, closed_at timestamptz, team_id uuid, team_name text, match_id uuid,
               reporter_id uuid, reporter_name text, about_id uuid, about_name text, label text,
               proof_shared boolean, proof_views int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select r.id, r.kind, r.target_kind, r.reason, r.note, r.status, r.resolution, r.created_at, r.closed_at,
           r.team_id, t.name, coalesce(r.match_id, null), r.reporter_id, rp.full_name,
           coalesce(r.player_id, pay.player_id), ab.full_name,
           case r.target_kind
             when 'payment' then '₹' || to_char(pay.amount_paise / 100.0, 'FM999,99,99,990.00') || ', '
                                 || to_char(pay.paid_at at time zone 'Asia/Kolkata', 'DD Mon')
                                 || case when pay.utr is not null then ', UTR ••••' || right(pay.utr, 4) else '' end
             when 'match' then 'vs ' || coalesce(m.opponent, 'TBD') || ', ' || to_char(m.match_date, 'DD Mon')
             else ab.full_name end,
           r.share_proof and pay.proof_path is not null and pay.proof_deleted_at is null,
           (select count(*)::int from public.payment_proof_views v where v.report_id = r.id)
    from public.reports r
    join public.teams t on t.id = r.team_id
    join public.profiles rp on rp.id = r.reporter_id
    left join public.payments pay on pay.id = r.payment_id
    left join public.matches m on m.id = r.match_id
    left join public.profiles ab on ab.id = coalesce(r.player_id, pay.player_id)
    where case p_filter when 'open' then r.status in ('open', 'looking')
                        when 'closed' then r.status in ('resolved', 'dismissed')
                        else r.status <> 'withdrawn' end
    order by (r.status in ('open', 'looking')) desc, r.created_at desc
    limit 200;
end;
$$;
revoke execute on function public.admin_reports(text) from public, anon;
grant execute on function public.admin_reports(text) to authenticated;

-- The admin opens the screenshot of an open dispute that allowed it: logged, the player and the
-- captain are told; returns the file name (signed for 5 minutes by the server).
create function public.admin_view_payment_proof(p_report uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.reports; p public.payments; v_label text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into r from public.reports where id = p_report;
  if not found or r.target_kind <> 'payment' or r.kind <> 'dispute' then raise exception 'Report not found'; end if;
  if r.status not in ('open', 'looking') then raise exception 'The dispute is closed, so the screenshot can''t be opened'; end if;
  if not r.share_proof then raise exception 'The screenshot wasn''t shared with CricSplit for this dispute'; end if;
  select * into p from public.payments where id = r.payment_id;
  if p.proof_path is null or p.proof_deleted_at is not null then raise exception 'There''s no screenshot for this payment'; end if;
  insert into public.payment_proof_views (report_id, payment_id, path, viewer_id) values (r.id, p.id, p.proof_path, public.me());
  perform public.admin_log(r.team_id, 'admin_view_proof', 'payments', p.id, jsonb_build_object('report', r.id));
  v_label := public.notif_rupees(p.amount_paise) || ', ' || to_char(p.paid_at at time zone 'Asia/Kolkata', 'DD Mon');
  perform public.notify(x.id, 'proof_viewed', 'Payment screenshot viewed',
    'The admin viewed the payment screenshot for your dispute (' || v_label || ').', '/profile/reports', r.team_id, null, p.id)
  from (select p.player_id as id union select captain_id from public.teams where id = r.team_id) x;
  return p.proof_path;
end;
$$;
revoke execute on function public.admin_view_payment_proof(uuid) from public, anon;
grant execute on function public.admin_view_payment_proof(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Clean-up (the nightly run, with the key)
-- -----------------------------------------------------------------------------
-- Marks the files due for deletion and returns their names; the run then deletes them through the
-- Storage API and calls cron_payment_proofs_deleted.
create function public.cron_payment_proofs_due(p_key text) returns setof text
language plpgsql security definer set search_path = public as $$
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  return query
  with due as (
    select f.path
      from public.payment_proof_files f
      left join public.payments p on p.id = f.payment_id
      left join public.profiles pr on pr.id = f.player_id
     where f.delete_marked_at is not null                                   -- changed, removed, or a run that failed
        or (f.payment_id is null and f.created_at < now() - interval '1 day') -- never attached
        or (not exists (select 1 from public.reports r where r.payment_id = f.payment_id and r.status in ('open', 'looking'))
            and (f.player_id is null or pr.deleted_at is not null             -- the player deleted his account
                 or (p.status = 'confirmed' and coalesce(p.confirmed_at, p.created_at) < now() - interval '30 days')
                 or (p.status = 'rejected' and coalesce(p.rejected_at, p.created_at) < now() - interval '30 days')))
     order by f.created_at
     limit 500
  )
  update public.payment_proof_files f set delete_marked_at = now() from due where f.path = due.path
  returning f.path;
end;
$$;

-- After the Storage API deleted them: forget the files that are really gone.
create function public.cron_payment_proofs_deleted(p_key text, p_paths text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  update public.payments p set proof_deleted_at = now()
   where p.proof_path = any(p_paths) and p.proof_deleted_at is null
     and not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p.proof_path);
  delete from public.payment_proof_files f
   where f.path = any(p_paths)
     and not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = f.path);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.cron_payment_proofs_due(text), public.cron_payment_proofs_deleted(text, text[]) from public;
grant execute on function public.cron_payment_proofs_due(text), public.cron_payment_proofs_deleted(text, text[]) to anon, authenticated;

-- =============================================================================
-- Screenshot when the captain/treasurer records a payment (owner, 5 Dec 2026; docs/NEXT-BUILDS.md T2).
--
--  1. Record a payment (money in) and Pay players back (money out), UPI only: an optional
--     screenshot, uploaded by the captain/treasurer for that player (WhatsApp screenshots from
--     lazy players). Same checks, storage, 30-day deletion and refusal of a reused screenshot.
--  2. Each file now knows who uploaded it (uploaded_by): only he may upload into, discard or
--     attach it; the player it belongs to (player_id) and his captain/treasurer see it.
--  3. match_proofs: the screenshots behind the approved payments that paid a match, for the
--     match screen (the player his own; captain/treasurer everyone's; never other players).
-- =============================================================================

alter table public.payment_proof_files add column uploaded_by uuid references public.profiles (id) on delete set null;
update public.payment_proof_files set uploaded_by = player_id where uploaded_by is null;

-- Upload: only the person the server gave the name to.
create or replace function public.can_upload_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.uploaded_by = public.me() and f.payment_id is null
                    and f.delete_marked_at is null and f.created_at > now() - interval '2 minutes')
$$;

-- See: unchanged for attached files; a fresh upload is seen by whoever uploaded it.
create or replace function public.can_see_payment_proof(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.payments p
                  where p.proof_path = p_name and p.proof_deleted_at is null
                    and (p.player_id = public.me() or public.is_manager(p.team_id)))
      or exists (select 1 from public.payment_proof_files f
                  where f.path = p_name and f.payment_id is null and f.delete_marked_at is null and f.uploaded_by = public.me())
      or (public.is_admin() and exists (select 1 from public.payment_proof_views v
                                          where v.path = p_name and v.viewer_id = public.me()
                                            and v.viewed_at > now() - interval '5 minutes'))
$$;

-- The server asks for a file name: for my own payment, or (captain/treasurer, or someone
-- holding team money paying a player back) for a player in the team.
drop function public.start_payment_proof(text, uuid, text);
create function public.start_payment_proof(p_key text, p_team uuid, p_hash text, p_player uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid; v_for uuid; v_path text;
begin
  if not public.cron_key_ok(p_key) then perform public.deny('Not allowed'); end if;
  if p_player is null or p_player = public.me() then
    v_me := public.require_me_to_pay();
    if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
    v_for := v_me;
  else
    v_me := public.require_me();
    if not (public.is_manager(p_team) or public.money_held(p_team, v_me) > 0) then
      perform public.deny('Only the captain or treasurer can add a screenshot for a player');
    end if;
    if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
      raise exception 'That player is not in this team';
    end if;
    v_for := p_player;
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Pick a PNG or JPG screenshot'; end if;
  if exists (select 1 from public.payments where proof_hash = p_hash and status <> 'rejected') then
    raise exception 'This screenshot was already used for another payment';
  end if;
  perform public.rate_limit('payment_proof');
  v_path := p_team || '/' || v_for || '/' || encode(extensions.gen_random_bytes(16), 'hex') || '.jpg';
  insert into public.payment_proof_files (path, player_id, team_id, hash, uploaded_by) values (v_path, v_for, p_team, p_hash, v_me);
  return v_path;
end;
$$;
revoke execute on function public.start_payment_proof(text, uuid, text, uuid) from public, anon;
grant execute on function public.start_payment_proof(text, uuid, text, uuid) to authenticated;

-- A just-uploaded file, uploaded by p_uploader for p_player in p_team, ready to attach. Its hash.
create function public.take_payment_proof_for(p_path text, p_team uuid, p_player uuid, p_uploader uuid, p_payment uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare f public.payment_proof_files;
begin
  select * into f from public.payment_proof_files where path = p_path for update;
  if not found or f.player_id is distinct from p_player or f.uploaded_by is distinct from p_uploader
     or f.team_id is distinct from p_team or f.payment_id is not null or f.delete_marked_at is not null then
    raise exception 'This screenshot can''t be used. Add it again' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'payment-proofs' and o.name = p_path) then
    raise exception 'The screenshot didn''t finish uploading. Add it again';
  end if;
  if exists (select 1 from public.payments where proof_hash = f.hash and status <> 'rejected'
              and id is distinct from p_payment) then
    raise exception 'This screenshot was already used for another payment';
  end if;
  return f.hash;
end;
$$;
revoke execute on function public.take_payment_proof_for(text, uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- The player's own (claim_payment, replace_payment_proof): he is both the player and the uploader.
create or replace function public.take_payment_proof(p_path text, p_team uuid, p_me uuid, p_payment uuid default null) returns text
language sql security definer set search_path = public as $$
  select public.take_payment_proof_for(p_path, p_team, p_me, p_me, p_payment)
$$;

create or replace function public.discard_payment_proof(p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.payment_proof_files set delete_marked_at = now()
   where path = p_path and uploaded_by = public.me() and payment_id is null;
end;
$$;

-- Record a payment / Pay players back: now with an optional screenshot (UPI only).
drop function public.record_payment(uuid, uuid, bigint, public.payment_direction, public.payment_method, timestamptz, text);
create function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null, p_proof text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  if p_method <> 'upi' then v_proof := null; end if;
  if v_proof is not null then v_hash := public.take_payment_proof_for(v_proof, p_team, p_player, v_me); end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by,
     proof_path, proof_hash, proof_added_at)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me,
     v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;
revoke execute on function public.record_payment(uuid, uuid, bigint, public.payment_direction, public.payment_method, timestamptz, text, text)
  from public, anon;
grant execute on function public.record_payment(uuid, uuid, bigint, public.payment_direction, public.payment_method, timestamptz, text, text)
  to authenticated;

-- One player's approved payments that went to one match (the same oldest-match-first rule as
-- match_payments_for), with their ids and whether a screenshot is kept.
create function public.match_payment_ids_for(p_team uuid, p_player uuid, p_match uuid)
returns table (payment_id uuid, has_proof boolean)
language sql stable security definer set search_path = public as $$
  with dues as (
    select m.id as mid, m.match_date, m.created_at, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3
    having sum(s.amount_paise) > 0
  ),
  this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from dues d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select p.id, p.amount_paise, p.proof_path is not null and p.proof_deleted_at is null as has_proof,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (
    select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as total
    from public.balances_for(p_team, p_player) b
  ),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select pays.id, pays.has_proof
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;
revoke execute on function public.match_payment_ids_for(uuid, uuid, uuid) from public, anon, authenticated;

-- The match screen: payments with a kept screenshot that paid this match. The player gets his
-- own; the captain/treasurer everyone's; nobody else anything.
create function public.match_proofs(p_match uuid)
returns table (player_id uuid, payment_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid; v_me uuid := public.me();
begin
  select m.team_id into v_team from public.matches m where m.id = p_match and m.status = 'finalized';
  if v_team is null or v_me is null then return; end if;
  return query
    select mp.player_id, f.payment_id
      from public.match_participants mp
      cross join lateral public.match_payment_ids_for(v_team, mp.player_id, p_match) f
     where mp.match_id = p_match and f.has_proof
       and (mp.player_id = v_me or public.is_manager(v_team));
end;
$$;
revoke execute on function public.match_proofs(uuid) from public, anon;
grant execute on function public.match_proofs(uuid) to authenticated;

-- =============================================================================
-- Record a payment: "For which match?" (owner, 5 Dec 2026; docs/NEXT-BUILDS.md T3, option A).
--
-- What each player still owes per finalized match (the same oldest-match-first allocation as
-- everywhere), for the captain/treasurer's Record a payment form: pick a match, see who owes
-- for it and how much, and see in "Check before you record" which match(es) the money will
-- clear. Money is still not tied to a match: it clears the oldest unpaid match first.
-- =============================================================================
create function public.team_open_dues(p_team uuid)
returns table (player_id uuid, match_id uuid, opponent text, match_date date, ord int,
               amt bigint, left_paise bigint, review_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_collector uuid;
begin
  if not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
    select a.player_id, m.id, m.opponent, m.match_date,
           (row_number() over (partition by a.player_id order by m.match_date, m.created_at, m.id))::int,
           a.amt, (a.amt - a.paid)::bigint, greatest(0, a.paid_review - a.paid)::bigint
      from public.match_allocation(p_team) a
      join public.matches m on m.id = a.match_id
     where a.paid < a.amt and a.player_id is distinct from v_collector
     order by m.match_date desc, m.created_at desc;
end;
$$;
revoke execute on function public.team_open_dues(uuid) from public, anon;
grant execute on function public.team_open_dues(uuid) to authenticated;

-- =============================================================================
-- Waiver reasons (owner, 6 Dec 2026; CricSplit-START-HERE "Agreed next" 1).
--
-- * Waive and Reduce fee (per cost and whole match) now need a real reason: 4+ letters,
--   2+ different letters, and not a junk word ("na", "test", "no reason"…). The quick picks
--   on the website and in the app all pass. Same rules as shared/waiver-reasons.ts.
--   Checked by triggers, so every way in (website, app, old app builds) is covered. Only new
--   or changed waivers are checked: old ones without a reason keep working and show "Waived".
-- * Undo waiver: a reason is optional (if given, same rules). Kept on the player's line
--   as "Waiver removed: …" (unwaive_reason, unwaived_at) until he is waived again.
-- * The match PDF gets the same lines as the match screen (waiver_notes).
-- =============================================================================

-- Why a reason isn't accepted, or null when it's fine. Mirror of waiverReasonProblem().
create function public.waiver_reason_problem(p text) returns text
language plpgsql immutable set search_path = public as $$
declare
  v_letters text := regexp_replace(lower(coalesce(p, '')), '[^a-z]', '', 'g');
  v_words   text := btrim(regexp_replace(lower(coalesce(p, '')), '[^a-z]+', ' ', 'g'));
  v_junk    text[] := array[
    'na', 'n a', 'nil', 'none', 'null', 'nothing', 'no', 'yes', 'ok', 'okay', 'test', 'testing', 'abc', 'abcd', 'asdf',
    'qwerty', 'xyz', 'idk', 'dunno', 'hmm', 'hmmm', 'no reason', 'reason', 'waive', 'waived', 'waiver', 'reduce',
    'reduced', 'fee', 'free', 'blah', 'aaaa', 'same', 'etc'];
begin
  if btrim(coalesce(p, '')) = '' then return 'Pick or type a reason'; end if;
  if length(v_letters) < 4
     or (select count(distinct c) from regexp_split_to_table(v_letters, '') as c) < 2 then
    return 'Write a real reason (at least 4 letters)';
  end if;
  if v_words = any (v_junk) or replace(v_words, ' ', '') = any (v_junk) then
    return 'Write a real reason, e.g. "Player of the match"';
  end if;
  return null;
end;
$$;

alter table public.match_participants
  add column unwaive_reason text check (length(unwaive_reason) <= 100),
  add column unwaived_at timestamptz;

-- Whole-match waiver: a reason for new or changed waivers; remember when (and why) one was removed.
-- Runs after a_clean_text (triggers run in name order), so it checks the cleaned text.
create function public.check_waive_reason() returns trigger language plpgsql set search_path = public as $$
declare v_problem text;
begin
  new.unwaive_reason := public.clean_free_text(new.unwaive_reason, 100);
  if new.waived and (tg_op = 'INSERT' or not old.waived or new.waive_reason is distinct from old.waive_reason) then
    v_problem := public.waiver_reason_problem(new.waive_reason);
    if v_problem is not null then raise exception '%', v_problem; end if;
  end if;
  if new.unwaive_reason is not null then
    v_problem := public.waiver_reason_problem(new.unwaive_reason);
    if v_problem is not null then raise exception '%', v_problem; end if;
  end if;
  if new.waived then
    new.unwaive_reason := null;
    new.unwaived_at := null;
  elsif tg_op = 'UPDATE' and old.waived then
    new.unwaived_at := now();
  end if;
  return new;
end $$;
create trigger b_waive_reason before insert or update of waived, waive_reason, unwaive_reason on public.match_participants
  for each row execute function public.check_waive_reason();

-- Per cost: Waive and Reduce fee need a reason when set or changed.
create function public.check_share_reason() returns trigger language plpgsql set search_path = public as $$
declare v_problem text;
begin
  if new.adjustment in ('waived', 'fixed')
     and (tg_op = 'INSERT' or new.adjustment is distinct from old.adjustment
          or new.adjustment_reason is distinct from old.adjustment_reason) then
    v_problem := public.waiver_reason_problem(new.adjustment_reason);
    if v_problem is not null then raise exception '%', v_problem; end if;
  end if;
  return new;
end $$;
create trigger b_share_reason before insert or update of adjustment, adjustment_reason on public.expense_shares
  for each row execute function public.check_share_reason();

-- Waive (or undo) a player's fee for the whole match. p_reason: why he's waived (required),
-- or, when undoing, why the waiver was removed (optional).
create or replace function public.set_participant_waiver(p_match uuid, p_player uuid, p_waived boolean, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_team   uuid := public.assert_manager_of_match(p_match);
  v_reason text := nullif(btrim(p_reason), '');
begin
  update public.match_participants
     set waived = p_waived,
         waive_reason = case when p_waived then v_reason end,
         unwaive_reason = case when p_waived then null else v_reason end
   where match_id = p_match and player_id = p_player;
  if not found then raise exception 'That player is not marked as playing in this match'; end if;
  perform public.resplit_match(p_match);
  update public.matches set updated_at = now() where id = p_match;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (v_team, public.me(), case when p_waived then 'waive' else 'unwaive' end, 'matches', p_match,
          jsonb_build_object('player_id', p_player, 'reason', v_reason));
end;
$$;

-- "Reduced from ₹510" style amounts, like the website (en-IN grouping, paise only when there are any).
create function public.rupees_text(p_paise bigint) returns text
language sql immutable set search_path = public as $$
  select '₹' || rtrim(rtrim(to_char(abs(p_paise) / 100.0, 'FM99,99,99,99,990.00'), '0'), '.')
$$;

-- The waiver lines of one player in one match, as the match screen shows them (shared/match-view.ts
-- whoOwes): "Waived: Birthday", "Waiver removed: Waived by mistake", "Waived (Ground): Injured",
-- "Reduced from ₹510 (Balls): Student / not earning". Old waivers without a reason: "Waived".
create function public.waiver_notes(p_match uuid, p_player uuid) returns text[]
language sql stable set search_path = public as $$
  with mp as (
    select waived, waive_reason, unwaive_reason, unwaived_at
    from public.match_participants where match_id = p_match and player_id = p_player
  ),
  costs as (
    select e.created_at, e.id, e.category, s.adjustment, s.adjustment_reason, s.amount_paise,
           (select x.amount_paise from public.expense_shares x
             where x.expense_id = e.id and x.adjustment = 'none' and x.amount_paise > 0
             group by x.amount_paise order by count(*) desc, x.amount_paise desc limit 1) as usual
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where e.match_id = p_match and e.adjustment_id is null and s.adjustment in ('waived', 'fixed')
  ),
  lines as (
    select 0 as o, null::timestamptz as at, null::uuid as id,
           case when waived then 'Waived' || coalesce(': ' || waive_reason, '')
                when unwaived_at is not null then 'Waiver removed' || coalesce(': ' || unwaive_reason, '') end as t
    from mp
    union all
    select 1, created_at, id,
           case when adjustment = 'waived' then 'Waived'
                when usual > amount_paise then 'Reduced from ' || public.rupees_text(usual)
                else 'Reduced fee' end
           || ' (' || initcap(category::text) || ')' || coalesce(': ' || adjustment_reason, '')
    from costs
  )
  select coalesce(array_agg(t order by o, at, id), '{}') from lines where t is not null
$$;
revoke execute on function public.waiver_notes(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.rupees_text(bigint) from public, anon, authenticated;

-- The match PDF: same as before, plus each player's waiver lines ('notes').
create or replace function public.admin_match_statement(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  v_team   public.teams;
  v_ref    text;
  v_token  text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  v_label  text;
  v_costs  jsonb;
  v_rows   jsonb;
  v_total  bigint;
  v_paid   bigint;
  v_count  int;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first. A draft can still change'; end if;
  select * into v_team from public.teams where id = m.team_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'category', e.category, 'description', e.description, 'amount_paise', e.amount_paise,
           'paid_by', coalesce(pb.full_name, 'Former player')) order by e.created_at, e.id), '[]'::jsonb),
         coalesce(sum(e.amount_paise), 0)
    into v_costs, v_total
  from public.expenses e left join public.profiles pb on pb.id = e.paid_by and pb.deleted_at is null
  where e.match_id = p_match;

  with sh as (
    select s.player_id, sum(s.amount_paise)::bigint as share
    from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = p_match group by 1
  ),
  people as (
    select mp.player_id, mp.waived, mp.waive_reason from public.match_participants mp where mp.match_id = p_match
    union
    select sh.player_id, false, null from sh where not exists (select 1 from public.match_participants mp
                                                               where mp.match_id = p_match and mp.player_id = sh.player_id)
  ),
  alloc as (select a.player_id, a.paid from public.match_allocation(m.team_id) a where a.match_id = p_match),
  lines as (
    select pp.player_id, coalesce(pr.full_name, 'Former player') as name, pp.waived, pp.waive_reason,
           coalesce(sh.share, 0) as share, coalesce(al.paid, 0) as paid,
           pp.player_id = coalesce(v_team.treasurer_id, v_team.captain_id) as collector,
           case when coalesce(al.paid, 0) > 0 then public.match_payment_dates(m.team_id, pp.player_id, p_match) else '{}'::date[] end as dates
    from people pp
    left join sh on sh.player_id = pp.player_id
    left join alloc al on al.player_id = pp.player_id
    left join public.profiles pr on pr.id = pp.player_id and pr.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', r.name, 'waived', r.waived, 'waive_reason', r.waive_reason, 'share_paise', r.share,
           'notes', to_jsonb(public.waiver_notes(p_match, r.player_id)),
           'paid_paise', case when r.collector then r.share else r.paid end,
           'left_paise', case when r.collector then 0 else r.share - r.paid end,
           'collector', r.collector, 'paid_on', to_jsonb(r.dates)) order by r.waived, lower(r.name)), '[]'::jsonb),
         coalesce(sum(case when r.collector then r.share else r.paid end), 0), count(*)
    into v_rows, v_paid, v_count
  from lines r;

  v_ref := 'CS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.match_statement_seq')::text, 5, '0');
  v_label := to_char(m.match_date, 'FMDD Mon YYYY') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), '');
  insert into public.match_statements (ref, token, match_id, team_id, issued_by, fingerprint, team_name, match_label,
                                       total_paise, players, collected_paise)
  values (v_ref, v_token, p_match, m.team_id, public.me(), public.match_fingerprint(p_match), v_team.name, v_label,
          v_total, v_count, v_paid);
  perform public.admin_log(m.team_id, 'admin_match_statement', 'matches', p_match, jsonb_build_object('ref', v_ref));

  return jsonb_build_object(
    'ref', v_ref, 'token', v_token, 'issued_at', now(),
    'team_name', v_team.name, 'match_date', m.match_date, 'opponent', m.opponent, 'venue', m.venue,
    'finalized_at', m.finalized_at, 'match_label', v_label,
    'costs', v_costs, 'players', v_rows,
    'total_paise', v_total, 'collected_paise', v_paid, 'left_paise', v_total - v_paid);
end;
$$;
revoke execute on function public.admin_match_statement(uuid) from public, anon;
grant execute on function public.admin_match_statement(uuid) to authenticated;

-- =============================================================================
-- W3 (owner, 6–8 Dec 2026; docs/NEXT-BUILDS.md W3).
--
-- * waivers_for / my_waivers: a player's waived and reduced fees in finalized matches, with what he'd
--   normally have paid and the reason. For the Payments page. They change nothing he owes.
-- * my_activity(p_limit, p_waivers): Home → Activity can list those too ("Waived", "Reduced"), with the
--   reason in a new column `note`. Only when asked (p_waivers => true): app builds up to 0.5.2 don't know
--   these rows, so they keep getting the old list.
-- * player_card: the Profile card of a teammate (photo, name, player type, Form, matches, on time %, pay
--   time, on-time streak). Teammates (current or former members of that team) and admins only. Never phone,
--   UPI ID or email.
-- * The bell's "A cost was waived for you" / "Your fee was reduced" now carry the reason too.
-- =============================================================================

-- A player's even share of one cost: the cost split equally among everyone on it (no waivers).
create function public.even_share(p_expense uuid) returns bigint
language sql stable set search_path = public as $$
  select round(e.amount_paise::numeric / nullif(count(x.*), 0))::bigint
    from public.expenses e left join public.expense_shares x on x.expense_id = e.id
   where e.id = p_expense group by e.amount_paise
$$;
revoke execute on function public.even_share(uuid) from public, anon, authenticated;

-- One row per finalized match where the player was waived (pays nothing) or got a reduced fee.
-- saved_paise: his even share of the waived/reduced costs (everyone split equally) minus what he pays for them.
create function public.waivers_for(p_player uuid)
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  with lines as (
    select m.id as match_id, m.team_id, t.name as team_name, m.match_date, m.opponent, m.finalized_at,
           mp.waived as match_waived, mp.waive_reason, e.created_at, s.adjustment, s.adjustment_reason,
           s.amount_paise, public.even_share(e.id) as usual
      from public.match_participants mp
      join public.matches m on m.id = mp.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
      join public.expenses e on e.match_id = m.id and e.adjustment_id is null
      join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.player_id = p_player
  )
  select match_id, team_id, team_name, match_date,
         coalesce('vs ' || nullif(btrim(opponent), ''), 'Match'), finalized_at,
         case when sum(amount_paise) = 0 then 'waived' else 'reduced' end,
         coalesce(sum(greatest(usual - amount_paise, 0))
                    filter (where match_waived or adjustment in ('waived', 'fixed')), 0)::bigint,
         coalesce(max(waive_reason) filter (where match_waived),
                  string_agg(distinct adjustment_reason, '; ') filter (where adjustment in ('waived', 'fixed')))
    from lines
   group by match_id, team_id, team_name, match_date, opponent, finalized_at
  having bool_or(match_waived) or bool_or(adjustment in ('waived', 'fixed'))
$$;
revoke execute on function public.waivers_for(uuid) from public, anon, authenticated;

create function public.my_waivers()
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  select * from public.waivers_for(public.me()) order by at desc
$$;
revoke execute on function public.my_waivers() from public, anon;
grant execute on function public.my_waivers() to authenticated;

-- Home → Activity, plus waived/reduced fees when asked. Same rows as before otherwise.
drop function public.my_activity(int);
create function public.my_activity(p_limit int default 12, p_waivers boolean default false)
returns table (kind text, at timestamptz, team_id uuid, team_name text, match_id uuid, title text,
               amount_paise bigint, method text, pay_app text, who text, note text)
language sql stable security definer set search_path = public as $$
  with me as (select public.me() as id),
  dues as (
    select 'due'::text as kind, m.finalized_at as at, m.team_id, t.name as team_name, m.id as match_id,
           coalesce('vs ' || nullif(btrim(m.opponent), ''), 'Match') as title,
           sum(s.amount_paise)::bigint as amount_paise, null::text as method, null::text as pay_app, null::text as who,
           null::text as note
      from me
      join public.expense_shares s on s.player_id = me.id
      join public.expenses e on e.id = s.expense_id
      join public.matches m on m.id = e.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
     group by m.id, m.finalized_at, m.team_id, t.name, m.opponent
    having sum(s.amount_paise) > 0
  ),
  mine as (
    select case
             when p.direction = 'out' then 'paid_back'
             when p.status = 'claimed' then 'in_review'
             when p.status = 'confirmed' then 'paid'
             else 'not_received'
           end,
           case
             when p.status = 'rejected' then coalesce(p.rejected_at, p.paid_at)
             when p.status = 'confirmed' and p.direction = 'in' then coalesce(p.confirmed_at, p.paid_at)
             else p.paid_at
           end,
           p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app, null::text, null::text
      from me
      join public.payments p on p.player_id = me.id and p.method <> 'write_off'
      join public.teams t on t.id = p.team_id
  ),
  waiting as (
    select 'to_approve', p.paid_at, p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app,
           pr.full_name, null::text
      from me
      join public.teams t on coalesce(t.treasurer_id, t.captain_id) = me.id and t.closed_at is null
      join public.payments p on p.team_id = t.id and p.status = 'claimed' and p.direction = 'in' and p.player_id <> me.id
      join public.profiles pr on pr.id = p.player_id
  ),
  waivers as (
    select w.kind, w.at, w.team_id, w.team_name, w.match_id, w.title, w.saved_paise, null::text, null::text,
           null::text, w.reason
      from me, public.waivers_for(me.id) w
     where coalesce(p_waivers, false)
  )
  select * from (
    select * from dues
    union all select * from mine
    union all select * from waiting
    union all select * from waivers
  ) x
  where x.at is not null
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30)
$$;
revoke execute on function public.my_activity(int, boolean) from public, anon;
grant execute on function public.my_activity(int, boolean) to authenticated;

-- A teammate's Profile card. Only for members (current or former) of p_team, about a current or former
-- member of p_team (or an admin). Same fields as the Profile page's card; nothing private.
create function public.player_card(p_team uuid, p_player uuid)
returns table (player_id uuid, full_name text, avatar_url text, player_types text[], pay_grade text,
               dues_count int, on_time_pct int, avg_days_to_pay numeric, streak int)
language plpgsql volatile security definer set search_path = public as $$
declare v_in record;
begin
  if not (public.is_admin()
          or exists (select 1 from public.team_members tm where tm.team_id = p_team and tm.player_id = public.me())) then
    perform public.deny('You are not in this team');
  end if;
  if not exists (select 1 from public.team_members tm where tm.team_id = p_team and tm.player_id = p_player) then
    perform public.deny('That player is not in this team');
  end if;
  select * into v_in from public.pay_grade_inputs(p_player);
  return query
    select p.id, p.full_name, p.avatar_url, p.player_types, p.pay_grade, p.dues_count, p.on_time_pct,
           p.avg_days_to_pay, public.on_time_streak_calc(v_in.dues, v_in.credits, v_in.marks, now())
      from public.profiles p where p.id = p_player;
end;
$$;
revoke execute on function public.player_card(uuid, uuid) from public, anon;
grant execute on function public.player_card(uuid, uuid) to authenticated;

-- The bell: per-cost waivers and reduced fees now carry their reason(s) too.
create or replace function public.notify_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; r record;
begin
  if not (old.status = 'draft' and new.status = 'finalized') then return null; end if;
  v_label := public.notif_match_label(new.id);
  for r in
    select mp.player_id, mp.waived, public.notif_text(mp.waive_reason) as waive_reason,
           coalesce(sum(s.amount_paise), 0)::bigint as share,
           bool_or(s.adjustment = 'fixed') as reduced,
           bool_or(s.adjustment = 'waived') as cost_waived,
           public.notif_text(string_agg(distinct s.adjustment_reason, '; ')
                               filter (where s.adjustment in ('waived', 'fixed'))) as cost_reason
      from public.match_participants mp
      left join public.expenses e on e.match_id = mp.match_id
      left join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.match_id = new.id
     group by mp.player_id, mp.waived, mp.waive_reason
  loop
    if r.share > 0 then
      perform public.notify(r.player_id, 'match_finalized', 'Match costs are in',
        v_label || ': your share is ' || public.notif_rupees(r.share) || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
    if r.waived or r.reduced or r.cost_waived then
      perform public.notify(r.player_id, 'fee_waived',
        case when r.waived then 'Your fee was waived' when r.reduced then 'Your fee was reduced' else 'A cost was waived for you' end,
        v_label || coalesce('. Reason: ' || case when r.waived then r.waive_reason else r.cost_reason end, '') || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
  end loop;
  return null;
end;
$$;

-- =============================================================================
-- W4 (owner, 9 Dec 2026).
--
-- * Short IDs: every team gets one like T-7KQ3P and every match one like M-4H9X2C (random, never
--   reused, no 0/O/1/I). Existing teams and matches get theirs now. Shown on the team and match pages,
--   searchable in Admin, printed on the match PDF.
-- * "Ground" is called "Ground Fee" everywhere (cat_label); other cost types keep their names.
-- * Waiver lines show the amount taken off, compared with what the others pay for that cost:
--   "Reduced ₹5 (Ground Fee): Birthday", "Waived ₹15 (Ground Fee): Injured". Payments and Home → Activity
--   use the same rule (usual_share), so every screen agrees.
-- * match_log: what happened in a match, newest first, in plain words (captain, treasurer and admin only).
-- * my_activity gets p_before, for the Activity page's "Show more" (up to 50 at a time).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Short IDs
-- ---------------------------------------------------------------------------
create function public.new_short_id(p_prefix text, p_len int) returns text
language plpgsql volatile set search_path = public as $$
declare
  v_abc text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_id  text;
begin
  loop
    v_id := p_prefix || '-' || (select string_agg(substr(v_abc, 1 + floor(random() * 32)::int, 1), '')
                                  from generate_series(1, p_len));
    exit when not exists (select 1 from public.teams where short_id = v_id)
          and not exists (select 1 from public.matches where short_id = v_id);
  end loop;
  return v_id;
end;
$$;
revoke execute on function public.new_short_id(text, int) from public, anon, authenticated;

-- Both columns first (new_short_id looks in both tables), then fill in existing teams and matches,
-- then every new one gets its own automatically.
alter table public.teams add column short_id text;
alter table public.matches add column short_id text;
update public.teams set short_id = public.new_short_id('T', 5) where short_id is null;
update public.matches set short_id = public.new_short_id('M', 6) where short_id is null;
alter table public.teams alter column short_id set default public.new_short_id('T', 5), alter column short_id set not null;
alter table public.matches alter column short_id set default public.new_short_id('M', 6), alter column short_id set not null;
alter table public.teams add constraint teams_short_id_key unique (short_id);
alter table public.matches add constraint matches_short_id_key unique (short_id);

-- ---------------------------------------------------------------------------
-- Cost type names ("Ground Fee") and the usual share of a cost
-- ---------------------------------------------------------------------------
create function public.cat_label(p public.expense_category) returns text
language sql immutable set search_path = public as $$
  select case p when 'ground' then 'Ground Fee' else initcap(p::text) end
$$;

-- What most of the players paying a cost in full pay (null when nobody pays it in full).
create function public.usual_share(p_expense uuid) returns bigint
language sql stable set search_path = public as $$
  select x.amount_paise from public.expense_shares x
   where x.expense_id = p_expense and x.adjustment = 'none' and x.amount_paise > 0
   group by x.amount_paise order by count(*) desc, x.amount_paise desc limit 1
$$;
revoke execute on function public.usual_share(uuid) from public, anon, authenticated;

-- The match screen's waiver lines (same as shared/match-view.ts whoOwes): "Waived: Birthday",
-- "Waiver removed: …", "Waived ₹15 (Ground Fee): Injured", "Reduced ₹5 (Balls): Student / not earning".
create or replace function public.waiver_notes(p_match uuid, p_player uuid) returns text[]
language sql stable set search_path = public as $$
  with mp as (
    select waived, waive_reason, unwaive_reason, unwaived_at
    from public.match_participants where match_id = p_match and player_id = p_player
  ),
  costs as (
    select e.created_at, e.id, e.category, s.adjustment, s.adjustment_reason, s.amount_paise,
           public.usual_share(e.id) as usual
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where e.match_id = p_match and e.adjustment_id is null and s.adjustment in ('waived', 'fixed')
  ),
  lines as (
    select 0 as o, null::timestamptz as at, null::uuid as id,
           case when waived then 'Waived' || coalesce(': ' || waive_reason, '')
                when unwaived_at is not null then 'Waiver removed' || coalesce(': ' || unwaive_reason, '') end as t
    from mp
    union all
    select 1, created_at, id,
           case when adjustment = 'waived' then 'Waived' else 'Reduced' end
           || case when usual > amount_paise then ' ' || public.rupees_text(usual - amount_paise)
                   when adjustment = 'fixed' then ' fee' else '' end
           || ' (' || public.cat_label(category) || ')' || coalesce(': ' || adjustment_reason, '')
    from costs
  )
  select coalesce(array_agg(t order by o, at, id), '{}') from lines where t is not null
$$;

-- Waived and reduced fees, now measured like the match screen: what the others pay minus what he pays.
create or replace function public.waivers_for(p_player uuid)
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  with lines as (
    select m.id as match_id, m.team_id, t.name as team_name, m.match_date, m.opponent, m.finalized_at,
           mp.waived as match_waived, mp.waive_reason, e.created_at, s.adjustment, s.adjustment_reason,
           s.amount_paise, public.usual_share(e.id) as usual
      from public.match_participants mp
      join public.matches m on m.id = mp.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
      join public.expenses e on e.match_id = m.id and e.adjustment_id is null
      join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.player_id = p_player
  )
  select match_id, team_id, team_name, match_date,
         coalesce('vs ' || nullif(btrim(opponent), ''), 'Match'), finalized_at,
         case when sum(amount_paise) = 0 then 'waived' else 'reduced' end,
         coalesce(sum(greatest(coalesce(usual, 0) - amount_paise, 0))
                    filter (where match_waived or adjustment in ('waived', 'fixed')), 0)::bigint,
         coalesce(max(waive_reason) filter (where match_waived),
                  string_agg(distinct adjustment_reason, '; ') filter (where adjustment in ('waived', 'fixed')))
    from lines
   group by match_id, team_id, team_name, match_date, opponent, finalized_at
  having bool_or(match_waived) or bool_or(adjustment in ('waived', 'fixed'))
$$;
drop function public.even_share(uuid);

-- ---------------------------------------------------------------------------
-- Match log: captain, treasurer (of that team) and admin only. Plain words, built here so the website
-- and the app say the same thing. Never phone numbers, UPI IDs or emails.
-- ---------------------------------------------------------------------------
create function public.match_log(p_match uuid)
returns table (at timestamptz, who text, what text, tone text)
language plpgsql stable security definer set search_path = public as $$
declare v_team uuid;
begin
  select m.team_id into v_team from public.matches m where m.id = p_match;
  if v_team is null then raise exception 'Match not found'; end if;
  if not (public.is_admin() or public.is_manager(v_team)) then
    perform public.deny('Only the captain or treasurer can see the match log');
  end if;
  return query
  with a as (
    select l.id, l.created_at, l.actor_id, l.action, l.entity, l.entity_id, l.details,
           coalesce(l.details -> 'after', l.details) as cur, l.details -> 'before' as old
      from public.audit_log l
     where l.team_id = v_team and l.entity in ('matches', 'expenses', 'match_adjustments')
  ),
  my_costs as (   -- every cost this match ever had (also deleted ones), with its latest known details
    select distinct on (a.entity_id) a.entity_id as id, a.cur
      from a
     where a.entity = 'expenses' and a.action in ('insert', 'update', 'delete') and a.cur ->> 'match_id' = p_match::text
     order by a.entity_id, a.id desc
  ),
  name_of as (select p.id, p.full_name from public.profiles p),
  lines as (
    -- The match itself.
    select a.id, a.created_at, a.actor_id,
           case
             when a.action = 'insert' then 'created the match'
             when a.action = 'waive' then 'waived ' || coalesce((select full_name from name_of where id = (a.details ->> 'player_id')::uuid), 'a player')
                  || '''s fee for the match' || coalesce(': ' || (a.details ->> 'reason'), '')
             when a.action = 'unwaive' then 'removed ' || coalesce((select full_name from name_of where id = (a.details ->> 'player_id')::uuid), 'a player')
                  || '''s waiver' || coalesce(': ' || (a.details ->> 'reason'), '')
             when a.action = 'update' and a.old ->> 'status' = 'draft' and a.cur ->> 'status' = 'finalized' then 'finalized the match'
             when a.action = 'update' and a.old ->> 'status' = 'finalized' and a.cur ->> 'status' = 'draft' then 'reopened the match'
             when a.action = 'update' and a.old ->> 'archived_at' is null and a.cur ->> 'archived_at' is not null then 'archived the match'
             when a.action = 'update' and a.old ->> 'archived_at' is not null and a.cur ->> 'archived_at' is null then 'brought the match back from the archive'
             when a.action = 'update' and (a.old ->> 'match_date', a.old ->> 'opponent', a.old ->> 'venue')
                  is distinct from (a.cur ->> 'match_date', a.cur ->> 'opponent', a.cur ->> 'venue') then 'changed the match details'
           end as what,
           case when a.action in ('waive', 'unwaive') then 'gold'
                when a.cur ->> 'status' is distinct from a.old ->> 'status' then 'green' else 'neutral' end as tone
      from a
     where a.entity = 'matches' and a.entity_id = p_match
    union all
    -- Costs added, changed, removed.
    select a.id, a.created_at, a.actor_id,
           case a.action
             when 'insert' then 'added ' || public.cat_label((a.cur ->> 'category')::public.expense_category) || ' '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint)
                  || ', paid by ' || coalesce((select full_name from name_of where id = (a.cur ->> 'paid_by')::uuid), 'a former player')
             when 'delete' then 'removed ' || public.cat_label((a.cur ->> 'category')::public.expense_category) || ' '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint)
             else case when (a.old ->> 'amount_paise', a.old ->> 'category', a.old ->> 'paid_by', a.old ->> 'split_type', a.old ->> 'description')
                            is distinct from (a.cur ->> 'amount_paise', a.cur ->> 'category', a.cur ->> 'paid_by', a.cur ->> 'split_type', a.cur ->> 'description')
                       then 'changed ' || public.cat_label((a.cur ->> 'category')::public.expense_category)
                            || case when a.old ->> 'amount_paise' is distinct from a.cur ->> 'amount_paise'
                                    then ' from ' || public.rupees_text((a.old ->> 'amount_paise')::bigint) || ' to '
                                         || public.rupees_text((a.cur ->> 'amount_paise')::bigint) else '' end end
           end,
           case a.action when 'insert' then 'green' when 'delete' then 'red' else 'neutral' end
      from a
     where a.entity = 'expenses' and a.action in ('insert', 'update', 'delete') and a.cur ->> 'match_id' = p_match::text
       and a.cur ->> 'adjustment_id' is null
    union all
    -- Reduced, waived or charged-anyway players on a cost (saved with the cost).
    select a.id, a.created_at, a.actor_id,
           case x ->> 'adjustment'
             when 'waived' then 'waived '
             when 'fixed' then 'reduced '
             else 'charged ' end
           || coalesce((select full_name from name_of where id = (x ->> 'player_id')::uuid), 'a player') || '''s '
           || public.cat_label((c.cur ->> 'category')::public.expense_category)
           || case when x ->> 'adjustment' = 'fixed' and x ->> 'fixed_paise' is not null
                   then ' to ' || public.rupees_text((x ->> 'fixed_paise')::bigint) else '' end
           || case when x ->> 'adjustment' = 'charged' then ' anyway' else '' end
           || coalesce(': ' || nullif(x ->> 'reason', ''), ''),
           'gold'
      from a
      join my_costs c on c.id = a.entity_id
      cross join lateral jsonb_array_elements(case when jsonb_typeof(a.details) = 'array' then a.details else '[]'::jsonb end) x
     where a.entity = 'expenses' and a.action = 'adjust_shares'
    union all
    -- Extra costs and refunds after finalizing.
    select a.id, a.created_at, a.actor_id,
           case
             when a.action = 'insert' then 'added ' || case a.cur ->> 'kind' when 'refund' then 'a refund' else 'an extra cost' end
                  || ' (' || public.cat_label((a.cur ->> 'category')::public.expense_category) || ') '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint) || coalesce(': ' || (a.cur ->> 'reason'), '')
             when a.action = 'update' and a.old ->> 'status' is distinct from a.cur ->> 'status' then
                  case a.cur ->> 'status' when 'counted' then 'counted the ' when 'cancelled' then 'cancelled the '
                       when 'questioned' then 'questioned the ' when 'corrected' then 'corrected the ' else 'updated the ' end
                  || case a.cur ->> 'kind' when 'refund' then 'refund' else 'extra cost' end || ' of '
                  || public.rupees_text((a.cur ->> 'amount_paise')::bigint)
           end,
           case when a.action = 'insert' then 'green' else 'neutral' end
      from a
     where a.entity = 'match_adjustments' and a.cur ->> 'match_id' = p_match::text
  )
  select l.created_at, coalesce((select full_name from name_of where id = l.actor_id), 'CricSplit'), l.what, l.tone
    from lines l
   where l.what is not null
   order by l.created_at desc, l.id desc
   limit 200;
end;
$$;
revoke execute on function public.match_log(uuid) from public, anon;
grant execute on function public.match_log(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Home → Activity and the Activity page: p_before pages back ("Show more"), up to 50 at a time.
drop function public.my_activity(int, boolean);
create function public.my_activity(p_limit int default 12, p_waivers boolean default false, p_before timestamptz default null)
returns table (kind text, at timestamptz, team_id uuid, team_name text, match_id uuid, title text,
               amount_paise bigint, method text, pay_app text, who text, note text)
language sql stable security definer set search_path = public as $$
  with me as (select public.me() as id),
  dues as (
    select 'due'::text as kind, m.finalized_at as at, m.team_id, t.name as team_name, m.id as match_id,
           coalesce('vs ' || nullif(btrim(m.opponent), ''), 'Match') as title,
           sum(s.amount_paise)::bigint as amount_paise, null::text as method, null::text as pay_app, null::text as who,
           null::text as note
      from me
      join public.expense_shares s on s.player_id = me.id
      join public.expenses e on e.id = s.expense_id
      join public.matches m on m.id = e.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
     group by m.id, m.finalized_at, m.team_id, t.name, m.opponent
    having sum(s.amount_paise) > 0
  ),
  mine as (
    select case
             when p.direction = 'out' then 'paid_back'
             when p.status = 'claimed' then 'in_review'
             when p.status = 'confirmed' then 'paid'
             else 'not_received'
           end,
           case
             when p.status = 'rejected' then coalesce(p.rejected_at, p.paid_at)
             when p.status = 'confirmed' and p.direction = 'in' then coalesce(p.confirmed_at, p.paid_at)
             else p.paid_at
           end,
           p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app, null::text, null::text
      from me
      join public.payments p on p.player_id = me.id and p.method <> 'write_off'
      join public.teams t on t.id = p.team_id
  ),
  waiting as (
    select 'to_approve', p.paid_at, p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app,
           pr.full_name, null::text
      from me
      join public.teams t on coalesce(t.treasurer_id, t.captain_id) = me.id and t.closed_at is null
      join public.payments p on p.team_id = t.id and p.status = 'claimed' and p.direction = 'in' and p.player_id <> me.id
      join public.profiles pr on pr.id = p.player_id
  ),
  waivers as (
    select w.kind, w.at, w.team_id, w.team_name, w.match_id, w.title, w.saved_paise, null::text, null::text,
           null::text, w.reason
      from me, public.waivers_for(me.id) w
     where coalesce(p_waivers, false)
  )
  select * from (
    select * from dues
    union all select * from mine
    union all select * from waiting
    union all select * from waivers
  ) x
  where x.at is not null and (p_before is null or x.at < p_before)
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;
revoke execute on function public.my_activity(int, boolean, timestamptz) from public, anon;
grant execute on function public.my_activity(int, boolean, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: search by short ID (T-…, M-…; a team's ID also finds its matches) and show it.
-- ---------------------------------------------------------------------------
drop function public.admin_matches(text, uuid, text, int, int);
create function public.admin_matches(
  p_status text default 'all', p_team uuid default null, p_query text default null,
  p_limit int default 30, p_offset int default 0
)
returns table (
  match_id uuid, team_id uuid, team_name text, opponent text, venue text, match_date date,
  status text, created_at timestamptz, finalized_at timestamptz,
  total_paise bigint, players int, waived int, costs int, old_draft boolean, total bigint, short_id text
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select m.id, m.team_id, t.name, m.opponent, m.venue, m.match_date, m.status::text, m.created_at, m.finalized_at,
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e where e.match_id = m.id), 0),
           (select count(*)::int from public.match_participants mp where mp.match_id = m.id),
           (select count(*)::int from public.match_participants mp where mp.match_id = m.id and mp.waived),
           (select count(*)::int from public.expenses e where e.match_id = m.id),
           m.status = 'draft' and m.created_at < now() - interval '7 days',
           count(*) over (),
           m.short_id
    from public.matches m
    join public.teams t on t.id = m.team_id
    where (p_status = 'all' or (p_status = 'old_drafts' and m.status = 'draft' and m.created_at < now() - interval '7 days')
           or m.status::text = p_status)
      and (p_team is null or m.team_id = p_team)
      and (nullif(btrim(coalesce(p_query, '')), '') is null
           or coalesce(m.opponent, '') ilike '%' || btrim(p_query) || '%' or t.name ilike '%' || btrim(p_query) || '%'
           or upper(btrim(p_query)) in (m.short_id, t.short_id))
    order by m.match_date desc, m.created_at desc
    limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;
revoke execute on function public.admin_matches(text, uuid, text, int, int) from public, anon;
grant execute on function public.admin_matches(text, uuid, text, int, int) to authenticated;

drop function public.admin_team_list(text, text);
create function public.admin_team_list(p_filter text default 'active', p_query text default null)
returns table (team_id uuid, name text, logo_url text, created_at timestamptz, closed_at timestamptz, captain_id uuid,
               captain_name text, captain_can_login boolean, treasurer_name text, players integer, unregistered integer,
               matches integer, finalized integer, drafts integer, costs_paise bigint, outstanding_paise bigint,
               in_review integer, last_activity timestamptz, captain_standing text, short_id text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select t.id, t.name, t.logo_url, t.created_at, t.closed_at,
           t.captain_id, c.full_name, c.auth_user_id is not null and c.deleted_at is null, tr.full_name,
           (select count(*)::int from public.team_members tm where tm.team_id = t.id and tm.status = 'active'),
           (select count(*)::int from public.team_members tm join public.profiles p on p.id = tm.player_id
             where tm.team_id = t.id and tm.status = 'active' and p.verified_at is null),
           (select count(*)::int from public.matches m where m.team_id = t.id),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'finalized'),
           (select count(*)::int from public.matches m where m.team_id = t.id and m.status = 'draft'),
           coalesce((select sum(e.amount_paise)::bigint from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
                     where e.team_id = t.id), 0),
           coalesce((select sum(greatest(b.net_paise, 0))::bigint from public.balances_for(t.id, null) b
                     where b.player_id <> coalesce(t.treasurer_id, t.captain_id)), 0),
           (select count(*)::int from public.payments pm where pm.team_id = t.id and pm.status = 'claimed'),
           greatest(t.created_at, (select max(a.created_at) from public.audit_log a where a.team_id = t.id)),
           nullif(public.standing_of(t.captain_id), 'ok'),
           t.short_id
    from public.teams t
    join public.profiles c on c.id = t.captain_id
    left join public.profiles tr on tr.id = t.treasurer_id
    where (p_filter = 'all' or (p_filter = 'closed') = (t.closed_at is not null))
      and (nullif(btrim(coalesce(p_query, '')), '') is null or t.name ilike '%' || btrim(p_query) || '%'
           or upper(btrim(p_query)) = t.short_id)
    order by 18 desc nulls last, t.name;
end;
$$;
revoke execute on function public.admin_team_list(text, text) from public, anon;
grant execute on function public.admin_team_list(text, text) to authenticated;

-- =============================================================================
-- W5 (owner, 9 Dec 2026).
--
-- * Waiver lines: a waived cost shows no amount, just which cost ("Waived (Ground Fee): Player of the match").
--   A reduced fee shows by how much the captain/treasurer reduced it: what he'd have paid without the
--   reduction minus what he pays (normal_share). E.g. ₹20 between two payers, one reduced to ₹5:
--   "Reduced ₹5 (Ground Fee): Birthday" (not ₹10, which included what the other player took over).
--   Payments and Home → Activity use the same rule, and show no amount for waived fees.
-- * Deleting a team: the admin now has the same rule as the captain: only a team with no finalized matches,
--   payments or handovers (test or mistaken teams). A real team is closed instead, so players keep their records.
-- =============================================================================

-- What a player would pay for a cost without his own waiver or reduction: the cost, less the other players'
-- reduced fees, shared among the other full payers and him.
create function public.normal_share(p_expense uuid, p_player uuid) returns bigint
language sql stable set search_path = public as $$
  select round((e.amount_paise - coalesce(sum(x.amount_paise) filter (where x.adjustment = 'fixed'), 0))::numeric
               / (count(*) filter (where x.adjustment in ('none', 'charged') and x.amount_paise > 0) + 1))::bigint
    from public.expenses e
    left join public.expense_shares x on x.expense_id = e.id and x.player_id <> p_player
   where e.id = p_expense
   group by e.amount_paise
$$;
revoke execute on function public.normal_share(uuid, uuid) from public, anon, authenticated;

create or replace function public.waiver_notes(p_match uuid, p_player uuid) returns text[]
language sql stable set search_path = public as $$
  with mp as (
    select waived, waive_reason, unwaive_reason, unwaived_at
    from public.match_participants where match_id = p_match and player_id = p_player
  ),
  costs as (
    select e.created_at, e.id, e.category, s.adjustment, s.adjustment_reason, s.amount_paise,
           public.normal_share(e.id, p_player) as normal
    from public.expenses e
    join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
    where e.match_id = p_match and e.adjustment_id is null and s.adjustment in ('waived', 'fixed')
  ),
  lines as (
    select 0 as o, null::timestamptz as at, null::uuid as id,
           case when waived then 'Waived' || coalesce(': ' || waive_reason, '')
                when unwaived_at is not null then 'Waiver removed' || coalesce(': ' || unwaive_reason, '') end as t
    from mp
    union all
    select 1, created_at, id,
           case when adjustment = 'waived' then 'Waived'
                when normal > amount_paise then 'Reduced ' || public.rupees_text(normal - amount_paise)
                else 'Reduced fee' end
           || ' (' || public.cat_label(category) || ')' || coalesce(': ' || adjustment_reason, '')
    from costs
  )
  select coalesce(array_agg(t order by o, at, id), '{}') from lines where t is not null
$$;

-- saved_paise: only reductions count (by how much each was reduced); waived fees have no amount.
create or replace function public.waivers_for(p_player uuid)
returns table (match_id uuid, team_id uuid, team_name text, match_date date, title text, at timestamptz,
               kind text, saved_paise bigint, reason text)
language sql stable security definer set search_path = public as $$
  with lines as (
    select m.id as match_id, m.team_id, t.name as team_name, m.match_date, m.opponent, m.finalized_at,
           mp.waived as match_waived, mp.waive_reason, e.created_at, s.adjustment, s.adjustment_reason,
           s.amount_paise, case when s.adjustment = 'fixed' then public.normal_share(e.id, p_player) end as normal
      from public.match_participants mp
      join public.matches m on m.id = mp.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
      join public.expenses e on e.match_id = m.id and e.adjustment_id is null
      join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.player_id = p_player
  )
  select match_id, team_id, team_name, match_date,
         coalesce('vs ' || nullif(btrim(opponent), ''), 'Match'), finalized_at,
         case when sum(amount_paise) = 0 then 'waived' else 'reduced' end,
         case when sum(amount_paise) = 0 then 0
              else coalesce(sum(greatest(normal - amount_paise, 0)) filter (where adjustment = 'fixed'), 0) end::bigint,
         coalesce(max(waive_reason) filter (where match_waived),
                  string_agg(distinct adjustment_reason, '; ') filter (where adjustment in ('waived', 'fixed')))
    from lines
   group by match_id, team_id, team_name, match_date, opponent, finalized_at
  having bool_or(match_waived) or bool_or(adjustment in ('waived', 'fixed'))
$$;

-- Delete a team: captain or admin, and only while nothing real has happened in it.
create or replace function public.delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_players uuid[]; v_name text; p uuid;
begin
  select name into v_name from public.teams where id = p_team;
  if v_name is null then raise exception 'Team not found'; end if;
  if not (public.is_admin() or public.is_captain(p_team)) then perform public.deny('Only the captain can delete the team'); end if;
  if exists (select 1 from public.matches where team_id = p_team and status = 'finalized')
     or exists (select 1 from public.payments where team_id = p_team)
     or exists (select 1 from public.money_transfers where team_id = p_team) then
    raise exception 'This team has finalized matches or payments, so it can''t be deleted. Settle up and close it instead';
  end if;
  select array_agg(player_id) into v_players from public.team_members where team_id = p_team;
  -- Children first (their audit entries reference the team), then the log, then the team.
  delete from public.expenses where team_id = p_team;
  delete from public.matches where team_id = p_team;
  delete from public.payments where team_id = p_team;
  delete from public.money_transfers where team_id = p_team;
  delete from public.team_members where team_id = p_team;
  delete from public.audit_log where team_id = p_team;
  delete from public.teams where id = p_team;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (null, public.me(), 'delete_team', 'teams', p_team, jsonb_build_object('name', v_name));
  foreach p in array coalesce(v_players, '{}') loop
    perform public.refresh_pay_grade(p);
  end loop;
end;
$$;

-- =============================================================================
-- Rounding goes to the captain (owner, 10 Dec 2026).
--
-- Each player on a normal share is now rounded DOWN to the rupee, and the rupee or two left over goes to the
-- captain (else the person who paid, else a fixed fallback). Before, shares were rounded to the NEAREST rupee,
-- so the captain could pay less than everyone else: ₹56 among 5 with one player reduced to ₹10 gave the
-- other three ₹12 each and the captain ₹10. Now: ₹11, ₹11, ₹11 and the captain ₹13.
--
-- compute_split must stay identical to allocate() in shared/money/split.ts (supabase/tests/split_parity.mjs).
-- Finalized matches keep their amounts; draft matches are re-split once, below.
-- =============================================================================

create or replace function public.compute_split(p_amount bigint, p_sharers jsonb, p_absorbers uuid[])
returns table (player_id uuid, amount_paise bigint)
language plpgsql immutable set search_path = public as $$
declare
  v_fixed bigint;
  v_n     bigint;
  v_rem   bigint;
  v_per   bigint := 0;
  v_diff  bigint := 0;
  v_abs   text;
begin
  if (select count(*) from jsonb_array_elements(p_sharers) x where x ->> 'mode' = 'fixed'
        and coalesce((x ->> 'fixed_paise')::bigint, -1) < 0) > 0 then
    raise exception 'A reduced fee must be zero or more';
  end if;
  select coalesce(sum((x ->> 'fixed_paise')::bigint) filter (where x ->> 'mode' = 'fixed'), 0),
         count(*) filter (where x ->> 'mode' = 'normal')
    into v_fixed, v_n
  from jsonb_array_elements(p_sharers) x;

  v_rem := p_amount - v_fixed;
  if v_rem < 0 then raise exception 'The reduced fees add up to more than the bill'; end if;
  if v_n = 0 and v_rem > 0 then raise exception 'At least one player has to pay the rest of this bill'; end if;

  if v_n > 0 then
    -- Round down to the rupee per head (integer maths only); the absorber takes what's left (never negative).
    v_per := (v_rem / (v_n * 100)) * 100;
    v_diff := v_rem - v_per * v_n;

    select a::text into v_abs
    from unnest(p_absorbers) with ordinality as u(a, ord)
    where a is not null and exists (
      select 1 from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' and x ->> 'player_id' = a::text)
    order by ord limit 1;
    if v_abs is null then
      select x ->> 'player_id' into v_abs from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' order by (x ->> 'player_id') collate "C" limit 1;
    end if;
  end if;

  return query
    select (x ->> 'player_id')::uuid,
           case x ->> 'mode'
             when 'fixed'  then (x ->> 'fixed_paise')::bigint
             when 'waived' then 0::bigint
             else v_per + case when x ->> 'player_id' = v_abs then v_diff else 0 end
           end
    from jsonb_array_elements(p_sharers) x;
end;
$$;

-- Draft matches (bills not sent yet) pick up the new rounding now. Finalized matches keep their amounts.
do $$
declare v uuid;
begin
  for v in select id from public.matches where status = 'draft' loop
    perform public.resplit_match(v);
  end loop;
end $$;

-- =============================================================================
-- "Waive match fee" (owner, 10 Dec 2026).
--
-- A player waived for the whole match no longer has his Some players / One player costs (food, drinks, someone's
-- extra) waived: the match waiver covers only Everyone costs (ground, balls, umpire), including Everyone costs
-- added later. Inside a cost the captain can still reduce his fee or charge him anyway.
-- Finalized matches keep their amounts; draft matches are re-split once, below.
-- =============================================================================

create or replace function public.resplit_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e           record;
  v_sharers   jsonb;
begin
  select ex.id, ex.match_id, ex.amount_paise, ex.paid_by, ex.split_type, t.captain_id
    into e
  from public.expenses ex join public.teams t on t.id = ex.team_id
  where ex.id = p_expense;
  if e.id is null then raise exception 'Expense not found'; end if;

  if e.split_type = 'all' then
    -- "Everyone" means everyone currently marked as playing.
    delete from public.expense_shares s
     where s.expense_id = p_expense
       and not exists (select 1 from public.match_participants mp
                       where mp.match_id = e.match_id and mp.player_id = s.player_id);
    insert into public.expense_shares (expense_id, player_id)
    select p_expense, mp.player_id from public.match_participants mp where mp.match_id = e.match_id
    on conflict do nothing;
  end if;

  select jsonb_agg(jsonb_build_object(
           'player_id', s.player_id,
           'mode', case
             when s.adjustment = 'fixed'  then 'fixed'
             when s.adjustment = 'waived' then 'waived'
             -- A match waiver ("Waive match fee") covers only Everyone costs (owner, 10 Dec 2026).
             when s.adjustment = 'none' and mp.waived and e.split_type = 'all' then 'waived'
             else 'normal' end,
           'fixed_paise', s.fixed_paise))
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.captain_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

do $$
declare v uuid;
begin
  for v in select id from public.matches where status = 'draft' loop
    perform public.resplit_match(v);
  end loop;
end $$;

-- =============================================================================
-- One player costs: the payer can't be the player (owner, 10 Dec 2026).
--
-- A player who buys his own drink adds the same amount to his share and to his credit: it cancels out and only
-- confuses the match page. Such a cost isn't a match cost, so save_expense refuses it. Costs already saved stay.
-- =============================================================================

create or replace function public.save_expense(
  p_expense uuid, p_match uuid, p_amount_paise bigint, p_category public.expense_category,
  p_description text, p_paid_by uuid, p_split_type public.split_type, p_sharers jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_team  uuid := public.assert_manager_of_match(p_match);
  v_id    uuid := p_expense;
  v_count int;
  v_parts int;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be more than zero'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and player_id = p_paid_by) then
    raise exception 'The person who paid must be in the team';
  end if;

  create temp table if not exists _sharers (
    player_id uuid, adjustment public.share_adjustment, fixed_paise bigint, reason text
  ) on commit drop;
  delete from _sharers where true;
  insert into _sharers
    select (x ->> 'player_id')::uuid,
           coalesce(nullif(x ->> 'adjustment', ''), 'none')::public.share_adjustment,
           (x ->> 'fixed_paise')::bigint,
           nullif(btrim(x ->> 'reason'), '')
    from jsonb_array_elements(coalesce(p_sharers, '[]'::jsonb)) as x;

  select count(*), count(distinct player_id) into v_count, v_parts from _sharers;
  if v_count <> v_parts then raise exception 'A player appears twice in this expense'; end if;
  if exists (select 1 from _sharers s where not exists (
    select 1 from public.match_participants where match_id = p_match and player_id = s.player_id)) then
    raise exception 'Only players marked as playing can share an expense';
  end if;
  if p_split_type <> 'all' and v_count = 0 then raise exception 'Pick at least one player for this expense'; end if;
  if p_split_type = 'single' and v_count <> 1 then
    raise exception 'A single-player expense needs exactly one player';
  end if;
  -- A player paying for himself: nothing to split (owner, 10 Dec 2026).
  if p_split_type = 'single' and exists (select 1 from _sharers where player_id = p_paid_by) then
    raise exception 'They paid for their own cost, so there is nothing to split. No need to add it';
  end if;
  if exists (select 1 from _sharers where adjustment = 'fixed' and (fixed_paise is null or fixed_paise < 0)) then
    raise exception 'A reduced fee must be zero or more';
  end if;

  if v_id is null then
    insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by)
    values (p_match, v_team, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type, public.me())
    returning id into v_id;
  else
    update public.expenses
       set amount_paise = p_amount_paise, category = p_category, description = nullif(btrim(p_description), ''),
           paid_by = p_paid_by, split_type = p_split_type, updated_at = now()
     where id = v_id and match_id = p_match;
    if not found then raise exception 'Expense not found in this match'; end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, player_id, adjustment, fixed_paise, adjustment_reason)
  select v_id, player_id, adjustment,
         case when adjustment = 'fixed' then fixed_paise end,
         case when adjustment <> 'none' then reason end
  from _sharers;
  perform public.resplit_expense(v_id);
  update public.matches set updated_at = now() where id = p_match;

  -- Log reductions and waivers with the reason, so everyone can see who changed what.
  if exists (select 1 from _sharers where adjustment <> 'none') then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    select v_team, public.me(), 'adjust_shares', 'expenses', v_id,
           jsonb_agg(jsonb_build_object('player_id', player_id, 'adjustment', adjustment,
                                        'fixed_paise', fixed_paise, 'reason', reason))
    from _sharers where adjustment <> 'none';
  end if;
  return v_id;
end;
$$;

-- =============================================================================
-- "The team owes you" on the bell (owner, 10 Dec 2026).
--
-- When a match is finalized, a player who paid more upfront than his share gets a bell item saying how much the team
-- owes him and who pays him back (the collector: the treasurer, else the captain). Not for the collector himself.
-- New notification kind 'owed_back'. Links to the team page.
-- =============================================================================

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back'));

create or replace function public.notify_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_label text; r record; v_collector uuid; v_collector_name text;
begin
  if not (old.status = 'draft' and new.status = 'finalized') then return null; end if;
  v_label := public.notif_match_label(new.id);
  for r in
    select mp.player_id, mp.waived, public.notif_text(mp.waive_reason) as waive_reason,
           coalesce(sum(s.amount_paise), 0)::bigint as share,
           bool_or(s.adjustment = 'fixed') as reduced,
           bool_or(s.adjustment = 'waived') as cost_waived,
           public.notif_text(string_agg(distinct s.adjustment_reason, '; ')
                               filter (where s.adjustment in ('waived', 'fixed'))) as cost_reason
      from public.match_participants mp
      left join public.expenses e on e.match_id = mp.match_id
      left join public.expense_shares s on s.expense_id = e.id and s.player_id = mp.player_id
     where mp.match_id = new.id
     group by mp.player_id, mp.waived, mp.waive_reason
  loop
    if r.share > 0 then
      perform public.notify(r.player_id, 'match_finalized', 'Match costs are in',
        v_label || ': your share is ' || public.notif_rupees(r.share) || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
    if r.waived or r.reduced or r.cost_waived then
      perform public.notify(r.player_id, 'fee_waived',
        case when r.waived then 'Your fee was waived' when r.reduced then 'Your fee was reduced' else 'A cost was waived for you' end,
        v_label || coalesce('. Reason: ' || case when r.waived then r.waive_reason else r.cost_reason end, '') || '.',
        '/matches/' || new.id, new.team_id, new.id);
    end if;
  end loop;
  -- Owed back (owner, 10 Dec 2026): whoever paid more upfront than his share is told who pays him back.
  -- Not the collector himself: he holds the team's money.
  select t.collector, split_part(p.full_name, ' ', 1) into v_collector, v_collector_name
    from (select coalesce(tt.treasurer_id, tt.captain_id) as collector from public.teams tt where tt.id = new.team_id) t
    left join public.profiles p on p.id = t.collector;
  for r in
    select e.paid_by as player_id, sum(e.amount_paise)::bigint as upfront,
           coalesce((select sum(s.amount_paise) from public.expense_shares s join public.expenses x on x.id = s.expense_id
                      where x.match_id = new.id and x.adjustment_id is null and s.player_id = e.paid_by), 0)::bigint as share
      from public.expenses e
     where e.match_id = new.id and e.adjustment_id is null
     group by e.paid_by
  loop
    if r.upfront > r.share and r.player_id is distinct from v_collector then
      perform public.notify(r.player_id, 'owed_back', 'The team owes you ' || public.notif_rupees(r.upfront - r.share),
        v_label || ': you paid ' || public.notif_rupees(r.upfront) || ' upfront and your share is ' || public.notif_rupees(r.share)
          || '. ' || coalesce(v_collector_name, 'The collector') || ' collects the team''s money and will pay you back once the others have paid.',
        '/teams/' || new.team_id, new.team_id, new.id);
    end if;
  end loop;
  return null;
end;
$$;

-- =============================================================================
-- 11 Dec 2026 (owner):
--  1. Admin switch "advance_open" (Admin → App switches): may a player pay more than he
--     owes (kept as credit for his next matches)? OFF by default. While off, the database
--     refuses a captain's recorded payment, or a player's "I've paid", that is more than the
--     player owes right now (money already In Review counts as paid). Pay-backs, refunds
--     and credits players already have are not affected.
--  2. Paying a player back by UPI (record_payment, money out): the screenshot is required,
--     because it is sent to the player on WhatsApp. Cash needs none.
--  3. recorded_payment_message_data(): what the WhatsApp message after a recorded payment
--     needs, including which matches the money cleared (oldest unpaid match first, the same
--     rule as everywhere else).
--  4. message_log: the three new WhatsApp templates.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. The switch
alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open'));
insert into public.app_settings (key, on_value) values ('advance_open', false) on conflict (key) do nothing;

-- Is paying in advance allowed? (A missing row counts as off.) Anyone signed in may ask.
create function public.advance_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'advance_open'), false)
$$;
revoke execute on function public.advance_allowed() from public, anon;
grant execute on function public.advance_allowed() to authenticated;

-- The guard, used by record_payment (money in) and claim_payment. While the switch is off,
-- the amount may not be more than what the player owes now, less what's already In Review.
-- Locks the player's team row so two payments at once can't both slip past it.
create function public.check_advance(p_team uuid, p_player uuid, p_amount bigint, p_own boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bal bigint;
  v_pending bigint;
  v_left bigint;
  v_first text;
begin
  if public.advance_allowed() then return; end if;
  perform 1 from public.team_members where team_id = p_team and player_id = p_player for update;
  select greatest(0, b.balance_paise), b.pending_claims_paise into v_bal, v_pending
    from public.balances_for(p_team, p_player) b;
  v_bal := coalesce(v_bal, 0);
  v_pending := coalesce(v_pending, 0);
  v_left := greatest(0, v_bal - v_pending);
  if p_amount <= v_left then return; end if;
  if p_own then
    if v_left = 0 and v_pending > 0 then
      raise exception 'What you owe is already In Review, and paying in advance is switched off';
    elsif v_left = 0 then
      raise exception 'You don''t owe anything right now, and paying in advance is switched off';
    end if;
    raise exception 'You owe % right now. Paying in advance is switched off, so pay % or less',
      public.notif_rupees(v_left), public.notif_rupees(v_left);
  end if;
  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'This player') into v_first
    from public.profiles where id = p_player;
  if v_left = 0 and v_pending > 0 then
    raise exception '% has already sent what they owe and it''s In Review. Approve that payment instead. Advance payments are switched off', v_first;
  elsif v_left = 0 then
    raise exception '% doesn''t owe anything right now. Advance payments are switched off', v_first;
  end if;
  raise exception '% owes %. Advance payments are switched off, so record % or less',
    v_first, public.notif_rupees(v_left), public.notif_rupees(v_left);
end;
$$;
-- Internal: only the payment functions call it.
revoke execute on function public.check_advance(uuid, uuid, bigint, boolean) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Record a payment / Pay players back: the advance guard (money in) and the required
--    screenshot for a UPI pay-back (money out). Otherwise as 20261205110000.
create or replace function public.record_payment(
  p_team uuid, p_player uuid, p_amount_paise bigint, p_direction public.payment_direction,
  p_method public.payment_method, p_paid_at timestamptz, p_note text default null, p_proof text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me();
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  if p_method <> 'upi' then v_proof := null; end if;
  if p_direction = 'out' and p_method = 'upi' and v_proof is null then
    raise exception 'Add the screenshot of the UPI payment you sent';
  end if;
  if p_direction = 'in' then perform public.check_advance(p_team, p_player, p_amount_paise, false); end if;
  if v_proof is not null then v_hash := public.take_payment_proof_for(v_proof, p_team, p_player, v_me); end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by,
     proof_path, proof_hash, proof_added_at)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me,
     v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$$;

-- The player's "I've paid": the advance guard. Otherwise as 20261205100000.
create or replace function public.claim_payment(p_team uuid, p_amount_paise bigint, p_method public.payment_method, p_app text,
                                                p_utr text, p_proof text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me_to_pay();
  v_utr text := nullif(regexp_replace(coalesce(p_utr, ''), '\s', '', 'g'), '');
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
begin
  if not public.is_member(p_team) then perform public.deny('You are not in this team'); end if;
  if v_me = (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team) then
    raise exception 'You collect this team''s money, so there''s nobody to pay';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Enter the amount you paid';
  end if;
  perform public.check_advance(p_team, v_me, p_amount_paise, true);
  if p_method = 'upi' then
    if p_app is null or p_app not in ('gpay', 'phonepe', 'paytm', 'cred', 'bhim', 'other_upi') then
      raise exception 'Pick the app you paid with';
    end if;
    if v_utr is not null and v_utr !~ '^[0-9]{12}$' then
      raise exception 'The UPI reference (UTR) is the 12-digit number in your payment app';
    end if;
    if v_proof is null and v_utr is null then
      raise exception 'Add your payment screenshot, or the UTR if you can''t';
    end if;
    if v_utr is not null and exists (select 1 from public.payments where upper(utr) = upper(v_utr) and status <> 'rejected') then
      raise exception 'This UPI reference has already been used';
    end if;
    if v_proof is not null then v_hash := public.take_payment_proof(v_proof, p_team, v_me); end if;
  elsif p_method = 'cash' then
    v_utr := null;
    p_app := null;
    v_proof := null;
  else
    raise exception 'Pay by UPI or cash';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, pay_app, utr, status, paid_at, created_by, claimed_by_player, handled_by,
     pay_ref, proof_path, proof_hash, proof_added_at)
  values (p_team, v_me, p_amount_paise, 'in', p_method, p_app, v_utr, 'claimed', now(), v_me, true,
          (select coalesce(treasurer_id, captain_id) from public.teams where id = p_team),
          case when p_method = 'upi' then public.pay_ref_for(p_team, v_me) end,
          v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  return v_id;
exception
  when unique_violation then raise exception 'This UPI reference has already been used';
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. What the WhatsApp message after a recorded payment needs. Only for the captain or
--    treasurer who recorded it, within 10 minutes; empty for anything else (a player's own
--    claim, a write-off, a deleted player). For money in: what's left to pay and the matches
--    this money cleared (the same oldest-match-first rule as match_allocation). For money
--    out: what the team still owes the player, and the screenshot's file name.
create function public.recorded_payment_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, recorder_name text, team_name text,
               direction text, method text, amount_paise bigint, left_paise bigint, owed_back_paise bigint,
               proof_path text, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  w public.payments;
  v_owed bigint;
  v_bal bigint;
  v_pending bigint;
  v_after bigint;
  v_before bigint;
begin
  select * into w from public.payments where id = p_payment;
  if not found or w.created_by is distinct from public.me() or not public.is_manager(w.team_id) then
    perform public.deny('Only the captain or treasurer who recorded it can do this');
  end if;
  if w.status <> 'confirmed' or w.claimed_by_player or w.method not in ('upi', 'cash')
     or w.created_at < now() - interval '10 minutes' then
    return;
  end if;
  select coalesce(b.owed_paise, 0), coalesce(b.balance_paise, 0), coalesce(b.pending_claims_paise, 0)
    into v_owed, v_bal, v_pending
    from public.balances_for(w.team_id, w.player_id) b;
  -- How much of his match shares is covered, now and just before this payment.
  v_after := v_owed - greatest(0, v_bal);
  v_before := v_owed - greatest(0, v_bal + w.amount_paise);
  return query
    with shares as (
      select m.id as mid, m.match_date, m.created_at, m.opponent, sum(s.amount_paise)::bigint as amt
      from public.matches m
      join public.expenses e on e.match_id = m.id
      join public.expense_shares s on s.expense_id = e.id
      where m.team_id = w.team_id and m.status = 'finalized' and s.player_id = w.player_id
      group by 1, 2, 3, 4
      having sum(s.amount_paise) > 0
    ),
    run as (
      select sh.*, sum(sh.amt) over (order by sh.match_date, sh.created_at, sh.mid
                                     rows between unbounded preceding and current row) as upto
      from shares sh
    )
    select w.player_id, w.team_id, p.phone,
           split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1),
           t.name, w.direction::text, w.method::text, w.amount_paise,
           greatest(0, v_bal - v_pending)::bigint,
           greatest(0, -v_bal)::bigint,
           case when w.proof_deleted_at is null then w.proof_path end,
           case when w.direction = 'in' then coalesce(
             (select jsonb_agg(jsonb_build_object('match_date', r.match_date, 'opponent', r.opponent)
                               order by r.match_date, r.created_at, r.mid)
                from run r where r.upto - r.amt < v_after and r.upto > v_before),
             '[]'::jsonb) else '[]'::jsonb end
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and p.deleted_at is null;
end;
$$;
revoke execute on function public.recorded_payment_message_data(uuid) from public, anon;
grant execute on function public.recorded_payment_message_data(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. The new WhatsApp templates in the message log.
alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot'));

-- =============================================================================
-- 11 Dec 2026 (owner): a player who paid a cost upfront showed a wrong "paid on" date for that match
-- (Ammy paid ₹40 for the ground, his share was ₹10; the match said "Paid 6 December · Cash", a
-- payment that was really for an older match).
--
-- Why: when the dates were worked out, money that wasn't a payment (his upfront) was counted
-- against his OLDEST match, which pushed his real payments one match later. What's right: what a
-- player paid upfront in a match covers his own share in that same match first. Only what's left
-- of his shares is matched with his payments, oldest match first, as before.
--
-- Two helpers carry the rule; every place that names "which match a payment paid for" uses them:
-- the match's Who owes what (dates, how paid, screenshots), the match PDF, "Your payments", the
-- Pay screen's note, and when Reverse freezes. What anyone owes, and match_allocation's
-- Paid / Part paid, don't change: only which payment is named for which match.
-- =============================================================================

-- A player's shares per finalized match, less what he paid upfront in that same match (only
-- what's still to be covered by payments or other credits; matches fully covered drop out).
create function public.player_match_dues(p_team uuid, p_player uuid)
returns table (mid uuid, opponent text, match_date date, created_at timestamptz, fin timestamptz, amt bigint)
language sql stable security definer set search_path = public as $$
  with sh as (
    select e.match_id, sum(s.amount_paise)::bigint as amt
      from public.expenses e join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
     group by 1
  ),
  up as (
    select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = p_player group by 1
  )
  select m.id, m.opponent::text, m.match_date, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at),
         (sh.amt - least(sh.amt, coalesce(up.amt, 0)))::bigint
    from sh
    join public.matches m on m.id = sh.match_id and m.team_id = p_team and m.status = 'finalized'
    left join up on up.match_id = m.id
   where sh.amt > 0 and sh.amt - least(sh.amt, coalesce(up.amt, 0)) > 0
$$;
revoke execute on function public.player_match_dues(uuid, uuid) from public, anon, authenticated;

-- How much of those shares is covered (by payments and other credits): everything covered,
-- less what his own upfront covered in the same matches.
create function public.player_covered_paise(p_team uuid, p_player uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select greatest(0,
    coalesce((select greatest(0, b.owed_paise - greatest(0, b.balance_paise)) from public.balances_for(p_team, p_player) b), 0)
    - coalesce((
        select sum(least(sh.amt, coalesce(up.amt, 0)))
          from (select e.match_id, sum(s.amount_paise)::bigint as amt
                  from public.expenses e join public.expense_shares s on s.expense_id = e.id and s.player_id = p_player
                  join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
                 group by 1) sh
          left join (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = p_player group by 1) up
            on up.match_id = sh.match_id
         where sh.amt > 0), 0))::bigint
$$;
revoke execute on function public.player_covered_paise(uuid, uuid) from public, anon, authenticated;

-- The match PDF's dates.
create or replace function public.match_payment_dates(p_team uuid, p_player uuid, p_match uuid) returns date[]
language sql stable security definer set search_path = public as $$
  with this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from public.player_match_dues(p_team, p_player) d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (select public.player_covered_paise(p_team, p_player) as total),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select coalesce(array_agg(distinct (pays.ts at time zone 'Asia/Kolkata')::date order by (pays.ts at time zone 'Asia/Kolkata')::date), '{}')
  from pays, slot, other
  -- this payment's slice of money overlaps this match's slice of dues
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;

-- Who owes what: the payments that went to this match, with how each was paid.
create or replace function public.match_payments_for(p_team uuid, p_player uuid, p_match uuid)
returns table (ts timestamptz, method text, pay_app text)
language sql stable security definer set search_path = public as $$
  with this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from public.player_match_dues(p_team, p_player) d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select coalesce(p.confirmed_at, p.paid_at) as ts, p.amount_paise, p.method::text as method, p.pay_app,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (select public.player_covered_paise(p_team, p_player) as total),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select pays.ts, pays.method, pays.pay_app
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
  order by pays.ts
$$;

-- The match screen's screenshots: the payments that went to this match.
create or replace function public.match_payment_ids_for(p_team uuid, p_player uuid, p_match uuid)
returns table (payment_id uuid, has_proof boolean)
language sql stable security definer set search_path = public as $$
  with this as (
    select d.amt, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as upto, d.mid
    from public.player_match_dues(p_team, p_player) d
  ),
  slot as (select upto - amt as lo, upto as hi from this where mid = p_match),
  pays as (
    select p.id, p.amount_paise, p.proof_path is not null and p.proof_deleted_at is null as has_proof,
           sum(p.amount_paise) over (order by coalesce(p.confirmed_at, p.paid_at), p.id) as cum
    from public.payments p
    where p.team_id = p_team and p.player_id = p_player and p.direction = 'in'
      and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  covered as (select public.player_covered_paise(p_team, p_player) as total),
  other as (
    select greatest(0, (select total from covered) - coalesce((select sum(amount_paise) from pays), 0)) as amt
  )
  select pays.id, pays.has_proof
  from pays, slot, other
  where other.amt + pays.cum - pays.amount_paise < slot.hi
    and other.amt + pays.cum > slot.lo
    and other.amt + pays.cum - pays.amount_paise < (select total from covered)
$$;

-- "Your payments": which match(es) each of my payments paid for.
create or replace function public.my_payment_matches(p_team uuid default null)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_team uuid;
begin
  if v_me is null then return; end if;
  for v_team in
    select distinct p.team_id from public.payments p
     where p.player_id = v_me and (p_team is null or p.team_id = p_team)
  loop
    return query
    with slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v_team, v_me) d
    ),
    covered as (select public.player_covered_paise(v_team, v_me) as total),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v_team and p.player_id = v_me and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (
      select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum
        from mine
    ),
    base as (
      select greatest(0, coalesce((select total from covered), 0)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date)
                     order by slots.match_date desc)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;
  end loop;
end;
$$;

-- The Pay screen's note: the matches I still owe for, with what's left on each.
create or replace function public.my_open_matches(p_team uuid)
returns table (opponent text, match_date date, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  return query
  with slots as (
    select d.opponent, d.match_date, d.created_at, d.mid,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
      from public.player_match_dues(p_team, v_me) d
  ),
  covered as (select public.player_covered_paise(p_team, v_me) as total),
  mine as (
    select p.amount_paise, p.status
      from public.payments p
     where p.team_id = p_team and p.player_id = v_me and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
  ),
  done as (
    select greatest(0, coalesce((select total from covered), 0)
                       - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0))
           + coalesce((select sum(amount_paise) from mine), 0) as upto
  )
  select slots.opponent::text, slots.match_date, (slots.hi - greatest(slots.lo, done.upto))::bigint
    from slots cross join done
   where slots.hi > done.upto
   order by slots.match_date, slots.created_at, slots.mid;
end;
$$;

-- When Reverse freezes for one payment: which matches it paid for, by the same rule.
create or replace function public.payment_reverse_until(p_payment uuid) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare
  v        public.payments;
  v_at     timestamptz;
  v_total  bigint;
  v_all    bigint;
  v_before bigint;
  v_lo     bigint;
  v_hi     bigint;
  v_base   timestamptz;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.status <> 'confirmed' or v.method = 'write_off' then return null; end if;
  v_at := coalesce(v.confirmed_at, v.paid_at);

  if v.direction = 'in' and v.method in ('upi', 'cash') then
    v_total := public.player_covered_paise(v.team_id, v.player_id);
    select coalesce(sum(p.amount_paise), 0) into v_all
      from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status = 'confirmed';
    select coalesce(sum(p.amount_paise), 0) into v_before
      from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
       and (coalesce(p.confirmed_at, p.paid_at), p.id) < (v_at, v.id);
    v_lo := greatest(0, coalesce(v_total, 0) - v_all) + v_before;
    v_hi := v_lo + v.amount_paise;

    with slots as (
      select d.fin, sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v.team_id, v.player_id) d
    )
    select max(fin) into v_base from slots
     where slots.lo < v_hi and slots.hi > v_lo and v_lo < coalesce(v_total, 0);
  end if;

  return greatest(coalesce(v_base, v_at) + interval '21 days', v_at + interval '7 days');
end;
$$;

-- =============================================================================
-- 11 Dec 2026 (owner):
--  1. match_allocation: what a player paid upfront in a match covers his own share in that
--     match first (as 20261211120000 does for payment dates); the rest of what's covered goes
--     oldest match first, as before. Totals don't change, only which match is paid.
--  2. team_owed_back_by_match(): what the team owes each player, per match (the Dues filter and
--     the "Pay players back" card). Per match: what he paid upfront less his share there; what
--     has been paid back (or used up) comes off the oldest match first. Money owed that isn't
--     from any match (paid in advance) comes back with no match.
--  3. match_owed_message_data(): the WhatsApp at finalizing for a player the team owes for this
--     match (template cricsplit_match_owed). Not the collector; only registered, current players
--     with WhatsApp, once per match.
-- =============================================================================

-- 1. Which match each player's money has paid.
create or replace function public.match_allocation(p_team uuid)
returns table (match_id uuid, player_id uuid, amt bigint, paid bigint, paid_review bigint)
language sql stable security definer set search_path = public as $$
  with shares as (
    select m.id as mid, m.match_date, m.created_at, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.matches m
    join public.expenses e on e.match_id = m.id
    join public.expense_shares s on s.expense_id = e.id
    where m.team_id = p_team and m.status = 'finalized'
    group by 1, 2, 3, 4
    having sum(s.amount_paise) > 0
  ),
  up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  own as (
    -- His own upfront in a match covers his share there first.
    select sh.*, least(sh.amt, coalesce(u.amt, 0)) as self
    from shares sh left join up u on u.mid = sh.mid and u.pid = sh.pid
  ),
  bal as (
    select b.player_id as pid,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise)) as covered,
           greatest(0, b.owed_paise - greatest(0, b.balance_paise - b.pending_claims_paise)) as covered_review
    from public.balances_for(p_team, null) b
  ),
  run as (
    select o.*, o.amt - o.self as eff,
           greatest(0, coalesce(b.covered, 0) - sum(o.self) over (partition by o.pid)) as cov,
           greatest(0, coalesce(b.covered_review, 0) - sum(o.self) over (partition by o.pid)) as cov_review,
           sum(o.amt - o.self) over (partition by o.pid order by o.match_date, o.created_at, o.mid
                                     rows between unbounded preceding and current row) as upto
    from own o left join bal b on b.pid = o.pid
  )
  select r.mid, r.pid, r.amt,
         (r.self + least(r.eff, greatest(0, r.cov - (r.upto - r.eff))))::bigint,
         (r.self + least(r.eff, greatest(0, r.cov_review - (r.upto - r.eff))))::bigint
  from run r
$$;
revoke execute on function public.match_allocation(uuid) from public, anon, authenticated;

-- 2. What the team owes each player, per match (captain, treasurer, admin).
create function public.team_owed_back_by_match(p_team uuid)
returns table (player_id uuid, match_id uuid, opponent text, match_date date, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_collector uuid;
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  with up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  sh as (
    select e.match_id as mid, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.expenses e join public.expense_shares s on s.expense_id = e.id
    join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  surplus as (
    select u.pid, u.mid, m.opponent::text as opponent, m.match_date, m.created_at,
           (u.amt - coalesce(s.amt, 0))::bigint as amt
    from up u join public.matches m on m.id = u.mid
    left join sh s on s.mid = u.mid and s.pid = u.pid
    where u.amt - coalesce(s.amt, 0) > 0
  ),
  owed as (
    select b.player_id as pid, greatest(0, -b.balance_paise)::bigint as now
    from public.balances_for(p_team, null) b
    where b.balance_paise < 0 and b.player_id is distinct from v_collector
  ),
  run as (
    select s.*, o.now,
           sum(s.amt) over (partition by s.pid) as total,
           sum(s.amt) over (partition by s.pid order by s.match_date, s.created_at, s.mid
                            rows between unbounded preceding and current row) as upto
    from surplus s join owed o on o.pid = s.pid
  )
  -- What's been settled (total - now) comes off the oldest match first.
  select r.pid, r.mid, r.opponent, r.match_date,
         least(r.amt, greatest(0, r.upto - greatest(0, r.total - r.now)))::bigint
  from run r
  where least(r.amt, greatest(0, r.upto - greatest(0, r.total - r.now))) > 0
  union all
  -- Owed beyond what any match explains (paid in advance): no match.
  select o.pid, null::uuid, null::text, null::date,
         (o.now - coalesce((select sum(s.amt) from surplus s where s.pid = o.pid), 0))::bigint
  from owed o
  where o.now > coalesce((select sum(s.amt) from surplus s where s.pid = o.pid), 0);
end;
$$;
revoke execute on function public.team_owed_back_by_match(uuid) from public, anon;
grant execute on function public.team_owed_back_by_match(uuid) to authenticated;

-- 3. The WhatsApp at finalizing for a player the team owes for this match.
create function public.match_owed_message_data(p_match uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, team_name text, opponent text,
               match_date date, upfront_paise bigint, share_paise bigint, owed_paise bigint, collector_name text)
language plpgsql stable security definer set search_path = public as $$
declare m public.matches; v_collector uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if not (public.is_manager(m.team_id) or public.is_admin()) then perform public.deny('Not allowed'); end if;
  if m.status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = m.team_id;
  return query
  with up as (
    select e.paid_by as pid, sum(e.amount_paise)::bigint as amt from public.expenses e where e.match_id = p_match group by 1
  ),
  sh as (
    select s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.expenses e join public.expense_shares s on s.expense_id = e.id where e.match_id = p_match group by 1
  )
  select pr.id, m.team_id, pr.phone, split_part(btrim(pr.full_name), ' ', 1), t.name, nullif(btrim(m.opponent), ''),
         m.match_date, u.amt, coalesce(s.amt, 0)::bigint,
         -- For this match, but never more than the team owes him overall.
         least(u.amt - coalesce(s.amt, 0), -b.balance_paise)::bigint,
         split_part(btrim(c.full_name), ' ', 1)
    from up u
    left join sh s on s.pid = u.pid
    join public.profiles pr on pr.id = u.pid
    join public.teams t on t.id = m.team_id
    join public.profiles c on c.id = v_collector
    cross join lateral public.balances_for(m.team_id, pr.id) b
   where pr.id <> v_collector
     and u.amt - coalesce(s.amt, 0) > 0
     and b.balance_paise < 0
     and pr.phone is not null and pr.deleted_at is null and pr.auth_user_id is not null
     and exists (select 1 from public.team_members tm where tm.team_id = m.team_id and tm.player_id = pr.id and tm.status = 'active')
     and not exists (select 1 from public.message_log l
                      where l.template = 'match_owed' and l.match_id = p_match and l.player_id = pr.id and l.status = 'sent');
end;
$$;
revoke execute on function public.match_owed_message_data(uuid) from public, anon;
grant execute on function public.match_owed_message_data(uuid) to authenticated;

alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot',
                      'match_owed'));

-- =============================================================================
-- 11 Dec 2026 (owner): the approved cricsplit_money_sent names the match(es) a pay-back is for
-- ("… paid you {{4}} by {{5}} as team owed you for {{6}}"). recorded_payment_message_data now also
-- lists, for money out, the matches this pay-back settles (what the team owed per match = upfront
-- less share there; paid back oldest match first). Otherwise as 20261211100000.
-- =============================================================================
create or replace function public.recorded_payment_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, recorder_name text, team_name text,
               direction text, method text, amount_paise bigint, left_paise bigint, owed_back_paise bigint,
               proof_path text, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  w public.payments;
  v_owed bigint;
  v_bal bigint;
  v_pending bigint;
  v_after bigint;
  v_before bigint;
begin
  select * into w from public.payments where id = p_payment;
  if not found or w.created_by is distinct from public.me() or not public.is_manager(w.team_id) then
    perform public.deny('Only the captain or treasurer who recorded it can do this');
  end if;
  if w.status <> 'confirmed' or w.claimed_by_player or w.method not in ('upi', 'cash')
     or w.created_at < now() - interval '10 minutes' then
    return;
  end if;
  select coalesce(b.owed_paise, 0), coalesce(b.balance_paise, 0), coalesce(b.pending_claims_paise, 0)
    into v_owed, v_bal, v_pending
    from public.balances_for(w.team_id, w.player_id) b;
  -- How much of his match shares is covered, now and just before this payment.
  v_after := v_owed - greatest(0, v_bal);
  v_before := v_owed - greatest(0, v_bal + w.amount_paise);
  return query
    with shares as (
      select m.id as mid, m.match_date, m.created_at, m.opponent, sum(s.amount_paise)::bigint as amt
      from public.matches m
      join public.expenses e on e.match_id = m.id
      join public.expense_shares s on s.expense_id = e.id
      where m.team_id = w.team_id and m.status = 'finalized' and s.player_id = w.player_id
      group by 1, 2, 3, 4
      having sum(s.amount_paise) > 0
    ),
    run as (
      select sh.*, sum(sh.amt) over (order by sh.match_date, sh.created_at, sh.mid
                                     rows between unbounded preceding and current row) as upto
      from shares sh
    )
    select w.player_id, w.team_id, p.phone,
           split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1),
           t.name, w.direction::text, w.method::text, w.amount_paise,
           greatest(0, v_bal - v_pending)::bigint,
           greatest(0, -v_bal)::bigint,
           case when w.proof_deleted_at is null then w.proof_path end,
           case when w.direction = 'in' then coalesce(
             (select jsonb_agg(jsonb_build_object('match_date', r.match_date, 'opponent', r.opponent)
                               order by r.match_date, r.created_at, r.mid)
                from run r where r.upto - r.amt < v_after and r.upto > v_before),
             '[]'::jsonb) else coalesce(
             -- Money out: the matches this pay-back settles. What the team owed per match (upfront less
             -- share there); everything paid back so far comes off the oldest match first.
             (select jsonb_agg(jsonb_build_object('match_date', x.match_date, 'opponent', x.opponent)
                               order by x.match_date, x.created_at, x.mid)
                from (select s.*, sum(s.amt) over (order by s.match_date, s.created_at, s.mid
                                                  rows between unbounded preceding and current row) as upto,
                             sum(s.amt) over () as total
                        from (select m.id as mid, m.match_date, m.created_at, m.opponent::text as opponent,
                                     (up.amt - coalesce(sh.amt, 0))::bigint as amt
                                from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
                                       where e.paid_by = w.player_id group by 1) up
                                join public.matches m on m.id = up.match_id and m.team_id = w.team_id and m.status = 'finalized'
                                left join (select e.match_id, sum(s2.amount_paise)::bigint as amt
                                             from public.expenses e join public.expense_shares s2 on s2.expense_id = e.id
                                            where s2.player_id = w.player_id group by 1) sh on sh.match_id = up.match_id
                               where up.amt - coalesce(sh.amt, 0) > 0) s) x
               where x.upto > greatest(0, x.total - greatest(0, -v_bal) - w.amount_paise)
                 and x.upto - x.amt < greatest(0, x.total - greatest(0, -v_bal))),
             '[]'::jsonb) end
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and p.deleted_at is null;
end;
$$;

-- =============================================================================
-- 11 Dec 2026 (owner): pay-backs follow the order the team came to owe the money, i.e. the order
-- matches were (first) finalized, not their match date. Found on Beta: Aman XI (dated 10 Dec) was
-- finalized after Old Tigers and Fiery Hunks (11 Dec), so its pay-back was named "Fiery Hunks".
-- Player dues keep the oldest-match-date-first rule. Replaces team_owed_back_by_match (W14) and
-- recorded_payment_message_data (20261211160000); otherwise unchanged.
-- =============================================================================

create or replace function public.team_owed_back_by_match(p_team uuid)
returns table (player_id uuid, match_id uuid, opponent text, match_date date, owed_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_collector uuid;
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  with up as (
    select e.match_id as mid, e.paid_by as pid, sum(e.amount_paise)::bigint as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  sh as (
    select e.match_id as mid, s.player_id as pid, sum(s.amount_paise)::bigint as amt
    from public.expenses e join public.expense_shares s on s.expense_id = e.id
    join public.matches m on m.id = e.match_id and m.team_id = p_team and m.status = 'finalized'
    group by 1, 2
  ),
  surplus as (
    select u.pid, u.mid, m.opponent::text as opponent, m.match_date,
           coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin, m.created_at,
           (u.amt - coalesce(s.amt, 0))::bigint as amt
    from up u join public.matches m on m.id = u.mid
    left join sh s on s.mid = u.mid and s.pid = u.pid
    where u.amt - coalesce(s.amt, 0) > 0
  ),
  owed as (
    select b.player_id as pid, greatest(0, -b.balance_paise)::bigint as now
    from public.balances_for(p_team, null) b
    where b.balance_paise < 0 and b.player_id is distinct from v_collector
  ),
  run as (
    select s.*, o.now,
           sum(s.amt) over (partition by s.pid) as total,
           sum(s.amt) over (partition by s.pid order by s.fin, s.created_at, s.mid
                            rows between unbounded preceding and current row) as upto
    from surplus s join owed o on o.pid = s.pid
  )
  -- What's been settled (total - now) comes off the match finalized first.
  select r.pid, r.mid, r.opponent, r.match_date,
         least(r.amt, greatest(0, r.upto - greatest(0, r.total - r.now)))::bigint
  from run r
  where least(r.amt, greatest(0, r.upto - greatest(0, r.total - r.now))) > 0
  union all
  -- Owed beyond what any match explains (paid in advance): no match.
  select o.pid, null::uuid, null::text, null::date,
         (o.now - coalesce((select sum(s.amt) from surplus s where s.pid = o.pid), 0))::bigint
  from owed o
  where o.now > coalesce((select sum(s.amt) from surplus s where s.pid = o.pid), 0);
end;
$$;

create or replace function public.recorded_payment_message_data(p_payment uuid)
returns table (player_id uuid, team_id uuid, phone text, first_name text, recorder_name text, team_name text,
               direction text, method text, amount_paise bigint, left_paise bigint, owed_back_paise bigint,
               proof_path text, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  w public.payments;
  v_owed bigint;
  v_bal bigint;
  v_pending bigint;
  v_after bigint;
  v_before bigint;
begin
  select * into w from public.payments where id = p_payment;
  if not found or w.created_by is distinct from public.me() or not public.is_manager(w.team_id) then
    perform public.deny('Only the captain or treasurer who recorded it can do this');
  end if;
  if w.status <> 'confirmed' or w.claimed_by_player or w.method not in ('upi', 'cash')
     or w.created_at < now() - interval '10 minutes' then
    return;
  end if;
  select coalesce(b.owed_paise, 0), coalesce(b.balance_paise, 0), coalesce(b.pending_claims_paise, 0)
    into v_owed, v_bal, v_pending
    from public.balances_for(w.team_id, w.player_id) b;
  -- How much of his match shares is covered, now and just before this payment.
  v_after := v_owed - greatest(0, v_bal);
  v_before := v_owed - greatest(0, v_bal + w.amount_paise);
  return query
    with shares as (
      select m.id as mid, m.match_date, m.created_at, m.opponent, sum(s.amount_paise)::bigint as amt
      from public.matches m
      join public.expenses e on e.match_id = m.id
      join public.expense_shares s on s.expense_id = e.id
      where m.team_id = w.team_id and m.status = 'finalized' and s.player_id = w.player_id
      group by 1, 2, 3, 4
      having sum(s.amount_paise) > 0
    ),
    run as (
      select sh.*, sum(sh.amt) over (order by sh.match_date, sh.created_at, sh.mid
                                     rows between unbounded preceding and current row) as upto
      from shares sh
    )
    select w.player_id, w.team_id, p.phone,
           split_part(btrim(p.full_name), ' ', 1),
           split_part(btrim((select full_name from public.profiles where id = public.me())), ' ', 1),
           t.name, w.direction::text, w.method::text, w.amount_paise,
           greatest(0, v_bal - v_pending)::bigint,
           greatest(0, -v_bal)::bigint,
           case when w.proof_deleted_at is null then w.proof_path end,
           case when w.direction = 'in' then coalesce(
             (select jsonb_agg(jsonb_build_object('match_date', r.match_date, 'opponent', r.opponent)
                               order by r.match_date, r.created_at, r.mid)
                from run r where r.upto - r.amt < v_after and r.upto > v_before),
             '[]'::jsonb) else coalesce(
             -- Money out: the matches this pay-back settles. What the team owed per match (upfront less
             -- share there); everything paid back so far comes off the match finalized first.
             (select jsonb_agg(jsonb_build_object('match_date', x.match_date, 'opponent', x.opponent)
                               order by x.fin, x.created_at, x.mid)
                from (select s.*, sum(s.amt) over (order by s.fin, s.created_at, s.mid
                                                  rows between unbounded preceding and current row) as upto,
                             sum(s.amt) over () as total
                        from (select m.id as mid, m.match_date, m.created_at, m.opponent::text as opponent,
                                     coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
                                     (up.amt - coalesce(sh.amt, 0))::bigint as amt
                                from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
                                       where e.paid_by = w.player_id group by 1) up
                                join public.matches m on m.id = up.match_id and m.team_id = w.team_id and m.status = 'finalized'
                                left join (select e.match_id, sum(s2.amount_paise)::bigint as amt
                                             from public.expenses e join public.expense_shares s2 on s2.expense_id = e.id
                                            where s2.player_id = w.player_id group by 1) sh on sh.match_id = up.match_id
                               where up.amt - coalesce(sh.amt, 0) > 0) s) x
               where x.upto > greatest(0, x.total - greatest(0, -v_bal) - w.amount_paise)
                 and x.upto - x.amt < greatest(0, x.total - greatest(0, -v_bal))),
             '[]'::jsonb) end
    from public.profiles p join public.teams t on t.id = w.team_id
    where p.id = w.player_id and p.deleted_at is null;
end;
$$;

-- =============================================================================
-- 11 Dec 2026 (owner): Payments → History names the match(es) each payment was for.
-- team_payment_matches(): for one team, each approved payment's matches (captain, treasurer, admin).
--  * Money in: the same rule as "Your payments" (my_payment_matches): upfront covers its own match
--    first; other credits count first, then approved payments in the order they were approved,
--    oldest match date first. A payment past every match he owes for has no match.
--  * A pay-back: what the team owed him per match (upfront less share there), in the order the
--    matches were first finalized (20261211180000); what was settled other than by pay-backs counts
--    first, then pay-backs in time order.
-- =============================================================================

create function public.team_payment_matches(p_team uuid)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_player uuid;
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  for v_player in
    select distinct p.player_id from public.payments p
     where p.team_id = p_team and p.status = 'confirmed' and p.method in ('upi', 'cash')
  loop
    -- Money in.
    return query
    with slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(p_team, v_player) d
    ),
    mine as (
      select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts
        from public.payments p
       where p.team_id = p_team and p.player_id = v_player and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status = 'confirmed'
    ),
    pays as (select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.ts, mine.id) as cum from mine),
    base as (
      select greatest(0, public.player_covered_paise(p_team, v_player) - coalesce((select sum(amount_paise) from mine), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date) order by slots.match_date)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;

    -- Pay-backs.
    return query
    with surplus as (
      select m.id as mid, m.opponent::text as opponent, m.match_date, m.created_at,
             coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
             (up.amt - coalesce(sh.amt, 0))::bigint as amt
        from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
               where e.paid_by = v_player group by 1) up
        join public.matches m on m.id = up.match_id and m.team_id = p_team and m.status = 'finalized'
        left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                     from public.expenses e join public.expense_shares s on s.expense_id = e.id
                    where s.player_id = v_player group by 1) sh on sh.match_id = up.match_id
       where up.amt - coalesce(sh.amt, 0) > 0
    ),
    slots as (
      select s.opponent, s.match_date,
             sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
             sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
        from surplus s
    ),
    outs as (
      select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts
        from public.payments p
       where p.team_id = p_team and p.player_id = v_player and p.direction = 'out'
         and p.method in ('upi', 'cash') and p.status = 'confirmed'
    ),
    paid as (select outs.id, outs.amount_paise, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
    base as (
      -- Settled so far (all the team owed him, less what it owes now), less the pay-backs: counted first.
      select greatest(0, coalesce((select sum(amt) from surplus), 0)
                         - greatest(0, -coalesce((select b.balance_paise from public.balances_for(p_team, v_player) b), 0))
                         - coalesce((select sum(amount_paise) from outs), 0)) as other
    )
    select paid.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date) order by slots.lo)
      from paid cross join base
      join slots on slots.lo < base.other + paid.cum and slots.hi > base.other + paid.cum - paid.amount_paise
     group by paid.id;
  end loop;
end;
$$;
revoke execute on function public.team_payment_matches(uuid) from public, anon;
grant execute on function public.team_payment_matches(uuid) to authenticated;

-- =============================================================================
-- 11 Dec 2026 (owner): admin switch "Captains can reverse payments" (reverse_open), OFF by default.
-- While off, the database refuses a captain's or treasurer's reverse of an approved payment (so the
-- phone app, which still shows Reverse until 0.5.3, is covered too). The admin can always reverse.
-- "Not received" on a payment still In Review, and Undo, are unchanged. Reverse is meant to come
-- back later in a Pro version.
-- =============================================================================

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open', 'reverse_open'));
insert into public.app_settings (key, on_value) values ('reverse_open', false) on conflict (key) do nothing;

-- Is reversing allowed for captains and treasurers? (A missing row counts as off.)
create function public.reverse_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'reverse_open'), false)
$$;
revoke execute on function public.reverse_allowed() from public, anon;
grant execute on function public.reverse_allowed() to authenticated;

-- As 20261125100000, plus the switch.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off' and not public.is_admin() and not public.reverse_allowed() then
    raise exception 'Reversing payments is switched off. Contact the CricSplit admin if something''s wrong';
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off'
     and now() >= public.payment_reverse_until(p_payment)
     and not public.is_admin() then
    raise exception 'Reversing is frozen for this payment (3 weeks after the match). Contact the admin if something''s wrong';
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         reject_kind = case when status = 'claimed' then 'not_received'
                            when coalesce(p_never_arrived, false) then 'never_arrived' else 'mistake' end,
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then raise exception 'That payment was already rejected'; end if;
end;
$$;

-- =============================================================================
-- 12 Dec 2026 (owner): a clearer match PDF. admin_match_statement also returns, per player: what he
-- paid upfront in this match, what the team owed him for it and still owes, his pay-backs for this
-- match (date, cash/UPI, amount), and how each payment for it was made; and when the match was first
-- finalized (a waiver's date). Methods are display words ("UPI", "Cash"): never a UPI ID or UTR. Otherwise as 20261206100000.
-- =============================================================================

-- A player's pay-backs that settled this match: what the team owed him per match (upfront less
-- share there) in the order matches were first finalized; settled otherwise first, then pay-backs in
-- time order (the same rule as team_payment_matches). `part` = how much of the pay-back was for it.
create function public.match_paybacks_for(p_team uuid, p_player uuid, p_match uuid)
returns table (ts timestamptz, method text, part bigint)
language sql stable security definer set search_path = public as $$
  with surplus as (
    select m.id as mid, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
           (up.amt - coalesce(sh.amt, 0))::bigint as amt
      from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
             where e.paid_by = p_player group by 1) up
      join public.matches m on m.id = up.match_id and m.team_id = p_team and m.status = 'finalized'
      left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                   from public.expenses e join public.expense_shares s on s.expense_id = e.id
                  where s.player_id = p_player group by 1) sh on sh.match_id = up.match_id
     where up.amt - coalesce(sh.amt, 0) > 0
  ),
  slots as (
    select s.mid, sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
           sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
      from surplus s
  ),
  outs as (
    select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts, p.method::text as method
      from public.payments p
     where p.team_id = p_team and p.player_id = p_player and p.direction = 'out'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  paid as (select outs.*, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
  base as (
    select greatest(0, coalesce((select sum(amt) from surplus), 0)
                       - greatest(0, -coalesce((select b.balance_paise from public.balances_for(p_team, p_player) b), 0))
                       - coalesce((select sum(amount_paise) from outs), 0)) as other
  )
  select paid.ts, paid.method,
         (least(sl.hi, base.other + paid.cum) - greatest(sl.lo, base.other + paid.cum - paid.amount_paise))::bigint
    from paid cross join base
    join slots sl on sl.mid = p_match
   where sl.lo < base.other + paid.cum and sl.hi > base.other + paid.cum - paid.amount_paise
   order by paid.ts
$$;
revoke execute on function public.match_paybacks_for(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.admin_match_statement(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  v_team   public.teams;
  v_ref    text;
  v_token  text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  v_label  text;
  v_costs  jsonb;
  v_rows   jsonb;
  v_total  bigint;
  v_paid   bigint;
  v_count  int;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'finalized' then raise exception 'Finalize the match first. A draft can still change'; end if;
  select * into v_team from public.teams where id = m.team_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'category', e.category, 'description', e.description, 'amount_paise', e.amount_paise,
           'paid_by', coalesce(pb.full_name, 'Former player')) order by e.created_at, e.id), '[]'::jsonb),
         coalesce(sum(e.amount_paise), 0)
    into v_costs, v_total
  from public.expenses e left join public.profiles pb on pb.id = e.paid_by and pb.deleted_at is null
  where e.match_id = p_match;

  with sh as (
    select s.player_id, sum(s.amount_paise)::bigint as share
    from public.expense_shares s join public.expenses e on e.id = s.expense_id
    where e.match_id = p_match group by 1
  ),
  people as (
    select mp.player_id, mp.waived, mp.waive_reason from public.match_participants mp where mp.match_id = p_match
    union
    select sh.player_id, false, null from sh where not exists (select 1 from public.match_participants mp
                                                               where mp.match_id = p_match and mp.player_id = sh.player_id)
  ),
  alloc as (select a.player_id, a.paid from public.match_allocation(m.team_id) a where a.match_id = p_match),
  up as (
    select e.paid_by as player_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.match_id = p_match group by 1
  ),
  owed as (select o.player_id, o.owed_paise from public.team_owed_back_by_match(m.team_id) o where o.match_id = p_match),
  lines as (
    select pp.player_id, coalesce(pr.full_name, 'Former player') as name, pp.waived, pp.waive_reason,
           coalesce(sh.share, 0) as share, coalesce(al.paid, 0) as paid,
           pp.player_id = coalesce(v_team.treasurer_id, v_team.captain_id) as collector,
           case when coalesce(al.paid, 0) > 0 then public.match_payment_dates(m.team_id, pp.player_id, p_match) else '{}'::date[] end as dates,
           coalesce(u.amt, 0) as upfront,
           coalesce(ow.owed_paise, 0) as owed_left,
           case when coalesce(al.paid, 0) > 0 then coalesce((select jsonb_agg(jsonb_build_object(
               'date', (x.ts at time zone 'Asia/Kolkata')::date, 'method', case when x.method = 'upi' then 'UPI' else 'Cash' end, 'app', x.pay_app) order by x.ts)
             from public.match_payments_for(m.team_id, pp.player_id, p_match) x), '[]'::jsonb) else '[]'::jsonb end as paid_how,
           coalesce((select jsonb_agg(jsonb_build_object('date', (b.ts at time zone 'Asia/Kolkata')::date, 'method', case when b.method = 'upi' then 'UPI' else 'Cash' end,
                                                          'amount_paise', b.part) order by b.ts)
             from public.match_paybacks_for(m.team_id, pp.player_id, p_match) b), '[]'::jsonb) as paid_back
    from people pp
    left join sh on sh.player_id = pp.player_id
    left join alloc al on al.player_id = pp.player_id
    left join up u on u.player_id = pp.player_id
    left join owed ow on ow.player_id = pp.player_id
    left join public.profiles pr on pr.id = pp.player_id and pr.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', r.name, 'waived', r.waived, 'waive_reason', r.waive_reason, 'share_paise', r.share,
           'notes', to_jsonb(public.waiver_notes(p_match, r.player_id)),
           'paid_paise', case when r.collector then r.share else r.paid end,
           'left_paise', case when r.collector then 0 else r.share - r.paid end,
           'collector', r.collector, 'paid_on', to_jsonb(r.dates),
           'upfront_paise', r.upfront, 'owed_paise', greatest(0, r.upfront - r.share), 'owed_left_paise', r.owed_left,
           'paid_how', r.paid_how, 'paid_back', r.paid_back) order by r.waived, lower(r.name)), '[]'::jsonb),
         coalesce(sum(case when r.collector then r.share else r.paid end), 0), count(*)
    into v_rows, v_paid, v_count
  from lines r;

  v_ref := 'CS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.match_statement_seq')::text, 5, '0');
  v_label := to_char(m.match_date, 'FMDD Mon YYYY') || coalesce(' vs ' || nullif(btrim(m.opponent), ''), '');
  insert into public.match_statements (ref, token, match_id, team_id, issued_by, fingerprint, team_name, match_label,
                                       total_paise, players, collected_paise)
  values (v_ref, v_token, p_match, m.team_id, public.me(), public.match_fingerprint(p_match), v_team.name, v_label,
          v_total, v_count, v_paid);
  perform public.admin_log(m.team_id, 'admin_match_statement', 'matches', p_match, jsonb_build_object('ref', v_ref));

  return jsonb_build_object(
    'ref', v_ref, 'token', v_token, 'issued_at', now(),
    'team_name', v_team.name, 'match_date', m.match_date, 'opponent', m.opponent, 'venue', m.venue,
    'finalized_at', m.finalized_at, 'first_finalized_at', coalesce(m.first_finalized_at, m.finalized_at), 'match_label', v_label,
    'costs', v_costs, 'players', v_rows,
    'total_paise', v_total, 'collected_paise', v_paid, 'left_paise', v_total - v_paid);
end;
$$;
revoke execute on function public.admin_match_statement(uuid) from public, anon;
grant execute on function public.admin_match_statement(uuid) to authenticated;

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

-- =============================================================================
-- Approve a payment as paid another way (owner, 15 Dec 2026)
--
-- A player can say "I've paid" by UPI and then hand the money over in cash (or the other
-- way round). Before, the captain/treasurer could only approve it as the player picked, so
-- the history and the match PDF showed the wrong method; recording the cash instead is
-- refused while the claim is In Review (advance payments off), and "Not received" would
-- give the player a late mark he doesn't deserve.
--
-- confirm_payment gets an optional p_method:
--   * null (or the same method): approve exactly as before.
--   * 'cash' on a UPI claim: approved as cash; the app and UTR are cleared, like a cash claim.
--     The screenshot (if any) stays as it is and is deleted on the usual 30-day schedule.
--   * 'upi' on a cash claim: approved as UPI, app "Other UPI app" (we don't know which).
-- The amount and the player's locked payment time never change, so Form is unaffected.
-- The audit log keeps the row before and after (who approved, from what, to what).
-- =============================================================================

drop function public.confirm_payment(uuid);

create function public.confirm_payment(p_payment uuid, p_method public.payment_method default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_player uuid;
begin
  select team_id, player_id into v_team, v_player from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can confirm payments');
  end if;
  if p_method is not null and p_method not in ('upi', 'cash') then
    raise exception 'Pick UPI or cash';
  end if;
  update public.payments
     set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
         pay_app = case when p_method is null or p_method = method then pay_app
                        when p_method = 'cash' then null
                        else 'other_upi' end,
         utr = case when p_method = 'cash' and method <> 'cash' then null else utr end,
         method = coalesce(p_method, method)
   where id = p_payment and status = 'claimed';
  if not found then raise exception 'Only pending payments can be confirmed'; end if;
  perform public.try_complete_deletion(v_player);
end;
$$;

revoke execute on function public.confirm_payment(uuid, public.payment_method) from public, anon;
grant execute on function public.confirm_payment(uuid, public.payment_method) to authenticated;

-- =============================================================================
-- "Take it back" (owner, 16 Dec 2026)
--
-- While his own payment is In Review, a player can take it back: a wrong amount, the wrong
-- app, or a UPI payment that failed after he'd submitted. Before, only the captain could clear
-- it, with "Not received", which gives an honest player a late mark.
--
-- * Only the player himself, only his own "I've paid" (not something the captain recorded),
--   only while In Review.
-- * The payment stays in the record (payments are never deleted): status 'rejected',
--   reject_kind 'withdrawn', not_received false, so no late mark and no effect on Form.
--   Its UTR is free to use again; the screenshot is deleted on the usual 30-day schedule.
-- * He can then send it again; the new one locks a new time, so taking it back never helps Form.
-- * The captain/treasurer is told in the bell; nobody can "undo" a taken-back payment.
-- * Editing a submitted payment stays impossible (it would let someone lock an early time).
-- =============================================================================

alter table public.payments drop constraint if exists payments_reject_kind_check;
alter table public.payments add constraint payments_reject_kind_check
  check (reject_kind in ('not_received', 'never_arrived', 'mistake', 'withdrawn'));
grant select (reject_kind) on public.payments to authenticated;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back'));

create function public.take_back_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.player_id is distinct from public.me() or not v.claimed_by_player or v.direction <> 'in' then
    perform public.deny('You can only take back your own payment');
  end if;
  if v.status <> 'claimed' then
    raise exception 'Only a payment that''s still In Review can be taken back';
  end if;
  update public.payments
     set status = 'rejected', reject_kind = 'withdrawn', not_received = false,
         rejected_at = now(), rejected_reason = 'Taken back by the player'
   where id = p_payment and status = 'claimed';
  if not found then raise exception 'Only a payment that''s still In Review can be taken back'; end if;
end;
$$;
revoke execute on function public.take_back_payment(uuid) from public, anon;
grant execute on function public.take_back_payment(uuid) to authenticated;

-- clear_reject_kind runs before the status change and keeps reject_kind only for 'rejected', so
-- the 'withdrawn' set above stays. The bell: tell the collector, not the player (he did it).
create or replace function public.notify_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_team text := (select name from public.teams where id = new.team_id);
  v_amt text := public.notif_rupees(new.amount_paise);
  v_reason text := public.notif_text(new.rejected_reason);
  v_pay text := '/teams/' || new.team_id || '/pay';
  v_collector uuid;
begin
  if tg_op = 'INSERT' then
    if new.method = 'write_off' then
      perform public.notify(new.player_id, 'write_off',
        case when new.write_off_kind = 'forgive' then 'Dues forgiven' else 'Dues written off' end,
        case when new.write_off_kind = 'forgive'
             then v_team || ' let you off ' || v_amt || '. It doesn''t count against your Form.'
             else v_team || ' wrote off ' || v_amt || ' as not paid. It counts against your Form until it''s settled.' end
          || coalesce(' Reason: ' || public.notif_text(new.note), ''),
        '/teams/' || new.team_id, new.team_id, null, new.id);
    elsif new.status = 'claimed' and new.direction = 'in' then
      perform public.notify(new.player_id, 'payment_in_review', 'Your payment is In Review',
        v_amt || ' to ' || v_team || ' is waiting for approval.', v_pay, new.team_id, null, new.id);
      select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = new.team_id;
      if v_collector is distinct from new.player_id then
        perform public.notify(v_collector, 'payment_to_approve', 'Payment to approve',
          public.notif_first_name(new.player_id) || ' paid ' || v_amt || ' to ' || v_team
            || case when new.proof_path is not null then ' (screenshot added)' else '' end || '. Check it arrived, then approve it.',
          '/teams/' || new.team_id || '/payments', new.team_id, null, new.id);
      end if;
    elsif new.status = 'confirmed' then
      perform public.notify(new.player_id, 'payment_recorded',
        case when new.direction = 'out' then 'Money paid back to you' else 'Payment recorded' end,
        case when new.direction = 'out'
             then v_team || ' paid you back ' || v_amt || ' (' || case when new.method = 'cash' then 'cash' else 'UPI' end || ').'
             else 'Your ' || case when new.method = 'cash' then 'cash ' else 'UPI ' end || 'payment of ' || v_amt
                  || ' to ' || v_team || ' was recorded.' end,
        '/payments', new.team_id, null, new.id);
    end if;
    return null;
  end if;

  -- Status changes. Write-offs that are settled or reversed are told elsewhere.
  if new.status is not distinct from old.status or new.method = 'write_off' then return null; end if;
  if old.status = 'claimed' and new.status = 'rejected' and new.reject_kind = 'withdrawn' then
    -- Taken back by the player (16 Dec 2026): his collector is told; the player did it himself.
    select coalesce(treasurer_id, captain_id) into v_collector from public.teams where id = new.team_id;
    if v_collector is distinct from new.player_id then
      perform public.notify(v_collector, 'payment_taken_back', 'Payment taken back',
        public.notif_first_name(new.player_id) || ' took back the ' || v_amt || ' payment to ' || v_team
          || '. There''s nothing to approve; he can send it again.',
        '/teams/' || new.team_id || '/payments', new.team_id, null, new.id);
    end if;
  elsif old.status = 'claimed' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_approved', 'Payment approved',
      v_amt || ' to ' || v_team || ' was approved.', '/payments', new.team_id, null, new.id);
  elsif new.status = 'rejected' and (new.reject_kind in ('not_received', 'never_arrived')
                                     or (new.reject_kind is null and old.status = 'claimed')) then
    perform public.notify(new.player_id, 'payment_not_received', 'Payment not received',
      'Your payment of ' || v_amt || ' to ' || v_team || ' was marked as not received'
        || coalesce('. Reason: ' || v_reason, '') || '. This amount is still due.',
      v_pay, new.team_id, null, new.id);
  elsif new.status = 'rejected' then
    perform public.notify(new.player_id, 'payment_reversed', 'Payment reversed',
      v_amt || ' to ' || v_team || ' was taken off: it was recorded by mistake' || coalesce('. Reason: ' || v_reason, '') || '.',
      '/payments', new.team_id, null, new.id);
  elsif old.status = 'rejected' and new.status = 'confirmed' then
    perform public.notify(new.player_id, 'payment_restored', 'Payment counts again',
      'The Not received on ' || v_amt || ' to ' || v_team || ' was undone. It counts as paid.',
      '/payments', new.team_id, null, new.id);
  end if;
  return null;
end;
$$;

-- Nobody can undo a taken-back payment (it was the player's choice; he sends it again).
create or replace function public.restore_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can undo this');
  end if;
  if v.status <> 'rejected' then raise exception 'Only a rejected or reversed payment can be undone'; end if;
  if v.reject_kind = 'withdrawn' then
    raise exception 'The player took this payment back, so it can''t be undone. He can send it again';
  end if;
  if v.method = 'write_off' then raise exception 'A write-off marked as paid can''t be undone. Reverse the payment instead'; end if;
  if v.rejected_at is null or v.rejected_at < now() - interval '7 days' then
    raise exception 'This can only be undone within 7 days';
  end if;
  begin
    update public.payments
       set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
           not_received = false, rejected_at = null,
           rejected_reason = null
     where id = p_payment;
  exception when unique_violation then
    raise exception 'The player has already submitted this UPI reference again. Approve that one instead';
  end;
end;
$$;

-- Home → Activity: a taken-back payment isn't news to the player (he did it) and isn't "Not received"; leave it out.
create or replace function public.my_activity(p_limit int default 12, p_waivers boolean default false, p_before timestamptz default null)
returns table (kind text, at timestamptz, team_id uuid, team_name text, match_id uuid, title text,
               amount_paise bigint, method text, pay_app text, who text, note text)
language sql stable security definer set search_path = public as $$
  with me as (select public.me() as id),
  dues as (
    select 'due'::text as kind, m.finalized_at as at, m.team_id, t.name as team_name, m.id as match_id,
           coalesce('vs ' || nullif(btrim(m.opponent), ''), 'Match') as title,
           sum(s.amount_paise)::bigint as amount_paise, null::text as method, null::text as pay_app, null::text as who,
           null::text as note
      from me
      join public.expense_shares s on s.player_id = me.id
      join public.expenses e on e.id = s.expense_id
      join public.matches m on m.id = e.match_id and m.status = 'finalized' and m.finalized_at is not null
      join public.teams t on t.id = m.team_id
     group by m.id, m.finalized_at, m.team_id, t.name, m.opponent
    having sum(s.amount_paise) > 0
  ),
  mine as (
    select case
             when p.direction = 'out' then 'paid_back'
             when p.status = 'claimed' then 'in_review'
             when p.status = 'confirmed' then 'paid'
             else 'not_received'
           end,
           case
             when p.status = 'rejected' then coalesce(p.rejected_at, p.paid_at)
             when p.status = 'confirmed' and p.direction = 'in' then coalesce(p.confirmed_at, p.paid_at)
             else p.paid_at
           end,
           p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app, null::text, null::text
      from me
      join public.payments p on p.player_id = me.id and p.method <> 'write_off' and p.reject_kind is distinct from 'withdrawn'
      join public.teams t on t.id = p.team_id
  ),
  waiting as (
    select 'to_approve', p.paid_at, p.team_id, t.name, null::uuid, null::text, p.amount_paise, p.method::text, p.pay_app,
           pr.full_name, null::text
      from me
      join public.teams t on coalesce(t.treasurer_id, t.captain_id) = me.id and t.closed_at is null
      join public.payments p on p.team_id = t.id and p.status = 'claimed' and p.direction = 'in' and p.player_id <> me.id
      join public.profiles pr on pr.id = p.player_id
  ),
  waivers as (
    select w.kind, w.at, w.team_id, w.team_name, w.match_id, w.title, w.saved_paise, null::text, null::text,
           null::text, w.reason
      from me, public.waivers_for(me.id) w
     where coalesce(p_waivers, false)
  )
  select * from (
    select * from dues
    union all select * from mine
    union all select * from waiting
    union all select * from waivers
  ) x
  where x.at is not null and (p_before is null or x.at < p_before)
  order by x.at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

-- =============================================================================
-- "Take it back": a limit, a count for the captain, clearer "too late" messages (owner, 16 Dec 2026)
--
-- * A player can take back at most 2 payments per team in 7 days. The third is refused:
--   "You've taken back 2 payments in this team this week. Ask your captain to help."
--   Stops the loop "send a made-up UTR, take it back before the captain marks Not received,
--   send it again". No late mark for taking back (an honest typo stays free).
-- * The captain/treasurer (and the admin) see how many payments each player took back in the
--   last 30 days, on his In Review card: team_taken_back_counts(team). Database-checked.
-- * Same moment: if the player took a payment back just before the captain taps Approve or
--   Not received, the captain is told so in plain words (before: "Only pending payments can be
--   confirmed" / "That payment was already rejected"). Only the wording changes; the database
--   already lets just one of them through.
-- =============================================================================

create or replace function public.take_back_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments; v_recent int;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.player_id is distinct from public.me() or not v.claimed_by_player or v.direction <> 'in' then
    perform public.deny('You can only take back your own payment');
  end if;
  if v.status <> 'claimed' then
    raise exception 'Only a payment that''s still In Review can be taken back';
  end if;
  -- Two taps at the same moment can't both slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended('take_back|' || v.team_id || '|' || v.player_id, 0));
  select count(*) into v_recent from public.payments
   where team_id = v.team_id and player_id = v.player_id and reject_kind = 'withdrawn'
     and rejected_at > now() - interval '7 days';
  if v_recent >= 2 then
    raise exception 'You''ve taken back 2 payments in this team this week. Ask your captain to help';
  end if;
  update public.payments
     set status = 'rejected', reject_kind = 'withdrawn', not_received = false,
         rejected_at = now(), rejected_reason = 'Taken back by the player'
   where id = p_payment and status = 'claimed';
  if not found then raise exception 'Only a payment that''s still In Review can be taken back'; end if;
end;
$$;
revoke execute on function public.take_back_payment(uuid) from public, anon;
grant execute on function public.take_back_payment(uuid) to authenticated;

-- How many payments each player took back in the last 30 days (captain, treasurer, admin only).
create function public.team_taken_back_counts(p_team uuid)
returns table (player_id uuid, taken_back int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_manager(p_team) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can see this');
  end if;
  return query
    select p.player_id, count(*)::int
      from public.payments p
     where p.team_id = p_team and p.reject_kind = 'withdrawn' and p.rejected_at > now() - interval '30 days'
     group by p.player_id;
end;
$$;
revoke execute on function public.team_taken_back_counts(uuid) from public, anon;
grant execute on function public.team_taken_back_counts(uuid) to authenticated;

-- Approve: as before (16 Dec, approve_with_method), with a plain message when the player took it back first.
create or replace function public.confirm_payment(p_payment uuid, p_method public.payment_method default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_team uuid; v_player uuid; v_kind text;
begin
  select team_id, player_id into v_team, v_player from public.payments where id = p_payment;
  if v_team is null or not public.is_manager(v_team) then
    perform public.deny('Only the captain or treasurer can confirm payments');
  end if;
  if p_method is not null and p_method not in ('upi', 'cash') then
    raise exception 'Pick UPI or cash';
  end if;
  update public.payments
     set status = 'confirmed', confirmed_at = now(), confirmed_by = public.me(),
         pay_app = case when p_method is null or p_method = method then pay_app
                        when p_method = 'cash' then null
                        else 'other_upi' end,
         utr = case when p_method = 'cash' and method <> 'cash' then null else utr end,
         method = coalesce(p_method, method)
   where id = p_payment and status = 'claimed';
  if not found then
    select reject_kind into v_kind from public.payments where id = p_payment;
    if v_kind = 'withdrawn' then
      raise exception '% took this payment back, so there''s nothing to approve', public.notif_first_name(v_player);
    end if;
    raise exception 'Only pending payments can be confirmed';
  end if;
  perform public.try_complete_deletion(v_player);
end;
$$;
revoke execute on function public.confirm_payment(uuid, public.payment_method) from public, anon;
grant execute on function public.confirm_payment(uuid, public.payment_method) to authenticated;

-- Not received / reverse: as before (11 Dec, reverse_switch), with the same plain message.
create or replace function public.reject_payment(p_payment uuid, p_reason text, p_never_arrived boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare v public.payments; v_kind text;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or not (public.is_manager(v.team_id) or public.is_admin()) then
    perform public.deny('Only the captain or treasurer can reject payments');
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off' and not public.is_admin() and not public.reverse_allowed() then
    raise exception 'Reversing payments is switched off. Contact the CricSplit admin if something''s wrong';
  end if;
  if v.status = 'confirmed' and v.method <> 'write_off'
     and now() >= public.payment_reverse_until(p_payment)
     and not public.is_admin() then
    raise exception 'Reversing is frozen for this payment (3 weeks after the match). Contact the admin if something''s wrong';
  end if;
  update public.payments
     set not_received = claimed_by_player and (status = 'claimed' or coalesce(p_never_arrived, false)),
         reject_kind = case when status = 'claimed' then 'not_received'
                            when coalesce(p_never_arrived, false) then 'never_arrived' else 'mistake' end,
         status = 'rejected',
         rejected_at = now(),
         rejected_reason = nullif(btrim(p_reason), '')
   where id = p_payment and status <> 'rejected';
  if not found then
    select reject_kind into v_kind from public.payments where id = p_payment;
    if v_kind = 'withdrawn' then
      raise exception '% took this payment back, so there''s nothing to mark', public.notif_first_name(v.player_id);
    end if;
    raise exception 'That payment was already rejected';
  end if;
end;
$$;

-- =============================================================================
-- Leftover rupees are shared out (owner, 18 Dec 2026; code review of 17 Dec, finding 5).
--
-- Everyone on a normal share still gets the share rounded DOWN to the rupee. The whole rupees left over now go
-- out Rs 1 each: the captain first (else the person who paid, else the fixed fallback), then the other players on
-- a normal share in the match's player-list order (A to Z by name). Any paise go to the captain. Before, the
-- captain took all of it: up to Rs 1 less than the number of players.
--   Rs 109.99 among 11: captain 10.99, nine players 10, one player 9.   Rs 2,199 among 22: 100 each, one player 99.
--
-- compute_split must stay identical to allocate() in shared/money/split.ts (supabase/tests/split_parity.mjs).
-- It gives the rupees out in the order of p_sharers, so its callers (resplit_expense, add_adjustment) pass the
-- players in list order; name_key must stay identical to nameKey() in shared/player-order.ts.
-- Finalized matches keep their amounts. Draft matches are NOT re-split here: a draft follows the new rule the next
-- time its costs, players or waivers are changed.
-- =============================================================================

-- The player-list order: name without capitals (A-Z only, the same on every server and phone), then the player's id.
create or replace function public.name_key(p_name text) returns text
language sql immutable set search_path = public as $$
  select translate(p_name, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz')
$$;
revoke execute on function public.name_key(text) from public, anon, authenticated;

create or replace function public.compute_split(p_amount bigint, p_sharers jsonb, p_absorbers uuid[])
returns table (player_id uuid, amount_paise bigint)
language plpgsql immutable set search_path = public as $$
declare
  v_fixed bigint;
  v_n     bigint;
  v_rem   bigint;
  v_per   bigint := 0;
  v_diff  bigint := 0;
  v_extra bigint := 0;
  v_paise bigint := 0;
  v_abs   text;
begin
  if (select count(*) from jsonb_array_elements(p_sharers) x where x ->> 'mode' = 'fixed'
        and coalesce((x ->> 'fixed_paise')::bigint, -1) < 0) > 0 then
    raise exception 'A reduced fee must be zero or more';
  end if;
  select coalesce(sum((x ->> 'fixed_paise')::bigint) filter (where x ->> 'mode' = 'fixed'), 0),
         count(*) filter (where x ->> 'mode' = 'normal')
    into v_fixed, v_n
  from jsonb_array_elements(p_sharers) x;

  v_rem := p_amount - v_fixed;
  if v_rem < 0 then raise exception 'The reduced fees add up to more than the bill'; end if;
  if v_n = 0 and v_rem > 0 then raise exception 'At least one player has to pay the rest of this bill'; end if;

  if v_n > 0 then
    -- Round down to the rupee per head (integer maths only). What's left is always less than Rs 1 per head:
    -- v_extra whole rupees, given out one each, and v_paise for the absorber.
    v_per := (v_rem / (v_n * 100)) * 100;
    v_diff := v_rem - v_per * v_n;
    v_extra := v_diff / 100;
    v_paise := v_diff % 100;

    select a::text into v_abs
    from unnest(p_absorbers) with ordinality as u(a, ord)
    where a is not null and exists (
      select 1 from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' and x ->> 'player_id' = a::text)
    order by ord limit 1;
    if v_abs is null then
      select x ->> 'player_id' into v_abs from jsonb_array_elements(p_sharers) x
      where x ->> 'mode' = 'normal' order by (x ->> 'player_id') collate "C" limit 1;
    end if;
  end if;

  return query
    select (s.x ->> 'player_id')::uuid,
           case s.x ->> 'mode'
             when 'fixed'  then (s.x ->> 'fixed_paise')::bigint
             when 'waived' then 0::bigint
             else v_per + case when s.turn <= v_extra then 100 else 0 end
                        + case when s.x ->> 'player_id' = v_abs then v_paise else 0 end
           end
    from (
      -- Whose turn it is for a leftover rupee: the absorber, then the other normal sharers in the order given.
      select u.x, u.ord,
             row_number() over (partition by u.x ->> 'mode' = 'normal'
                                order by (u.x ->> 'player_id' = v_abs) desc nulls last, u.ord) as turn
      from jsonb_array_elements(p_sharers) with ordinality as u(x, ord)
    ) s
    order by s.ord;
end;
$$;

create or replace function public.resplit_expense(p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  e           record;
  v_sharers   jsonb;
begin
  select ex.id, ex.match_id, ex.amount_paise, ex.paid_by, ex.split_type, t.captain_id
    into e
  from public.expenses ex join public.teams t on t.id = ex.team_id
  where ex.id = p_expense;
  if e.id is null then raise exception 'Expense not found'; end if;

  if e.split_type = 'all' then
    -- "Everyone" means everyone currently marked as playing.
    delete from public.expense_shares s
     where s.expense_id = p_expense
       and not exists (select 1 from public.match_participants mp
                       where mp.match_id = e.match_id and mp.player_id = s.player_id);
    insert into public.expense_shares (expense_id, player_id)
    select p_expense, mp.player_id from public.match_participants mp where mp.match_id = e.match_id
    on conflict do nothing;
  end if;

  select jsonb_agg(jsonb_build_object(
           'player_id', s.player_id,
           'mode', case
             when s.adjustment = 'fixed'  then 'fixed'
             when s.adjustment = 'waived' then 'waived'
             -- A match waiver ("Waive match fee") covers only Everyone costs (owner, 10 Dec 2026).
             when s.adjustment = 'none' and mp.waived and e.split_type = 'all' then 'waived'
             else 'normal' end,
           'fixed_paise', s.fixed_paise)
           -- The match's player-list order: leftover rupees go out in it.
           order by public.name_key(pr.full_name) collate "C", s.player_id)
    into v_sharers
  from public.expense_shares s
  join public.match_participants mp on mp.match_id = e.match_id and mp.player_id = s.player_id
  join public.profiles pr on pr.id = s.player_id
  where s.expense_id = p_expense;
  if v_sharers is null then raise exception 'An expense needs at least one player'; end if;

  update public.expense_shares s
     set amount_paise = c.amount_paise
    from public.compute_split(e.amount_paise, v_sharers, array[e.captain_id, e.paid_by]) c
   where s.expense_id = p_expense and s.player_id = c.player_id;
end;
$$;

create or replace function public.add_adjustment(
  p_match uuid, p_kind text, p_amount_paise bigint, p_category public.expense_category, p_reason text,
  p_paid_by uuid, p_players uuid[] default null, p_confirm_big boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m        public.matches;
  t        public.teams;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_players uuid[];
  v_shares jsonb;
  v_big    boolean;
  v_id     uuid;
begin
  select * into m from public.matches where id = p_match;
  if not found then raise exception 'Match not found'; end if;
  select * into t from public.teams where id = m.team_id;
  if not public.is_captain(m.team_id) then perform public.deny('Only the captain can add adjustments'); end if;
  if t.closed_at is not null then raise exception 'This team is closed. Reopen the team first'; end if;
  if not public.match_archived(p_match) then
    raise exception 'Adjustments are for archived matches. Reopen this match to fix it instead';
  end if;
  if m.archived_at is null then update public.matches set archived_at = now() where id = p_match; end if;
  if p_kind not in ('extra', 'refund') then raise exception 'Choose extra cost or refund'; end if;
  if coalesce(p_amount_paise, 0) <= 0 then raise exception 'Enter an amount'; end if;
  if p_amount_paise % 100 <> 0 then raise exception 'Use whole rupees'; end if;
  if length(v_reason) < 3 then raise exception 'Write a reason players will see'; end if;
  if length(v_reason) > 200 then raise exception 'Keep the reason under 200 characters'; end if;
  if not exists (select 1 from public.team_members where team_id = m.team_id and player_id = p_paid_by) then
    raise exception 'Pick who paid or received the money from the team';
  end if;

  -- Who shares it: the players picked (from who played), or everyone who played and wasn't waived.
  if p_players is null or cardinality(p_players) = 0 then
    select array_agg(mp.player_id) into v_players from public.match_participants mp where mp.match_id = p_match and not mp.waived;
  else
    select array_agg(distinct mp.player_id) into v_players from public.match_participants mp
    where mp.match_id = p_match and mp.player_id = any (p_players);
    if coalesce(cardinality(v_players), 0) <> (select count(distinct x) from unnest(p_players) x) then
      raise exception 'Only players who played this match can share it';
    end if;
  end if;
  if coalesce(cardinality(v_players), 0) = 0 then raise exception 'Pick at least one player'; end if;

  select jsonb_agg(jsonb_build_object('player_id', c.player_id, 'amount_paise', c.amount_paise) order by c.player_id)
    into v_shares
  from public.compute_split(p_amount_paise,
         (select jsonb_agg(jsonb_build_object('player_id', pr.id, 'mode', 'normal')
                           order by public.name_key(pr.full_name) collate "C", pr.id)
            from public.profiles pr where pr.id = any (v_players)),
         array[t.captain_id, p_paid_by]) c;

  v_big := p_kind = 'extra' and p_amount_paise > public.match_original_total(p_match);
  if v_big and not coalesce(p_confirm_big, false) then
    raise exception 'Check the amount: it''s more than the whole match cost';
  end if;

  insert into public.match_adjustments (match_id, team_id, kind, amount_paise, category, reason, paid_by, shares,
                                        status, counts_from, created_by)
  values (p_match, m.team_id, p_kind, p_amount_paise, p_category, v_reason, p_paid_by, v_shares,
          'pending', case when v_big then now() + interval '48 hours' else now() end, public.me())
  returning id into v_id;
  if not v_big then perform public.count_adjustment(v_id); end if;
  return v_id;
end;
$$;

-- =============================================================================
-- Repeat last match (owner, 19 Dec 2026; docs/NEXT-BUILDS.md W26).
--
-- Creates a draft match together with its usual costs, all or nothing: if one cost is refused, no match is left
-- behind. Every rule stays in create_match and save_expense (captain/treasurer only, team open, players and payer in
-- the team, amounts above zero, limits, double saves). Costs are always shared by Everyone, with no waivers or
-- reduced fees. Nobody owes anything until the match is finalized.
-- p_costs: [{"category": "ground", "description": null, "amount_paise": 120000}, ...]
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create function public.create_match_with_costs(
  p_team uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[], p_paid_by uuid, p_costs jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_match uuid;
  c       jsonb;
begin
  if jsonb_typeof(coalesce(p_costs, '[]'::jsonb)) <> 'array' then raise exception 'Those costs could not be read'; end if;
  if jsonb_array_length(coalesce(p_costs, '[]'::jsonb)) > 20 then raise exception 'Add up to 20 costs at a time'; end if;
  v_match := public.create_match(p_team, p_match_date, p_opponent, p_venue, p_players);
  for c in select x from jsonb_array_elements(coalesce(p_costs, '[]'::jsonb)) with ordinality t(x, i) order by i loop
    perform public.save_expense(null, v_match, (c ->> 'amount_paise')::bigint, (c ->> 'category')::public.expense_category,
                                c ->> 'description', p_paid_by, 'all', '[]'::jsonb);
  end loop;
  return v_match;
end;
$$;
revoke execute on function public.create_match_with_costs(uuid, date, text, text, uuid[], uuid, jsonb) from public, anon;
grant execute on function public.create_match_with_costs(uuid, date, text, text, uuid[], uuid, jsonb) to authenticated;

-- =============================================================================
-- Team join link (owner, 19 Dec 2026; docs/NEXT-BUILDS.md W27).
--
--  * The captain makes a link and posts it in the team's WhatsApp group. It works for 7 days, or until he switches it
--    off. One live link per team; switching it off and sharing again makes a new one, and the old one stays dead.
--  * Anyone with the link sees the team's name and logo only: never players, dues or numbers. A dead link shows nothing.
--  * A logged-in player taps "Ask to join". Only the captain approves or declines (not the treasurer, not the admin).
--    Nobody joins by having the link alone. A number the captain already added is in the team once he logs in, as before.
--  * Holds and bans apply (asking and being approved), and so does the team's size limit (when approving).
--  * Limits: 5 requests a day per person, 50 waiting per team, and 7 days before asking a team again after a decline.
--  * The captain gets a bell for each request; the player gets a bell either way, with no reason after a decline.
--  * Approving doesn't use up the captain's "20 players an hour": that limit is there because adding a number sends a
--    WhatsApp invite, and someone who asks is already registered.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create table public.team_join_links (
  team_id    uuid primary key references public.teams (id) on delete cascade,
  token      text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.team_join_links enable row level security;
revoke all on public.team_join_links from anon, authenticated;

create table public.team_join_requests (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams (id) on delete cascade,
  player_id  uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  asked_at   timestamptz not null default now(),
  decided_at timestamptz
);
create unique index team_join_requests_one_pending on public.team_join_requests (team_id, player_id) where status = 'pending';
create index on public.team_join_requests (team_id, player_id, decided_at);
create index on public.team_join_requests (player_id);
alter table public.team_join_requests enable row level security;
revoke all on public.team_join_requests from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values ('join_request', 5, interval '1 day')
on conflict (action) do nothing;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back', 'join_request', 'join_declined'));

-- -----------------------------------------------------------------------------
-- The captain: the link
-- -----------------------------------------------------------------------------
-- The live link, or nothing.
create function public.team_join_link(p_team uuid) returns table (token text, expires_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can share the join link'); end if;
  return query select l.token, l.expires_at from public.team_join_links l join public.teams t on t.id = l.team_id
                where l.team_id = p_team and l.expires_at > now() and t.closed_at is null;
end;
$$;

-- The live link if there is one, else a new one for 7 days.
create function public.share_join_link(p_team uuid) returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare v_closed timestamptz;
begin
  perform public.require_me();
  if not public.is_captain(p_team) then perform public.deny('Only the captain can share the join link'); end if;
  -- Locked, so a double tap makes one link.
  select t.closed_at into v_closed from public.teams t where t.id = p_team for update;
  if v_closed is not null then raise exception 'This team is closed. Reopen it to add players'; end if;
  if not exists (select 1 from public.team_join_links l where l.team_id = p_team and l.expires_at > now()) then
    delete from public.team_join_links l where l.team_id = p_team;
    insert into public.team_join_links (team_id, token, expires_at)
    values (p_team, translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'), now() + interval '7 days');
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (p_team, public.me(), 'join_link_on', 'teams', p_team, '{}');
  end if;
  return query select l.token, l.expires_at from public.team_join_links l where l.team_id = p_team;
end;
$$;

create function public.stop_join_link(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_me();
  if not public.is_captain(p_team) then perform public.deny('Only the captain can switch off the join link'); end if;
  delete from public.team_join_links where team_id = p_team;
  if found then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    values (p_team, public.me(), 'join_link_off', 'teams', p_team, '{}');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- The player: what the link shows, and asking
-- -----------------------------------------------------------------------------
-- Logged out: the team's name and logo. Logged in: also where he stands with this team.
create function public.join_link_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_team public.teams; v_me uuid := public.me(); v_out jsonb; v_again timestamptz;
begin
  select t.* into v_team from public.team_join_links l join public.teams t on t.id = l.team_id
   where length(coalesce(p_token, '')) between 20 and 40 and l.token = p_token and l.expires_at > now() and t.closed_at is null;
  if not found then return jsonb_build_object('found', false); end if;
  v_out := jsonb_build_object('found', true, 'team_name', v_team.name, 'logo_url', v_team.logo_url, 'state', 'open');
  if v_me is null then return v_out; end if;
  if exists (select 1 from public.team_members where team_id = v_team.id and player_id = v_me and status = 'active') then
    return v_out || jsonb_build_object('state', 'member', 'team_id', v_team.id);
  end if;
  if exists (select 1 from public.team_join_requests where team_id = v_team.id and player_id = v_me and status = 'pending') then
    return v_out || jsonb_build_object('state', 'pending');
  end if;
  select max(decided_at) + interval '7 days' into v_again from public.team_join_requests
   where team_id = v_team.id and player_id = v_me and status = 'declined';
  if v_again > now() then return v_out || jsonb_build_object('state', 'declined', 'again_at', v_again); end if;
  return v_out;
end;
$$;

-- Returns 'member' (already in the team) or 'pending' (asked, now or before).
create function public.ask_to_join(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v jsonb; v_team uuid; v_captain uuid; v_name text;
begin
  v := public.join_link_info(p_token);
  if not (v ->> 'found')::boolean then
    raise exception 'This link has expired or was switched off. Ask your captain for a new one';
  end if;
  if v ->> 'state' in ('member', 'pending') then return v ->> 'state'; end if;
  if v ->> 'state' = 'declined' then
    perform public.deny('Your captain didn''t accept your last request. You can ask again from '
      || to_char((v ->> 'again_at')::timestamptz at time zone 'Asia/Kolkata', 'FMDD Mon'));
  end if;
  if not exists (select 1 from public.profiles where id = v_me and phone is not null and history_consent_at is not null) then
    perform public.deny('Finish setting up your account first, then ask to join');
  end if;
  select l.team_id, t.captain_id, t.name into v_team, v_captain, v_name
    from public.team_join_links l join public.teams t on t.id = l.team_id where l.token = p_token;
  if (select count(*) from public.team_join_requests where team_id = v_team and status = 'pending') >= 50 then
    perform public.deny('This team has too many requests waiting. Ask your captain to add your number instead');
  end if;
  perform public.rate_limit('join_request');
  insert into public.team_join_requests (team_id, player_id) values (v_team, v_me)
  on conflict (team_id, player_id) where status = 'pending' do nothing;
  if found then
    perform public.notify(v_captain, 'join_request',
      (select coalesce(public.notif_text(full_name, 50), 'A player') from public.profiles where id = v_me) || ' wants to join ' || v_name,
      'Approve or decline on the team profile.', '/teams/' || v_team || '/players', v_team);
  end if;
  return 'pending';
end;
$$;

-- Requests I've sent that are still waiting (Home shows them).
create function public.my_join_requests() returns table (team_name text, logo_url text, asked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.name, t.logo_url, r.asked_at
    from public.team_join_requests r join public.teams t on t.id = r.team_id
   where r.player_id = public.me() and r.status = 'pending' and t.closed_at is null
   order by r.asked_at desc
$$;

-- -----------------------------------------------------------------------------
-- The captain: who's asking, approve, decline
-- -----------------------------------------------------------------------------
create function public.team_join_requests_list(p_team uuid)
returns table (id uuid, full_name text, avatar_url text, phone_masked text, asked_at timestamptz, played_before boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can see who wants to join'); end if;
  return query
    select r.id, p.full_name, p.avatar_url, public.mask_phone(p.phone), r.asked_at,
           exists (select 1 from public.team_members m where m.team_id = r.team_id and m.player_id = r.player_id)
      from public.team_join_requests r join public.profiles p on p.id = r.player_id
     where r.team_id = p_team and r.status = 'pending' and p.banned_at is null and p.deleted_at is null
     order by r.asked_at;
end;
$$;

-- Returns false if someone already answered it (a double tap, or he was added by number meanwhile).
create function public.answer_join_request(p_request uuid, p_approve boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.team_join_requests; t public.teams; v_max int;
begin
  perform public.require_me();
  select * into r from public.team_join_requests where id = p_request;
  if not found or not public.is_captain(r.team_id) then perform public.deny('Only the captain can answer this'); end if;
  -- The team first (as share_join_link does), so two approvals can't both take the last place.
  select * into t from public.teams where id = r.team_id for update;
  select * into r from public.team_join_requests where id = p_request for update;
  if not found or r.status <> 'pending' then return false; end if;

  if not coalesce(p_approve, false) then
    update public.team_join_requests set status = 'declined', decided_at = now() where id = r.id;
    perform public.notify(r.player_id, 'join_declined', 'Your request to join ' || t.name || ' wasn''t accepted', '', null, t.id);
    return true;
  end if;

  if t.closed_at is not null then raise exception 'This team is closed. Reopen it to add players'; end if;
  if not exists (select 1 from public.profiles where id = r.player_id and deleted_at is null
                  and coalesce(on_hold_until, '-infinity') <= now()) or public.standing_of(r.player_id) <> 'ok' then
    perform public.deny('This player can''t join a team right now');
  end if;
  v_max := coalesce(t.max_players, 50);
  if (select count(*) from public.team_members where team_id = t.id and status = 'active') >= v_max then
    perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
      'or email hello@cricsplit.com to raise the limit', v_max));
  end if;
  -- Marked approved first: the "Added to" bell then says the request was approved.
  update public.team_join_requests set status = 'approved', decided_at = now() where id = r.id;
  insert into public.team_members (team_id, player_id) values (t.id, r.player_id)
  on conflict (team_id, player_id) do update set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- Keeping requests in step
-- -----------------------------------------------------------------------------
-- As before, plus: "approved your request" when that's how he got in.
create or replace function public.notify_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_team text := (select name from public.teams where id = new.team_id); v_by text;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'removed') then
    v_by := (select public.notif_first_name(public.me()));
    if exists (select 1 from public.team_join_requests where team_id = new.team_id and player_id = new.player_id
                and status = 'approved' and decided_at = now()) then
      perform public.notify(new.player_id, 'team_added', 'You''re in ' || v_team,
        coalesce(v_by || ' approved your request to join.', 'Your request to join was approved.'),
        '/teams/' || new.team_id, new.team_id);
    else
      perform public.notify(new.player_id, 'team_added', 'Added to ' || v_team,
        coalesce(v_by || ' added you to the team.', 'You were added to the team.'),
        '/teams/' || new.team_id, new.team_id);
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'removed' then
    perform public.notify(new.player_id, 'team_removed', 'Removed from ' || v_team,
      'You''re no longer in this team. Anything you owe it still counts.', '/teams/' || new.team_id, new.team_id);
  end if;
  return null;
end;
$$;

-- Added by number while his request was waiting: nothing left to answer. (Runs after notify_member, by name.)
create function public.settle_join_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' then
    update public.team_join_requests set status = 'approved', decided_at = now()
     where team_id = new.team_id and player_id = new.player_id and status = 'pending';
  end if;
  return null;
end;
$$;
create trigger settle_join_request after insert or update of status on public.team_members
  for each row execute function public.settle_join_request();

-- A deleted account's requests go with it.
create function public.forget_join_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.team_join_requests where player_id = new.id;
  end if;
  return null;
end;
$$;
create trigger forget_join_requests after update of deleted_at on public.profiles
  for each row execute function public.forget_join_requests();

-- Nightly: dead links, requests nobody answered in 30 days, and answers older than 90 days.
create function public.cron_forget_join_requests() returns void
language sql security definer set search_path = public as $$
  delete from public.team_join_links where expires_at < now();
  delete from public.team_join_requests
   where (status = 'pending' and asked_at < now() - interval '30 days')
      or (status <> 'pending' and decided_at < now() - interval '90 days');
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
do $f$
declare f text;
begin
  foreach f in array array['settle_join_request()', 'forget_join_requests()', 'cron_forget_join_requests()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['team_join_link(uuid)', 'share_join_link(uuid)', 'stop_join_link(uuid)', 'ask_to_join(text)',
    'my_join_requests()', 'team_join_requests_list(uuid)', 'answer_join_request(uuid, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $f$;
-- The only one a logged-out visitor may call: a team's name and logo, for someone who has its link.
revoke execute on function public.join_link_info(text) from public;
grant execute on function public.join_link_info(text) to anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-join-requests';
  perform cron.schedule('cricsplit-join-requests', '35 22 * * *', 'select public.cron_forget_join_requests()');
exception when others then
  raise notice 'Join request clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- Who's playing (owner, 19 Dec 2026; docs/NEXT-BUILDS.md W28, part 1).
--
--  * Before a match the captain asks who's playing. Players answer In, Out or Maybe until the reply-by time; after it
--    only the captain can change answers. He can answer for a player at any time (the answer then says so).
--  * Admin switch "Captains can ask who's playing" (availability_open), OFF by default. While off, the database refuses
--    asking, changing, cancelling and answering, and shows nothing. Nothing is deleted; it all comes back when switched on.
--  * Only current players of the team see a question, its names and counts. No phone numbers, dues or Form anywhere.
--  * An answer makes nobody owe money. Answers live in their own table, never in match_participants (that list decides
--    who shares the costs). The captain or treasurer makes the match, with the players he ticks, through create_match.
--  * Limits: 3 open questions per team; 10 questions a day per captain; 200 answers an hour per person.
--  * Bells: asked and cancelled. No WhatsApp.
--  * Questions and their answers are deleted 30 days after the match date.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open', 'reverse_open',
                 'availability_open'));
insert into public.app_settings (key, on_value) values ('availability_open', false) on conflict (key) do nothing;

create table public.availability_questions (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  opponent     text not null,
  venue        text not null,
  match_date   date not null,
  start_time   time not null,
  needed       int  not null default 11 check (needed between 2 and 30),
  reply_by     timestamptz not null,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  -- The match made from it. A deleted draft opens the question again.
  match_id     uuid unique references public.matches (id) on delete set null
);
create index on public.availability_questions (team_id, match_date);
create index on public.availability_questions (match_date);
create index on public.availability_questions (created_by);
alter table public.availability_questions enable row level security;
revoke all on public.availability_questions from anon, authenticated;

create table public.availability_answers (
  question_id uuid not null references public.availability_questions (id) on delete cascade,
  player_id   uuid not null references public.profiles (id) on delete cascade,
  answer      text not null check (answer in ('in', 'out', 'maybe')),
  by_captain  boolean not null default false,
  -- When this answer was first given: saying the same thing again keeps it.
  answered_at timestamptz not null default now(),
  primary key (question_id, player_id)
);
create index on public.availability_answers (player_id);
alter table public.availability_answers enable row level security;
revoke all on public.availability_answers from anon, authenticated;

insert into public.rate_limits (action, max_count, per) values
  ('ask_availability', 10, interval '1 day'), ('answer_availability', 200, interval '1 hour')
on conflict (action) do nothing;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back', 'join_request', 'join_declined', 'availability_asked', 'availability_cancelled'));

-- -----------------------------------------------------------------------------
-- Helpers (database only)
-- -----------------------------------------------------------------------------
-- Is the feature on? (A missing row counts as off.)
create function public.availability_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'availability_open'), false)
$$;

create function public.require_availability() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.availability_allowed() then perform public.deny('Who''s playing is switched off right now'); end if;
end;
$$;

-- "Sat 26 Dec, 7:30 am".
create function public.availability_when(p_date date, p_time time) returns text
language sql immutable set search_path = public as $$
  select to_char(p_date + p_time, 'Dy FMDD Mon, FMHH12:MI ') || lower(to_char(p_date + p_time, 'AM'))
$$;

-- The same checks for asking and changing. p_old: the reply-by time already saved (may stay, even once passed).
create function public.check_availability(p_date date, p_time time, p_needed int, p_reply_by timestamptz, p_old timestamptz)
returns void
language plpgsql stable security definer set search_path = public as $$
declare v_start timestamptz := (p_date + p_time) at time zone 'Asia/Kolkata';
begin
  if p_date is null or p_time is null then raise exception 'Pick the match date and start time'; end if;
  if v_start <= now() then raise exception 'Pick a match that hasn''t started yet'; end if;
  if p_date > (now() at time zone 'Asia/Kolkata')::date + 180 then raise exception 'Pick a date in the next 6 months'; end if;
  if p_needed is null or p_needed not between 2 and 30 then raise exception 'Players needed must be between 2 and 30'; end if;
  if p_reply_by is null then raise exception 'Pick when players should reply by'; end if;
  if p_reply_by > v_start then raise exception 'The reply-by time must be before the match starts'; end if;
  if p_reply_by <= now() and p_reply_by is distinct from p_old then
    raise exception 'Pick a reply-by time that hasn''t passed';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- The captain: ask, change, cancel
-- -----------------------------------------------------------------------------
create function public.ask_availability(
  p_team uuid, p_opponent text, p_venue text, p_match_date date, p_start_time time, p_needed int, p_reply_by timestamptz
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me(); t public.teams; v_id uuid; v_opponent text; v_venue text; p uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can ask who''s playing'); end if;
  perform public.require_availability();
  -- Locked, so a double tap can't ask twice or pass the limit.
  select * into t from public.teams where id = p_team for update;
  if t.closed_at is not null then raise exception 'This team is closed. Reopen it to ask who''s playing'; end if;
  v_opponent := public.clean_team_name(p_opponent, 'The opponent''s name');
  v_venue := public.clean_ground(p_venue);
  perform public.check_availability(p_match_date, p_start_time, p_needed, p_reply_by, null);
  if exists (select 1 from public.availability_questions where team_id = p_team and cancelled_at is null and match_id is null
              and match_date = p_match_date and start_time = p_start_time and lower(opponent) = lower(v_opponent)) then
    raise exception 'You''ve already asked about this match';
  end if;
  if (select count(*) from public.availability_questions where team_id = p_team and cancelled_at is null
        and match_id is null and match_date >= v_today) >= 3 then
    raise exception 'You can ask about 3 matches at a time. Call one off first';
  end if;
  perform public.rate_limit('ask_availability');
  insert into public.availability_questions (team_id, opponent, venue, match_date, start_time, needed, reply_by, created_by)
  values (p_team, v_opponent, v_venue, p_match_date, p_start_time, p_needed, p_reply_by, v_me) returning id into v_id;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (p_team, v_me, 'availability_asked', 'availability_questions', v_id, '{}');
  for p in select player_id from public.team_members where team_id = p_team and status = 'active' loop
    perform public.notify(p, 'availability_asked', 'Are you playing? ' || t.name || ' vs ' || v_opponent,
      public.availability_when(p_match_date, p_start_time) || ' at ' || v_venue || '. Reply by '
        || public.india_time(p_reply_by) || '.', '/playing/' || v_id, p_team);
  end loop;
  return v_id;
end;
$$;

create function public.change_availability(
  p_question uuid, p_opponent text, p_venue text, p_match_date date, p_start_time time, p_needed int, p_reply_by timestamptz
) returns void
language plpgsql security definer set search_path = public as $$
declare q public.availability_questions;
begin
  perform public.require_me();
  select * into q from public.availability_questions where id = p_question for update;
  if not found or not public.is_captain(q.team_id) then perform public.deny('Only the captain can change this'); end if;
  perform public.require_availability();
  if q.cancelled_at is not null then raise exception 'You called this match off. Ask again instead'; end if;
  if q.match_id is not null then raise exception 'The match is already made. Change it there'; end if;
  if exists (select 1 from public.teams where id = q.team_id and closed_at is not null) then raise exception 'This team is closed'; end if;
  perform public.check_availability(p_match_date, p_start_time, p_needed, p_reply_by, q.reply_by);
  update public.availability_questions
     set opponent = public.clean_team_name(p_opponent, 'The opponent''s name'), venue = public.clean_ground(p_venue),
         match_date = p_match_date, start_time = p_start_time, needed = p_needed, reply_by = p_reply_by
   where id = q.id;
end;
$$;

-- A second tap does nothing.
create function public.cancel_availability(p_question uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q public.availability_questions; v_team text; p uuid;
begin
  perform public.require_me();
  select * into q from public.availability_questions where id = p_question for update;
  if not found or not public.is_captain(q.team_id) then perform public.deny('Only the captain can call this off'); end if;
  perform public.require_availability();
  if q.match_id is not null then raise exception 'The match is already made. Delete it there if it isn''t happening'; end if;
  if q.cancelled_at is not null then return; end if;
  update public.availability_questions set cancelled_at = now() where id = q.id;
  insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
  values (q.team_id, public.me(), 'availability_cancelled', 'availability_questions', q.id, '{}');
  -- An old question he is only tidying away tells nobody.
  if q.match_date < (now() at time zone 'Asia/Kolkata')::date then return; end if;
  select name into v_team from public.teams where id = q.team_id;
  for p in select player_id from public.team_members where team_id = q.team_id and status = 'active' loop
    perform public.notify(p, 'availability_cancelled', 'Called off: ' || v_team || ' vs ' || q.opponent,
      public.availability_when(q.match_date, q.start_time) || ' at ' || q.venue || ' isn''t happening.',
      '/playing/' || q.id, q.team_id);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Answering: a player for himself until the reply-by time; the captain for anyone, until the match is made
-- -----------------------------------------------------------------------------
create function public.answer_availability(p_question uuid, p_answer text, p_player uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.require_me(); v_player uuid := coalesce(p_player, v_me);
  q public.availability_questions; v_captain boolean;
begin
  perform public.require_availability();
  -- Shared lock: an answer can't slip in while the match is being made or the question cancelled.
  select * into q from public.availability_questions where id = p_question for share;
  if not found or not exists (select 1 from public.team_members where team_id = q.team_id and player_id = v_me and status = 'active') then
    perform public.deny('Only players in this team can answer');
  end if;
  v_captain := public.is_captain(q.team_id);
  if v_player <> v_me and not v_captain then perform public.deny('Only the captain can answer for someone else'); end if;
  if not exists (select 1 from public.team_members where team_id = q.team_id and player_id = v_player and status = 'active') then
    perform public.deny('That player isn''t in this team');
  end if;
  if p_answer is null or p_answer not in ('in', 'out', 'maybe') then raise exception 'Pick In, Out or Maybe'; end if;
  if q.cancelled_at is not null then raise exception 'The captain called this match off'; end if;
  if q.match_id is not null then raise exception 'The match is already made, so answers are closed'; end if;
  if exists (select 1 from public.teams where id = q.team_id and closed_at is not null) then raise exception 'This team is closed'; end if;
  if not v_captain and now() > q.reply_by then
    raise exception 'Replies closed on %. Tell your captain if your answer has changed', public.india_time(q.reply_by);
  end if;
  perform public.rate_limit('answer_availability');
  insert into public.availability_answers as a (question_id, player_id, answer, by_captain)
  values (q.id, v_player, p_answer, v_player <> v_me)
  on conflict (question_id, player_id) do update
    set answer = excluded.answer, by_captain = excluded.by_captain,
        answered_at = case when a.answer = excluded.answer then a.answered_at else now() end;
end;
$$;

-- -----------------------------------------------------------------------------
-- Reading: current players of the team only
-- -----------------------------------------------------------------------------
-- Open questions in one team, or (p_team null) in all my teams. The captain and treasurer also keep seeing their own
-- team's after the match date, until the match is made (asked by team only, so Home stays short).
create function public.my_availability(p_team uuid default null)
returns table (id uuid, team_id uuid, team_name text, opponent text, venue text, match_date date, start_time time,
               needed int, reply_by timestamptz, my_answer text, in_count int, out_count int, maybe_count int, waiting_count int)
language sql stable security definer set search_path = public as $$
  select q.id, q.team_id, t.name, q.opponent, q.venue, q.match_date, q.start_time, q.needed, q.reply_by,
         max(a.answer) filter (where m.player_id = public.me()),
         (count(*) filter (where a.answer = 'in'))::int, (count(*) filter (where a.answer = 'out'))::int,
         (count(*) filter (where a.answer = 'maybe'))::int, (count(*) filter (where a.answer is null))::int
    from public.availability_questions q
    join public.teams t on t.id = q.team_id and t.closed_at is null
    join public.team_members mine on mine.team_id = q.team_id and mine.player_id = public.me() and mine.status = 'active'
    join public.team_members m on m.team_id = q.team_id and m.status = 'active'
    left join public.availability_answers a on a.question_id = q.id and a.player_id = m.player_id
   where public.availability_allowed() and q.cancelled_at is null and q.match_id is null
     and (p_team is null or q.team_id = p_team)
     and (q.match_date >= (now() at time zone 'Asia/Kolkata')::date or (p_team is not null and public.is_manager(q.team_id)))
   group by q.id, t.name
   order by q.match_date, q.start_time, q.created_at
$$;

-- One question with everyone's answer. {"found": false} for anyone else, a wrong id, or while switched off: they can't be
-- told apart.
create function public.availability_question(p_question uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q public.availability_questions; t public.teams; v_me uuid := public.me();
begin
  select * into q from public.availability_questions where id = p_question;
  if not found or v_me is null or not public.availability_allowed()
     or not exists (select 1 from public.team_members where team_id = q.team_id and player_id = v_me and status = 'active') then
    return jsonb_build_object('found', false);
  end if;
  select * into t from public.teams where id = q.team_id;
  return jsonb_build_object('found', true, 'id', q.id, 'team_id', q.team_id, 'team_name', t.name, 'opponent', q.opponent,
    'venue', q.venue, 'match_date', q.match_date, 'start_time', q.start_time, 'needed', q.needed, 'reply_by', q.reply_by,
    'replies_open', now() <= q.reply_by, 'me', v_me,
    'state', case when q.cancelled_at is not null then 'cancelled' when q.match_id is not null then 'made'
                  when t.closed_at is not null then 'closed' else 'open' end,
    'match_id', case when public.is_manager(q.team_id) then q.match_id end,
    'is_captain', public.is_captain(q.team_id), 'is_manager', public.is_manager(q.team_id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('player_id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url,
                         'answer', a.answer, 'by_captain', coalesce(a.by_captain, false)) order by lower(p.full_name), p.id), '[]')
                  from public.team_members m join public.profiles p on p.id = m.player_id
                  left join public.availability_answers a on a.question_id = q.id and a.player_id = m.player_id
                 where m.team_id = q.team_id and m.status = 'active'));
end;
$$;

-- -----------------------------------------------------------------------------
-- The match: the usual draft, made by create_match with the players ticked there, and the question closes
-- -----------------------------------------------------------------------------
create function public.create_match_from_question(
  p_question uuid, p_match_date date, p_opponent text, p_venue text, p_players uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare q public.availability_questions; v_match uuid;
begin
  select * into q from public.availability_questions where id = p_question for update;
  if not found or not public.is_manager(q.team_id) then perform public.deny('Only the captain or treasurer can create matches'); end if;
  if q.match_id is not null then raise exception 'This match was already made'; end if;
  if q.cancelled_at is not null then raise exception 'This match was called off. Use New match instead'; end if;
  v_match := public.create_match(q.team_id, p_match_date, p_opponent, p_venue, p_players);
  update public.availability_questions set match_id = v_match where id = q.id;
  return v_match;
end;
$$;

-- -----------------------------------------------------------------------------
-- Clean-up
-- -----------------------------------------------------------------------------
-- A deleted account's answers go with it.
create function public.forget_availability() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.availability_answers where player_id = new.id;
  return null;
end;
$$;
create trigger forget_availability after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.forget_availability();

-- Nightly: questions (and their answers) 30 days after the match date.
create function public.cron_forget_availability() returns void
language sql security definer set search_path = public as $$
  delete from public.availability_questions where match_date < (now() at time zone 'Asia/Kolkata')::date - 30;
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
do $f$
declare f text;
begin
  foreach f in array array['availability_allowed()', 'require_availability()', 'availability_when(date, time)',
    'check_availability(date, time, int, timestamptz, timestamptz)', 'forget_availability()', 'cron_forget_availability()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['ask_availability(uuid, text, text, date, time, int, timestamptz)',
    'change_availability(uuid, text, text, date, time, int, timestamptz)', 'cancel_availability(uuid)',
    'answer_availability(uuid, text, uuid)', 'my_availability(uuid)', 'availability_question(uuid)',
    'create_match_from_question(uuid, date, text, text, uuid[])'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $f$;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-availability';
  perform cron.schedule('cricsplit-availability', '40 22 * * *', 'select public.cron_forget_availability()');
exception when others then
  raise notice 'Who''s playing clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- 20 Dec 2026 (owner, W29): the launch rules.
-- 1. One team per person: captain or treasurer of only one open team (switch one_team_only, ON).
--    Playing in other teams is unlimited. Closing a team frees the slot. Exempt: the admin's own account,
--    and the admin's Make captain and Merge. Nobody loses a role he already has.
-- 2. 30 current players per team unless the admin set another limit (was 50).
-- 3. Switch give_up_open, OFF: captains can only Forgive. Old Give ups stay and can still be settled.
-- =============================================================================

alter table public.app_settings drop constraint app_settings_key_check;
alter table public.app_settings add constraint app_settings_key_check
  check (key in ('teams_open', 'matches_open', 'signups_open', 'last_seen_captains', 'advance_open', 'reverse_open',
                 'availability_open', 'one_team_only', 'give_up_open'));
insert into public.app_settings (key, on_value) values ('one_team_only', true), ('give_up_open', false)
  on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 1. One team per person
-- -----------------------------------------------------------------------------

-- Is he captain or treasurer of an open team (other than p_except)? Internal.
create function public.runs_open_team(p_player uuid, p_except uuid) returns boolean
language sql volatile security definer set search_path = public as $$
  select exists (select 1 from public.teams
                  where closed_at is null and p_player in (captain_id, treasurer_id) and id is distinct from p_except)
$$;
revoke execute on function public.runs_open_team(uuid, uuid) from public, anon, authenticated;

-- For the "New team" buttons: would the one-team rule stop me?
create function public.one_team_stops_me() returns boolean
language sql volatile security definer set search_path = public as $$
  select public.app_open('one_team_only') and not public.is_admin_account()
     and public.me() is not null and public.runs_open_team(public.me(), null)
$$;
revoke execute on function public.one_team_stops_me() from public, anon;
grant execute on function public.one_team_stops_me() to authenticated;

-- The rule itself: whenever someone gets a role in an open team, or a closed team opens again.
-- Moving between captain and treasurer of the same team is always fine (a ban hands over that way).
create function public.guard_one_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if new.closed_at is not null or not public.app_open('one_team_only')
     or coalesce(current_setting('cricsplit.admin_roles', true), '') = '1' then
    return new;
  end if;
  for p in
    select distinct pr.id, split_part(pr.full_name, ' ', 1) as first_name
      from public.profiles pr
     where pr.id in (new.captain_id, new.treasurer_id) and not pr.is_admin
     order by pr.id
  loop
    if tg_op = 'UPDATE' and old.closed_at is null and (p.id = old.captain_id or p.id is not distinct from old.treasurer_id) then
      continue;
    end if;
    -- One at a time per person, so two requests at the same moment can't both pass.
    perform pg_advisory_xact_lock(hashtextextended('one_team:' || p.id::text, 0));
    if public.runs_open_team(p.id, new.id) then
      if p.id = public.me() then
        raise exception 'You already run another team. For now, one person can be captain or treasurer of only one open team';
      elsif tg_op = 'UPDATE' and old.closed_at is not null then
        raise exception '% already runs another team. Remove him as treasurer first, then reopen this team', p.first_name;
      end if;
      raise exception '% already runs another team. For now, one person can be captain or treasurer of only one open team', p.first_name;
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.guard_one_team() from public, anon, authenticated;
create trigger guard_one_team before insert or update of captain_id, treasurer_id, closed_at on public.teams
  for each row execute function public.guard_one_team();

-- As before, plus: the admin may go past the rule.
create or replace function public.admin_set_captain(p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_old uuid;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player and status = 'active') then
    raise exception 'The new captain must be an active member of the team';
  end if;
  select captain_id into v_old from public.teams where id = p_team;
  perform set_config('cricsplit.admin_roles', '1', true);
  update public.teams
     set captain_id = p_player,
         treasurer_id = case when treasurer_id = p_player then null else treasurer_id end
   where id = p_team;
  perform set_config('cricsplit.admin_roles', '', true);
  perform public.admin_log(p_team, 'admin_set_captain', 'team', p_team, jsonb_build_object('from', v_old, 'to', p_player));
end;
$$;

create or replace function public.admin_merge_players(p_keep uuid, p_remove uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  perform set_config('cricsplit.admin_roles', '1', true);
  perform public.merge_profiles(p_keep, p_remove, 'admin_merge_players');
  perform set_config('cricsplit.admin_roles', '', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. 30 players per team
-- -----------------------------------------------------------------------------

-- The one place the usual limit is written.
create function public.default_team_max() returns int
language sql immutable set search_path = public as $$ select 30 $$;
revoke execute on function public.default_team_max() from public, anon;
grant execute on function public.default_team_max() to authenticated;

-- The next three are as before, with the limit read from default_team_max().
create or replace function public.add_player(p_team uuid, p_full_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me      uuid := public.require_me();
  v_phone   text := public.normalize_phone(p_phone);
  v_captain boolean := public.is_captain(p_team);
  v_admin   boolean := public.is_admin();
  v_player  uuid;
  v_was     public.member_status;
  v_max     int;
  v_until   timestamptz;
  v_hour    public.rate_limits;
  v_day     public.rate_limits;
begin
  if not (v_captain or v_admin) then perform public.deny('Only the captain can add players'); end if;
  if exists (select 1 from public.teams where id = p_team and closed_at is not null) then
    raise exception 'This team is closed. Reopen it to add players';
  end if;

  select id into v_player from public.profiles where phone = v_phone;
  if v_player is not null then
    select status into v_was from public.team_members where team_id = p_team and player_id = v_player;
  end if;

  -- Limits, only when this really adds someone (not the captain himself, not the admin).
  if v_was is distinct from 'active' and v_player is distinct from v_me and not v_admin then
    select coalesce(max_players, public.default_team_max()) into v_max from public.teams where id = p_team;
    if (select count(*) from public.team_members where team_id = p_team and status = 'active') >= v_max then
      perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
        'or email hello@cricsplit.com to raise the limit', v_max));
    end if;
    v_until := public.adding_paused_until(v_me);
    if v_until is not null then
      perform public.deny('Adding players is paused until ' || public.india_time(v_until)
        || ': 3 numbers you added today couldn''t get WhatsApp messages. Check the numbers with your players');
    end if;
    select * into v_hour from public.rate_limits where action = 'add_player';
    select * into v_day from public.rate_limits where action = 'add_player_day';
    if v_hour.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_hour.per) >= v_hour.max_count then
      perform public.deny(format('You can add up to %s players an hour. Please try again a little later', v_hour.max_count));
    end if;
    if v_day.action is not null and (select count(*) from public.rate_events
        where actor = v_me and action = 'add_player' and at > now() - v_day.per) >= v_day.max_count then
      perform public.deny(format('You can add up to %s players a day. Please try again tomorrow', v_day.max_count));
    end if;
    insert into public.rate_events (actor, action) values (v_me, 'add_player');
  end if;

  if v_player is null then
    insert into public.profiles (full_name, phone, created_by)
    values (btrim(p_full_name), v_phone, v_me)
    returning id into v_player;
  end if;

  insert into public.team_members (team_id, player_id) values (p_team, v_player)
  on conflict (team_id, player_id) do update
    set status = 'active', left_at = null
    where public.team_members.status = 'removed';

  if not v_captain and v_was is distinct from 'active' then
    perform public.admin_log(p_team, 'admin_add_player', 'team_members', v_player,
      jsonb_build_object('name', (select full_name from public.profiles where id = v_player)));
  end if;
  return v_player;
end;
$$;

create or replace function public.add_player_allowance(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_max int;
begin
  if not (public.is_captain(p_team) or public.is_admin()) then perform public.deny('Only the captain can add players'); end if;
  select coalesce(max_players, public.default_team_max()) into v_max from public.teams where id = p_team;
  return jsonb_build_object(
    'team_max', v_max,
    'team_default', public.default_team_max(),
    'team_count', (select count(*) from public.team_members where team_id = p_team and status = 'active'),
    'hour_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 hour')),
    'day_left', greatest(0, (select max_count from public.rate_limits where action = 'add_player_day')
      - (select count(*) from public.rate_events where actor = v_me and action = 'add_player' and at > now() - interval '1 day')),
    'paused_until', public.adding_paused_until(v_me));
end;
$$;

create or replace function public.answer_join_request(p_request uuid, p_approve boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.team_join_requests; t public.teams; v_max int;
begin
  perform public.require_me();
  select * into r from public.team_join_requests where id = p_request;
  if not found or not public.is_captain(r.team_id) then perform public.deny('Only the captain can answer this'); end if;
  -- The team first (as share_join_link does), so two approvals can't both take the last place.
  select * into t from public.teams where id = r.team_id for update;
  select * into r from public.team_join_requests where id = p_request for update;
  if not found or r.status <> 'pending' then return false; end if;

  if not coalesce(p_approve, false) then
    update public.team_join_requests set status = 'declined', decided_at = now() where id = r.id;
    perform public.notify(r.player_id, 'join_declined', 'Your request to join ' || t.name || ' wasn''t accepted', '', null, t.id);
    return true;
  end if;

  if t.closed_at is not null then raise exception 'This team is closed. Reopen it to add players'; end if;
  if not exists (select 1 from public.profiles where id = r.player_id and deleted_at is null
                  and coalesce(on_hold_until, '-infinity') <= now()) or public.standing_of(r.player_id) <> 'ok' then
    perform public.deny('This player can''t join a team right now');
  end if;
  v_max := coalesce(t.max_players, public.default_team_max());
  if (select count(*) from public.team_members where team_id = t.id and status = 'active') >= v_max then
    perform public.deny(format('This team already has %s players, the most allowed. Remove someone who has left, '
      'or email hello@cricsplit.com to raise the limit', v_max));
  end if;
  -- Marked approved first: the "Added to" bell then says the request was approved.
  update public.team_join_requests set status = 'approved', decided_at = now() where id = r.id;
  insert into public.team_members (team_id, player_id) values (t.id, r.player_id)
  on conflict (team_id, player_id) do update set status = 'active', left_at = null
    where public.team_members.status = 'removed';
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Give up, behind a switch
-- -----------------------------------------------------------------------------

-- A missing row counts as off.
create function public.give_up_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select on_value from public.app_settings where key = 'give_up_open'), false)
$$;
revoke execute on function public.give_up_allowed() from public, anon;
grant execute on function public.give_up_allowed() to authenticated;

-- As 20261114150000, plus the switch.
create or replace function public.write_off_dues(
  p_team uuid, p_player uuid, p_reason text, p_kind text default 'give_up',
  p_cover text default null, p_bearer uuid default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_balance bigint;
  v_payment uuid;
  v_name text;
  v_left bigint;
  v_cover bigint;
  v_exp uuid;
  w record;
begin
  if not public.is_captain(p_team) then perform public.deny('Only the captain can write off dues'); end if;
  if p_kind is null or p_kind not in ('forgive', 'give_up') then raise exception 'Choose Forgive or Give up'; end if;
  if p_kind = 'give_up' and not public.give_up_allowed() then
    raise exception 'Give up is switched off for now. You can forgive the dues instead, or wait until they pay';
  end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for the write-off'; end if;
  if p_cover is not null and p_cover not in ('player', 'team') then raise exception 'Choose who covers it'; end if;
  if p_cover = 'player' and p_bearer is null then raise exception 'Choose the player who covers it'; end if;
  select balance_paise into v_balance from public.balances_for(p_team, p_player);
  if v_balance is null or v_balance <= 0 then raise exception 'This player owes nothing to the team'; end if;

  if p_cover = 'player' and not exists (
       select 1 from public.write_off_cover_options(p_team, p_player) o where o.player_id = p_bearer) then
    raise exception 'That player didn''t play in every match being written off. Choose Share with the team instead';
  end if;

  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by,
     write_off_kind, covered_by)
  values
    (p_team, p_player, v_balance, 'in', 'write_off', btrim(p_reason), 'confirmed', now(), public.me(), now(), public.me(),
     p_kind, p_cover)
  returning id into v_payment;

  if p_cover is not null then
    select full_name into v_name from public.profiles where id = p_player;
    v_left := v_balance;
    for w in select x.match_id, x.left_paise,
                    row_number() over (order by m.match_date, m.created_at, x.match_id) as n,
                    count(*) over () as total
             from public.write_off_portions(p_team, p_player) x join public.matches m on m.id = x.match_id
             order by m.match_date, m.created_at, x.match_id loop
      exit when v_left <= 0;
      -- The last match also takes anything not tied to a match (rare).
      v_cover := case when w.n = w.total then v_left else least(w.left_paise, v_left) end;
      v_left := v_left - v_cover;
      insert into public.expenses
        (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by, cover_for)
      values
        (w.match_id, p_team, v_cover, 'other', left('Covers ' || v_name || '''s written-off share', 200), p_player,
         case when p_cover = 'player' then 'single'::public.split_type else 'selected'::public.split_type end,
         public.me(), v_payment)
      returning id into v_exp;
      if p_cover = 'player' then
        insert into public.expense_shares (expense_id, player_id) values (v_exp, p_bearer);
      else
        insert into public.expense_shares (expense_id, player_id)
        select v_exp, mp.player_id from public.match_participants mp
        where mp.match_id = w.match_id and mp.player_id <> p_player and not mp.waived;
        if not found then raise exception 'Nobody else played that match to share it with. Choose a player instead'; end if;
      end if;
      perform public.resplit_expense(v_exp);
    end loop;
    perform public.refresh_pay_grade(p_player);
  end if;

  perform public.refresh_hold(p_player);
  perform public.try_complete_deletion(p_player);
  return v_balance;
end;
$$;

-- =============================================================================
-- Team requests (owner, GO 20 Dec 2026; docs/NEXT-BUILDS.md W30).
--
--  * While "Anyone can start a team" (teams_open) is off, a logged-in person can ask to start one: team name, city,
--    roughly how many players, how he heard of CricSplit. Only the admin answers.
--  * Three answers: Approve, Not yet (the waiting list; approve or decline later) and Decline (always with a reason).
--    He hears by bell, and by WhatsApp and email (queued in account_notices, sent by our server).
--  * An approval starts ONE team. It gets him past the switch only: holds, the admin's per-player block and the
--    one-team rule still apply. It doesn't expire.
--  * One open request at a time, and at most 3 in 30 days.
--  * Not to be mixed up with team_join_requests (W27), which is a player asking a captain to join his team.
-- Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create table public.team_start_requests (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  team_name  text not null check (length(team_name) between 2 and 40),
  city       text not null check (length(city) between 2 and 40),
  players    int not null check (players between 2 and 200),
  heard      text not null check (heard in ('friend', 'captain', 'whatsapp', 'search', 'social', 'other')),
  status     text not null default 'pending' check (status in ('pending', 'waitlisted', 'approved', 'declined')),
  reason     text check (length(reason) <= 200),
  asked_at   timestamptz not null default now(),
  decided_at timestamptz,
  -- When the approval was used to start a team.
  used_at    timestamptz,
  check ((status = 'declined') = (reason is not null)),
  check (used_at is null or status = 'approved')
);
-- One at a time: waiting, on the list, or approved and not used yet.
create unique index team_start_requests_one_open on public.team_start_requests (player_id)
  where status in ('pending', 'waitlisted') or (status = 'approved' and used_at is null);
create index on public.team_start_requests (player_id, asked_at);
create index on public.team_start_requests (status, asked_at);
alter table public.team_start_requests enable row level security;   -- no policies: only through the functions below
revoke all on public.team_start_requests from anon, authenticated;

-- -----------------------------------------------------------------------------
-- New kinds: the bell, the message queue and the message log
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'match_finalized', 'fee_waived',
  'dues_reminder', 'payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received',
  'payment_reversed', 'payment_restored', 'payment_recorded', 'write_off', 'amount_changed', 'adjustment_questioned',
  'question_answered', 'account_changed', 'dispute_raised', 'report_closed', 'proof_viewed', 'owed_back',
  'payment_taken_back', 'join_request', 'join_declined', 'availability_asked', 'availability_cancelled',
  'team_request', 'team_request_approved', 'team_request_waitlisted', 'team_request_declined'));

alter table public.account_notices drop constraint account_notices_kind_check;
alter table public.account_notices add constraint account_notices_kind_check
  check (kind in ('upi_changed', 'upi_removed', 'phone_changed', 'email_changed', 'email_added', 'new_login',
                  'warning', 'hold', 'ban', 'hold_lifted', 'ban_lifted',
                  'team_request_approved', 'team_request_waitlisted', 'team_request_declined'));

alter table public.message_log drop constraint message_log_template_check;
alter table public.message_log add constraint message_log_template_check
  check (template in ('payment_approved', 'dues_reminder', 'team_invite', 'amount_changed', 'account_changed',
                      'payment_not_received', 'match_due', 'payment_recorded', 'money_sent', 'money_sent_screenshot',
                      'match_owed', 'team_request_approved', 'team_request_waitlisted', 'team_request_declined'));

-- As before, but a team request's messages are logged under their own name.
create or replace function public.log_account_notice(
  p_notice bigint, p_channel text, p_status text, p_detail text default null, p_key text default null,
  p_meta_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid; v_kind text;
begin
  select player_id, kind into v_player, v_kind from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or v_player = public.me()) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values (case when v_kind like 'team\_request\_%' then v_kind else 'account_changed' end, p_channel, v_player, p_status,
          left(p_detail, 300), case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;

-- -----------------------------------------------------------------------------
-- The person asking
-- -----------------------------------------------------------------------------
-- Why he can't send a request now, or null if he can. Internal.
create function public.team_start_problem(p_player uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare p public.profiles; v_third timestamptz;
begin
  select * into p from public.profiles where id = p_player and deleted_at is null;
  if not found or p.phone is null or p.history_consent_at is null then
    return 'Finish setting up your account first, then ask to start a team';
  end if;
  if p.suspended_until > now() then return public.hold_message(p.suspended_until); end if;
  if p.banned_at is not null or p.on_hold_until > now() then
    return 'Your account is on hold, so you can''t ask to start a team right now';
  end if;
  if not p.can_create_teams then return 'You can''t start new teams. Ask the admin if you need one'; end if;
  if public.app_open('one_team_only') and public.runs_open_team(p_player, null) then
    return 'You already run a team. For now, one person can be captain or treasurer of only one open team';
  end if;
  select asked_at into v_third from public.team_start_requests
   where player_id = p_player and asked_at > now() - interval '30 days' order by asked_at desc offset 2 limit 1;
  if v_third is not null then
    return 'You''ve sent 3 requests in 30 days, the most allowed. You can send another from '
      || to_char((v_third + interval '30 days') at time zone 'Asia/Kolkata', 'FMDD Mon');
  end if;
  return null;
end;
$$;

-- For the Start a team page: where his latest request stands, and whether he can send one.
create function public.my_team_start() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_me uuid := public.me(); r public.team_start_requests;
begin
  if v_me is null then return jsonb_build_object('state', 'none', 'problem', null); end if;
  select * into r from public.team_start_requests where player_id = v_me order by asked_at desc, id limit 1;
  -- A used approval is finished: he may ask again once he no longer runs a team.
  if not found or r.used_at is not null then
    return jsonb_build_object('state', 'none', 'problem', public.team_start_problem(v_me));
  end if;
  return jsonb_build_object('state', r.status, 'team_name', r.team_name, 'reason', r.reason, 'asked_at', r.asked_at,
    'problem', case when r.status = 'declined' then public.team_start_problem(v_me) end);
end;
$$;

-- For the Start a team buttons: do I have an approval I haven't used?
create function public.team_start_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_start_requests
                  where player_id = public.me() and status = 'approved' and used_at is null)
$$;

-- Returns 'pending' (sent now or before), or 'waitlisted' / 'approved' when he already has one open.
create function public.ask_to_start_team(p_team_name text, p_city text, p_players int, p_heard text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_open text; v_problem text; v_name text; v_city text; v_who text; a record;
begin
  -- One at a time per person, so a double tap sends one.
  perform pg_advisory_xact_lock(hashtextextended('team_start:' || v_me::text, 0));
  select status into v_open from public.team_start_requests
   where player_id = v_me and (status in ('pending', 'waitlisted') or (status = 'approved' and used_at is null));
  if found then return v_open; end if;
  if public.app_open('teams_open') or public.is_admin_account() then
    raise exception 'You don''t need to ask: you can start your team now. Refresh the page';
  end if;
  v_problem := public.team_start_problem(v_me);
  if v_problem is not null then perform public.deny(v_problem); end if;

  v_name := public.clean_team_name(p_team_name);
  v_city := public.clean_free_text(p_city, 40);
  if v_city is null or length(v_city) < 2 or v_city !~ '[A-Za-z]' then raise exception 'Enter your city'; end if;
  if public.has_link(v_city) then perform public.deny('Web links aren''t allowed here'); end if;
  if p_players is null or p_players not between 2 and 200 then
    raise exception 'Enter roughly how many players you have, from 2 to 200';
  end if;
  if p_heard is null or p_heard not in ('friend', 'captain', 'whatsapp', 'search', 'social', 'other') then
    raise exception 'Choose how you heard about CricSplit';
  end if;
  insert into public.team_start_requests (player_id, team_name, city, players, heard)
  values (v_me, v_name, v_city, p_players, p_heard);

  select coalesce(public.notif_text(full_name, 50), 'A player') into v_who from public.profiles where id = v_me;
  for a in select id from public.profiles where is_admin and deleted_at is null loop
    perform public.notify(a.id, 'team_request', v_who || ' wants to start ' || v_name,
      v_city || ', about ' || p_players || ' players.', '/admin/team-requests');
  end loop;
  return 'pending';
end;
$$;

-- -----------------------------------------------------------------------------
-- The admin: the list and the three answers
-- -----------------------------------------------------------------------------
create function public.admin_team_requests(p_filter text default 'open')
returns table (id uuid, player_id uuid, full_name text, avatar_url text, phone_masked text, team_name text, city text,
               players int, heard text, status text, reason text, asked_at timestamptz, decided_at timestamptz,
               used_at timestamptz, asked_before int, runs_team boolean, same_name jsonb)
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  return query
    select r.id, r.player_id, p.full_name, p.avatar_url, public.mask_phone(p.phone), r.team_name, r.city,
           r.players, r.heard, r.status, r.reason, r.asked_at, r.decided_at, r.used_at,
           (select count(*)::int from public.team_start_requests o where o.player_id = r.player_id and o.asked_at < r.asked_at),
           public.runs_open_team(r.player_id, null),
           -- Open teams with the same name, whatever the capitals, spaces and dots.
           coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name, 'captain', c.full_name) order by t.created_at)
                       from public.teams t join public.profiles c on c.id = t.captain_id
                      where t.closed_at is null and r.status in ('pending', 'waitlisted')
                        and regexp_replace(lower(t.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(r.team_name), '[^a-z0-9]', '', 'g')),
                    '[]'::jsonb)
      from public.team_start_requests r join public.profiles p on p.id = r.player_id
     where p.deleted_at is null and p.banned_at is null
       and case coalesce(p_filter, 'open') when 'open' then r.status = 'pending' when 'list' then r.status = 'waitlisted'
                else r.status in ('approved', 'declined') end
     -- Waiting: the oldest first. Answered: the newest first.
     order by case when r.status in ('pending', 'waitlisted') then r.asked_at end, r.decided_at desc
     limit 200;
end;
$$;

-- The ready-made reasons (the same words are in shared/team-requests.ts; a unit test compares them).
create function public.team_decline_text(p_key text) returns text
language sql immutable set search_path = public as $$
  select case p_key
    when 'exists' then 'Your team is already on CricSplit. Ask your captain to add you.'
    when 'details' then 'We couldn''t confirm your team''s details.'
    when 'test' then 'This looks like a duplicate or test request.'
  end
$$;

-- p_answer: approve, wait or decline. Returns false if it was already answered (a double tap).
create function public.admin_answer_team_request(p_request uuid, p_answer text, p_reason text default null, p_note text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.team_start_requests; p public.profiles; v_note text; v_text text; v_status text;
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_answer is null or p_answer not in ('approve', 'wait', 'decline') then raise exception 'Choose Approve, Not yet or Decline'; end if;
  select * into r from public.team_start_requests where id = p_request for update;
  if not found then raise exception 'Request not found'; end if;
  if r.status not in ('pending', 'waitlisted') or (p_answer = 'wait' and r.status = 'waitlisted') then return false; end if;
  select * into p from public.profiles where id = r.player_id;

  if p_answer = 'approve' then
    if p.deleted_at is not null or public.standing_of(p.id) <> 'ok' or p.on_hold_until > now() then
      raise exception 'This player''s account is on hold, banned or deleted, so he can''t start a team';
    end if;
    if not p.can_create_teams then
      raise exception 'You''ve stopped this player starting teams. Allow it again under Players first';
    end if;
    if public.app_open('one_team_only') and not p.is_admin and public.runs_open_team(p.id, null) then
      raise exception 'This player already runs a team, so he couldn''t use the approval';
    end if;
  elsif p_answer = 'decline' then
    -- One line each: WhatsApp refuses line breaks inside a value.
    v_note := public.clean_free_text(p_note, 120);
    if public.has_link(v_note) then
      perform public.deny('Web links, email addresses and UPI IDs aren''t allowed here: this text goes into WhatsApp messages');
    end if;
    if p_reason = 'other' then
      if v_note is null or length(v_note) < 5 then raise exception 'Write the reason in the note (at least 5 characters)'; end if;
      v_text := v_note;
    else
      v_text := public.team_decline_text(p_reason);
      if v_text is null then raise exception 'Choose a reason'; end if;
      v_text := v_text || coalesce(' ' || v_note, '');
    end if;
  end if;

  v_status := case p_answer when 'approve' then 'approved' when 'wait' then 'waitlisted' else 'declined' end;
  update public.team_start_requests set status = v_status, reason = v_text, decided_at = now() where id = r.id;

  perform public.notify(r.player_id, 'team_request_' || v_status,
    case v_status when 'approved' then 'You can start ' || r.team_name
                  when 'waitlisted' then r.team_name || ' is on our list'
                  else 'Your request to start ' || r.team_name || ' wasn''t approved' end,
    case v_status when 'approved' then 'Your request was approved. Tap to set up your team.'
                  when 'waitlisted' then 'We''re letting teams in a few at a time. We''ll tell you as soon as you can start.'
                  else v_text end,
    '/teams/new');
  -- WhatsApp and email. The team's name, then the reason on a second line (neither can hold a line break itself).
  insert into public.account_notices (player_id, kind, detail)
  values (r.player_id, 'team_request_' || v_status, r.team_name || coalesce(E'\n' || v_text, ''));
  perform public.admin_log(null, 'admin_answer_team_request', 'team_start_requests', r.id,
    jsonb_build_object('answer', v_status, 'team', r.team_name));
  return true;
end;
$$;

-- The bell for these is written above, so the account notices' own bell ("Your UPI ID was changed" …) skips them.
drop trigger notify_account on public.account_notices;
create trigger notify_account after insert on public.account_notices
  for each row when (new.kind not like 'team\_request\_%') execute function public.notify_account();

-- -----------------------------------------------------------------------------
-- Starting the team
-- -----------------------------------------------------------------------------
-- As before, plus: an approved request gets its owner past the "new teams are off" switch, once.
create or replace function public.guard_creation() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_used boolean := false;
begin
  if public.is_admin_account() then return new; end if;
  if tg_table_name = 'teams' then
    if not public.can_i_create_teams() then
      perform public.deny('You can''t start new teams. Ask the admin if you need one');
    end if;
    -- Two taps at once: the second waits here, then finds it used.
    update public.team_start_requests set used_at = now()
     where player_id = public.me() and status = 'approved' and used_at is null;
    v_used := found;
    if not public.app_open('teams_open') and not v_used then
      perform public.deny('New teams start by request for now. Open Start a team on cricsplit.com to send yours');
    end if;
    if not v_used then
      -- Teams are open to everyone and he started one: nothing left to answer.
      update public.team_start_requests set status = 'approved', decided_at = now(), used_at = now()
       where player_id = public.me() and status in ('pending', 'waitlisted');
    end if;
  end if;
  if tg_table_name = 'matches' and not public.app_open('matches_open') then
    perform public.deny('Adding new matches is paused while CricSplit is being tested. It opens soon');
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Keeping it tidy
-- -----------------------------------------------------------------------------
-- A deleted account's requests go with it.
create function public.forget_team_start_requests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.team_start_requests where player_id = new.id;
    delete from public.account_notices where player_id = new.id and kind like 'team\_request\_%';
  end if;
  return null;
end;
$$;
create trigger forget_team_start_requests after update of deleted_at on public.profiles
  for each row execute function public.forget_team_start_requests();

-- Nightly: finished requests (declined, or approved and used) and their sent messages go after 90 days.
create function public.cron_forget_team_start_requests() returns void
language sql security definer set search_path = public as $$
  delete from public.team_start_requests
   where (status = 'declined' and decided_at < now() - interval '90 days') or used_at < now() - interval '90 days';
  delete from public.account_notices where kind like 'team\_request\_%' and claimed_at < now() - interval '90 days';
$$;

-- -----------------------------------------------------------------------------
-- Who may call what
-- -----------------------------------------------------------------------------
do $f$
declare f text;
begin
  foreach f in array array['team_start_problem(uuid)', 'team_decline_text(text)', 'forget_team_start_requests()',
    'cron_forget_team_start_requests()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['my_team_start()', 'team_start_approved()', 'ask_to_start_team(text, text, int, text)',
    'admin_team_requests(text)', 'admin_answer_team_request(uuid, text, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $f$;

do $do$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cricsplit-team-start-requests';
  perform cron.schedule('cricsplit-team-start-requests', '40 22 * * *', 'select public.cron_forget_team_start_requests()');
exception when others then
  raise notice 'Team request clean-up not scheduled (pg_cron unavailable): %', sqlerrm;
end
$do$;

-- =============================================================================
-- Players allowed per team, set in Admin; team requests follow it (owner, GO 20 Dec 2026; docs/NEXT-BUILDS.md W30).
--
--  * The usual limit (30) was fixed in default_team_max(). It's now a number the admin changes under App switches. Every
--    team without a limit of its own follows it at once; nobody is removed if it's lowered.
--  * A request to start a team can't ask for more players than that.
--  * 3 requests in 7 days (it was 30 days).
-- Needs 20261220180000_team_start_requests.sql first. Run on cricsplit-beta first, then on cricsplit. Changes no existing data.
-- =============================================================================

create table public.app_numbers (
  key        text primary key check (key in ('team_max_players')),
  value      int not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  check (key <> 'team_max_players' or value between 2 and 500)
);
insert into public.app_numbers (key, value) values ('team_max_players', 30);
alter table public.app_numbers enable row level security;   -- no policies: only through the functions below
revoke all on public.app_numbers from anon, authenticated;

-- The one place the usual limit is read (30 if the row is ever missing).
create or replace function public.default_team_max() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.app_numbers where key = 'team_max_players'), 30)
$$;

create function public.admin_set_default_team_max(p_max int) returns void
language plpgsql security definer set search_path = public as $$
declare v_was int := public.default_team_max();
begin
  if not public.is_admin() then perform public.deny('Admins only'); end if;
  if p_max is null or p_max not between 2 and 500 then raise exception 'Enter a number from 2 to 500'; end if;
  if p_max = v_was then return; end if;
  insert into public.app_numbers (key, value, updated_by) values ('team_max_players', p_max, public.me())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  perform public.admin_log(null, 'admin_set_default_team_max', 'app_numbers', null, jsonb_build_object('max', p_max, 'was', v_was));
end;
$$;
revoke execute on function public.admin_set_default_team_max(int) from public, anon;
grant execute on function public.admin_set_default_team_max(int) to authenticated;

-- The limit can now go up to 500, so the stored number may too.
alter table public.team_start_requests drop constraint team_start_requests_players_check;
alter table public.team_start_requests add constraint team_start_requests_players_check check (players between 2 and 500);

-- As before, with 7 days instead of 30.
create or replace function public.team_start_problem(p_player uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare p public.profiles; v_third timestamptz;
begin
  select * into p from public.profiles where id = p_player and deleted_at is null;
  if not found or p.phone is null or p.history_consent_at is null then
    return 'Finish setting up your account first, then ask to start a team';
  end if;
  if p.suspended_until > now() then return public.hold_message(p.suspended_until); end if;
  if p.banned_at is not null or p.on_hold_until > now() then
    return 'Your account is on hold, so you can''t ask to start a team right now';
  end if;
  if not p.can_create_teams then return 'You can''t start new teams. Ask the admin if you need one'; end if;
  if public.app_open('one_team_only') and public.runs_open_team(p_player, null) then
    return 'You already run a team. For now, one person can be captain or treasurer of only one open team';
  end if;
  select asked_at into v_third from public.team_start_requests
   where player_id = p_player and asked_at > now() - interval '7 days' order by asked_at desc offset 2 limit 1;
  if v_third is not null then
    return 'You''ve sent 3 requests in 7 days, the most allowed. You can send another from '
      || to_char((v_third + interval '7 days') at time zone 'Asia/Kolkata', 'FMDD Mon');
  end if;
  return null;
end;
$$;

-- As before, with the number of players checked against the limit set in Admin.
create or replace function public.ask_to_start_team(p_team_name text, p_city text, p_players int, p_heard text) returns text
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.require_me(); v_open text; v_problem text; v_name text; v_city text; v_who text; v_max int := public.default_team_max(); a record;
begin
  -- One at a time per person, so a double tap sends one.
  perform pg_advisory_xact_lock(hashtextextended('team_start:' || v_me::text, 0));
  select status into v_open from public.team_start_requests
   where player_id = v_me and (status in ('pending', 'waitlisted') or (status = 'approved' and used_at is null));
  if found then return v_open; end if;
  if public.app_open('teams_open') or public.is_admin_account() then
    raise exception 'You don''t need to ask: you can start your team now. Refresh the page';
  end if;
  v_problem := public.team_start_problem(v_me);
  if v_problem is not null then perform public.deny(v_problem); end if;

  v_name := public.clean_team_name(p_team_name);
  v_city := public.clean_free_text(p_city, 40);
  if v_city is null or length(v_city) < 2 or v_city !~ '[A-Za-z]' then raise exception 'Enter your city'; end if;
  if public.has_link(v_city) then perform public.deny('Web links aren''t allowed here'); end if;
  if p_players is null or p_players < 2 then raise exception 'Enter roughly how many players you have (at least 2)'; end if;
  if p_players > v_max then
    raise exception 'A team can have up to % players for now. Need more? Email hello@cricsplit.com', v_max;
  end if;
  if p_heard is null or p_heard not in ('friend', 'captain', 'whatsapp', 'search', 'social', 'other') then
    raise exception 'Choose how you heard about CricSplit';
  end if;
  insert into public.team_start_requests (player_id, team_name, city, players, heard)
  values (v_me, v_name, v_city, p_players, p_heard);

  select coalesce(public.notif_text(full_name, 50), 'A player') into v_who from public.profiles where id = v_me;
  for a in select id from public.profiles where is_admin and deleted_at is null loop
    perform public.notify(a.id, 'team_request', v_who || ' wants to start ' || v_name,
      v_city || ', about ' || p_players || ' players.', '/admin/team-requests');
  end loop;
  return 'pending';
end;
$$;

-- Admin's email code (owner, 25 Dec 2026): every new admin login asks for it again.
--
-- Before: a new login on the same phone and network counted as "re-confirming", and each one started
-- the 12 hours again, so the email code could go unasked for days.
-- Now: only re-confirming the 30-minute WhatsApp code from a login that's still open keeps the email
-- check, and for 12 hours from the emailed code at most. A fresh login always needs its own code.
begin;

-- Set for 2 minutes while the admin's open login re-confirms its WhatsApp code.
alter table public.email_checks add column if not exists reconfirm_until timestamptz;

-- The admin pages call this just before checking the WhatsApp code. Does nothing for anyone else.
create or replace function public.start_admin_reconfirm() returns void
language sql security definer set search_path = public as $$
  update public.email_checks set reconfirm_until = now() + interval '2 minutes'
   where reason = 'admin' and session_id = public.my_session_id() and auth_user_id = auth.uid()
     and passed_at > now() - interval '12 hours'
     and public.is_admin_account() and public.session_live()
$$;
revoke execute on function public.start_admin_reconfirm() from public, anon;
grant execute on function public.start_admin_reconfirm() to authenticated;

-- As before (20261126230000_account_safety.sql); only the admin part changed.
create or replace function public.after_new_session() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_label   text := public.device_label(new.user_agent);
  v_profile uuid;
  v_created timestamptz;
  v_email   text;
  v_prev    timestamptz;
  v_same    boolean;
begin
  begin
    insert into public.session_logins (session_id, auth_user_id, label) values (new.id, new.user_id, v_label)
    on conflict (session_id) do nothing;
    select id into v_profile from public.profiles where auth_user_id = new.user_id and deleted_at is null;
    select u.created_at, case when u.email_confirmed_at is not null then nullif(u.email, '') end
      into v_created, v_email from auth.users u where u.id = new.user_id;

    -- When this login (number) was last used, before now.
    select greatest(
             (select last_active_at from public.login_security where auth_user_id = new.user_id),
             (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
                from auth.sessions s where s.user_id = new.user_id and s.id <> new.id))
      into v_prev;
    -- The same browser or app (same details and network) used in the last day:
    -- a re-confirm, not a new device.
    v_same := new.user_agent is not null and exists (
      select 1 from auth.sessions s
      where s.user_id = new.user_id and s.id <> new.id
        and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip
        and greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC') > now() - interval '1 day');

    insert into public.login_security (auth_user_id, last_active_at) values (new.user_id, now())
    on conflict (auth_user_id) do update set last_active_at = now();
    -- A WhatsApp code got through: the number has WhatsApp after all.
    update public.profiles set whatsapp_unreachable_at = null
     where auth_user_id = new.user_id and whatsapp_unreachable_at is not null;

    if v_profile is null or v_created > now() - interval '10 minutes' then
      return new;   -- signing up just now: nothing to warn about
    end if;

    -- Unused for 6 months and there's an email: prove it's the same person.
    if v_prev < now() - interval '6 months' and v_email is not null then
      insert into public.email_checks (auth_user_id, session_id, reason) values (new.user_id, new.id, 'dormant')
      on conflict (auth_user_id) where reason = 'dormant' and passed_at is null do nothing;
    end if;

    -- The admin re-confirming the 30-minute code from a login that's still open on this browser
    -- (start_admin_reconfirm, just before) keeps that login's email check, until 12 hours after the
    -- emailed code itself. Any other new login, even on the same phone, needs its own email code.
    if v_same then
      insert into public.email_checks (auth_user_id, session_id, reason, passed_at)
      select new.user_id, new.id, 'admin', c.passed_at
        from public.email_checks c join auth.sessions s on s.id = c.session_id
       where c.auth_user_id = new.user_id and c.reason = 'admin' and s.user_id = new.user_id and s.id <> new.id
         and c.passed_at > now() - interval '12 hours' and c.reconfirm_until > now()
         and s.user_agent is not distinct from new.user_agent and s.ip is not distinct from new.ip
       order by c.passed_at desc limit 1
      on conflict (session_id) where reason = 'admin' do nothing;
      update public.email_checks set reconfirm_until = null
       where auth_user_id = new.user_id and reconfirm_until is not null;
    elsif coalesce(current_setting('cricsplit.quiet_logins', true), '') <> 'on' then
      perform public.notify(v_profile, 'account_changed', 'New login: ' || v_label,
        public.india_time(now()) || '. Not you? Tap here and log out everywhere.', '/profile/logins');
      insert into public.account_notices (player_id, kind, phones, emails, detail)
      values (v_profile, 'new_login', '{}', case when v_email is null then '{}' else array[v_email] end, v_label);
    end if;
  exception when others then
    raise warning 'Login bookkeeping failed for %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke execute on function public.after_new_session() from public, anon, authenticated;

commit;

-- =============================================================================
-- 27 Dec 2026 (owner): Disputes and Your Reports show the match, with a link to it.
-- report_matches(): for each report, the match(es) it is about and, for a payment, the day it was paid.
--  * With a team: that team's disputes, the same ones team_disputes() lists (captain and treasurer only).
--    Without: the player's own reports, the same ones my_reports() lists. Nobody sees a report he couldn't see before.
--  * A payment's matches follow the same rule as "Your payments" and Payments -> History (my_payment_matches,
--    team_payment_matches): approved money and money In Review clear the oldest match first; a pay-back is for the matches the
--    team owed him for. Paid in advance, not received or reversed = no match.
-- Adds two functions; changes no table, no permission and no other function.
-- =============================================================================
begin;

-- One payment's matches. Internal: only report_matches() calls it.
create function public.payment_match_ids(p_payment uuid) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.method not in ('upi', 'cash') then return; end if;

  if v.direction = 'in' then
    if v.status not in ('confirmed', 'claimed') then return; end if;
    return query
    with slots as (
      select d.mid,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v.team_id, v.player_id) d
    ),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum from mine),
    base as (
      select greatest(0, public.player_covered_paise(v.team_id, v.player_id)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select slots.mid
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     where pays.id = v.id;
    return;
  end if;

  if v.status <> 'confirmed' then return; end if;
  return query
  with surplus as (
    select m.id as mid, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
           (up.amt - coalesce(sh.amt, 0))::bigint as amt
      from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = v.player_id group by 1) up
      join public.matches m on m.id = up.match_id and m.team_id = v.team_id and m.status = 'finalized'
      left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                   from public.expenses e join public.expense_shares s on s.expense_id = e.id
                  where s.player_id = v.player_id group by 1) sh on sh.match_id = up.match_id
     where up.amt - coalesce(sh.amt, 0) > 0
  ),
  slots as (
    select s.mid, sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
           sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
      from surplus s
  ),
  outs as (
    select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'out'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  paid as (select outs.id, outs.amount_paise, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
  base as (
    select greatest(0, coalesce((select sum(amt) from surplus), 0)
                       - greatest(0, -coalesce((select b.balance_paise from public.balances_for(v.team_id, v.player_id) b), 0))
                       - coalesce((select sum(amount_paise) from outs), 0)) as other
  )
  select slots.mid
    from paid cross join base
    join slots on slots.lo < base.other + paid.cum and slots.hi > base.other + paid.cum - paid.amount_paise
   where paid.id = v.id;
end;
$$;
revoke execute on function public.payment_match_ids(uuid) from public, anon, authenticated;

create function public.report_matches(p_team uuid default null)
returns table (report_id uuid, paid_at timestamptz, team_name text, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  if p_team is not null and not public.is_manager(p_team) then perform public.deny('Only the captain or treasurer can see this'); end if;
  return query
    with mine as (
      (select r.id, r.team_id, r.payment_id, r.match_id from public.reports r
        where p_team is not null and r.team_id = p_team and r.kind = 'dispute' and r.status <> 'withdrawn'
          and (r.status in ('open', 'looking') or r.closed_at > now() - interval '90 days'))
      union all
      (select r.id, r.team_id, r.payment_id, r.match_id from public.reports r
        where p_team is null and r.reporter_id = v_me and r.status <> 'withdrawn' and r.target_kind <> 'player'
        order by r.created_at desc limit 50)
    )
    select x.id, p.paid_at, t.name::text,
           coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'opponent', m.opponent, 'match_date', m.match_date, 'venue', m.venue)
                                      order by m.match_date, m.created_at)
                       from public.matches m
                      where m.team_id = x.team_id and public.is_member(m.team_id)
                        and (m.id = x.match_id or m.id in (select public.payment_match_ids(x.payment_id)))), '[]'::jsonb)
      from mine x
      join public.teams t on t.id = x.team_id
      left join public.payments p on p.id = x.payment_id;
end;
$$;
revoke execute on function public.report_matches(uuid) from public, anon;
grant execute on function public.report_matches(uuid) to authenticated;

commit;

-- =============================================================================
-- 27 Dec 2026: a logged-out call could add a false line to the message log (Admin -> Messages).
-- log_account_notice() accepts the server key or the player himself. Logged out, "is it the player?" was
-- neither yes nor no (null), so the refusal was skipped. Now anything but a clear yes is refused.
-- Also: 11 internal trigger functions come off the list of functions that can be called from outside. Nobody could
-- run them that way (Postgres refuses to call a trigger directly); the triggers themselves work as before.
-- Changes no table and no data. Doesn't depend on any other waiting SQL file.
-- =============================================================================
begin;

create or replace function public.log_account_notice(p_notice bigint, p_channel text, p_status text, p_detail text default null,
  p_key text default null, p_meta_id text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_player uuid; v_kind text;
begin
  select player_id, kind into v_player, v_kind from public.account_notices where id = p_notice and claimed_at is not null;
  if v_player is null or not (public.cron_key_ok(p_key) or coalesce(v_player = public.me(), false)) then
    perform public.deny('Not allowed');
  end if;
  insert into public.message_log (template, channel, player_id, status, detail, meta_id)
  values (case when v_kind like 'team\_request\_%' then v_kind else 'account_changed' end, p_channel, v_player, p_status,
          left(p_detail, 300), case when p_channel = 'whatsapp' then left(p_meta_id, 200) end);
end;
$$;

revoke execute on function
  public.forget_notifications(),
  public.guard_creation(),
  public.guard_share_sign(),
  public.guard_team_roles(),
  public.notify_account(),
  public.notify_adjustment(),
  public.notify_match(),
  public.notify_member(),
  public.notify_payment(),
  public.notify_question(),
  public.notify_team()
from public, anon, authenticated;

commit;

-- =============================================================================
-- 28 Dec 2026 (owner): the sums behind Home, Dues and Payments stay fast as CricSplit grows. No amount changes.
--  * balances_for(): it added up every team in the app, then kept the one asked for. Now it reads only that team's (or that
--    player's) costs, payments and hand-overs. Same formula, same answers; with 300 teams, 39 s became 0.7 s.
--    plan_cache_mode: Postgres plans it for the team actually asked for, so it can use the team's index.
--  * "materialized": one sum that is the same for every match was worked out again for each match; now once.
-- Changes no table, no data, no permission, and nothing about who can see what.
-- =============================================================================
begin;

create or replace function public.balances_for(p_team uuid default null, p_player uuid default null)
returns table (
  team_id uuid, player_id uuid, owed_paise bigint, paid_upfront_paise bigint,
  paid_in_paise bigint, written_off_paise bigint, reimbursed_paise bigint,
  pending_claims_paise bigint, balance_paise bigint, held_paise bigint, net_paise bigint
)
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
begin
  return query
  with people as (
    select tm.team_id, tm.player_id from public.team_members tm
    where (p_team is null or tm.team_id = p_team) and (p_player is null or tm.player_id = p_player)
  ),
  owed as (
    select e.team_id, s.player_id, sum(s.amount_paise) as amt
    from public.expense_shares s
    join public.expenses e on e.id = s.expense_id
    join public.matches m on m.id = e.match_id and m.status = 'finalized'
    where (p_team is null or e.team_id = p_team) and (p_player is null or s.player_id = p_player)
    group by 1, 2
  ),
  upfront as (
    select e.team_id, e.paid_by as player_id, sum(e.amount_paise) as amt
    from public.expenses e join public.matches m on m.id = e.match_id and m.status = 'finalized'
    where (p_team is null or e.team_id = p_team) and (p_player is null or e.paid_by = p_player)
    group by 1, 2
  ),
  pays as (
    select team_id, player_id,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'in' and method <> 'write_off') as paid_in,
      sum(amount_paise) filter (where status = 'confirmed' and method = 'write_off' and direction = 'in' and covered_by is null) as written_off,
      sum(amount_paise) filter (where status = 'confirmed' and direction = 'out') as paid_out,
      sum(amount_paise) filter (where status = 'claimed'   and direction = 'in')  as pending
    from public.payments
    where (p_team is null or team_id = p_team) and (p_player is null or player_id = p_player)
    group by 1, 2
  ),
  -- Team money each person is holding: what they received from players,
  -- minus what they paid back to players, plus/minus hand-overs.
  cash as (
    select team_id, holder, sum(amt) as held from (
      select team_id, handled_by as holder,
             case direction when 'in' then amount_paise else -amount_paise end as amt
      from public.payments
      where status = 'confirmed' and method <> 'write_off' and handled_by is not null
        and (p_team is null or team_id = p_team) and (p_player is null or handled_by = p_player)
      union all
      select team_id, to_player, amount_paise from public.money_transfers
      where (p_team is null or team_id = p_team) and (p_player is null or to_player = p_player)
      union all
      select team_id, from_player, -amount_paise from public.money_transfers
      where (p_team is null or team_id = p_team) and (p_player is null or from_player = p_player)
    ) x group by 1, 2
  ),
  bal as (
    select p.team_id, p.player_id,
           coalesce(o.amt, 0)::bigint as owed, coalesce(u.amt, 0)::bigint as upfront,
           coalesce(x.paid_in, 0)::bigint as paid_in, coalesce(x.written_off, 0)::bigint as written_off,
           coalesce(x.paid_out, 0)::bigint as paid_out, coalesce(x.pending, 0)::bigint as pending,
           (coalesce(o.amt, 0) - coalesce(u.amt, 0) - coalesce(x.paid_in, 0) - coalesce(x.written_off, 0)
            + coalesce(x.paid_out, 0))::bigint as balance,
           coalesce(c.held, 0)::bigint as held
    from people p
    join public.teams t  on t.id = p.team_id
    left join owed o     on o.team_id = p.team_id and o.player_id = p.player_id
    left join upfront u  on u.team_id = p.team_id and u.player_id = p.player_id
    left join pays x     on x.team_id = p.team_id and x.player_id = p.player_id
    left join cash c     on c.team_id = p.team_id and c.holder = p.player_id
  )
  select team_id, player_id, owed, upfront, paid_in, written_off, paid_out, pending, balance, held, balance + held
  from bal;
end;
$$;

create or replace function public.team_payment_matches(p_team uuid)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_player uuid;
begin
  if not (public.is_manager(p_team) or public.is_admin()) then perform public.deny('Only the captain or treasurer can see this'); end if;
  for v_player in
    select distinct p.player_id from public.payments p
     where p.team_id = p_team and p.status = 'confirmed' and p.method in ('upi', 'cash')
  loop
    -- Money in.
    return query
    with slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(p_team, v_player) d
    ),
    mine as (
      select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts
        from public.payments p
       where p.team_id = p_team and p.player_id = v_player and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status = 'confirmed'
    ),
    pays as (select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.ts, mine.id) as cum from mine),
    base as materialized (
      select greatest(0, public.player_covered_paise(p_team, v_player) - coalesce((select sum(amount_paise) from mine), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date) order by slots.match_date)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;

    -- Pay-backs.
    return query
    with surplus as (
      select m.id as mid, m.opponent::text as opponent, m.match_date, m.created_at,
             coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
             (up.amt - coalesce(sh.amt, 0))::bigint as amt
        from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e
               where e.paid_by = v_player group by 1) up
        join public.matches m on m.id = up.match_id and m.team_id = p_team and m.status = 'finalized'
        left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                     from public.expenses e join public.expense_shares s on s.expense_id = e.id
                    where s.player_id = v_player group by 1) sh on sh.match_id = up.match_id
       where up.amt - coalesce(sh.amt, 0) > 0
    ),
    slots as (
      select s.opponent, s.match_date,
             sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
             sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
        from surplus s
    ),
    outs as (
      select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts
        from public.payments p
       where p.team_id = p_team and p.player_id = v_player and p.direction = 'out'
         and p.method in ('upi', 'cash') and p.status = 'confirmed'
    ),
    paid as (select outs.id, outs.amount_paise, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
    base as materialized (
      -- Settled so far (all the team owed him, less what it owes now), less the pay-backs: counted first.
      select greatest(0, coalesce((select sum(amt) from surplus), 0)
                         - greatest(0, -coalesce((select b.balance_paise from public.balances_for(p_team, v_player) b), 0))
                         - coalesce((select sum(amount_paise) from outs), 0)) as other
    )
    select paid.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date) order by slots.lo)
      from paid cross join base
      join slots on slots.lo < base.other + paid.cum and slots.hi > base.other + paid.cum - paid.amount_paise
     group by paid.id;
  end loop;
end;
$$;

create or replace function public.my_payment_matches(p_team uuid default null)
returns table (payment_id uuid, matches jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_team uuid;
begin
  if v_me is null then return; end if;
  for v_team in
    select distinct p.team_id from public.payments p
     where p.player_id = v_me and (p_team is null or p.team_id = p_team)
  loop
    return query
    with slots as (
      select d.opponent, d.match_date,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v_team, v_me) d
    ),
    covered as (select public.player_covered_paise(v_team, v_me) as total),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v_team and p.player_id = v_me and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (
      select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum
        from mine
    ),
    base as materialized (
      select greatest(0, coalesce((select total from covered), 0)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select pays.id,
           jsonb_agg(jsonb_build_object('opponent', slots.opponent, 'match_date', slots.match_date)
                     order by slots.match_date desc)
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     group by pays.id;
  end loop;
end;
$$;

create or replace function public.my_open_matches(p_team uuid)
returns table (opponent text, match_date date, left_paise bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then return; end if;
  return query
  with slots as (
    select d.opponent, d.match_date, d.created_at, d.mid,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
           sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
      from public.player_match_dues(p_team, v_me) d
  ),
  covered as (select public.player_covered_paise(p_team, v_me) as total),
  mine as (
    select p.amount_paise, p.status
      from public.payments p
     where p.team_id = p_team and p.player_id = v_me and p.direction = 'in'
       and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
  ),
  done as materialized (
    select greatest(0, coalesce((select total from covered), 0)
                       - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0))
           + coalesce((select sum(amount_paise) from mine), 0) as upto
  )
  select slots.opponent::text, slots.match_date, (slots.hi - greatest(slots.lo, done.upto))::bigint
    from slots cross join done
   where slots.hi > done.upto
   order by slots.match_date, slots.created_at, slots.mid;
end;
$$;

-- Only where 20261227120000_report_matches.sql has been run (Live gets that one with the new look): it brings its own copy.
do $do$
begin
  if to_regprocedure('public.payment_match_ids(uuid)') is null then return; end if;
  execute $fn$
create or replace function public.payment_match_ids(p_payment uuid) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment;
  if v.id is null or v.method not in ('upi', 'cash') then return; end if;

  if v.direction = 'in' then
    if v.status not in ('confirmed', 'claimed') then return; end if;
    return query
    with slots as (
      select d.mid,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) - d.amt as lo,
             sum(d.amt) over (order by d.match_date, d.created_at, d.mid) as hi
        from public.player_match_dues(v.team_id, v.player_id) d
    ),
    mine as (
      select p.id, p.amount_paise, p.status,
             case when p.status = 'confirmed' then 0 else 1 end as grp,
             case when p.status = 'confirmed' then coalesce(p.confirmed_at, p.paid_at) else p.paid_at end as ts
        from public.payments p
       where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'in'
         and p.method in ('upi', 'cash') and p.status in ('confirmed', 'claimed')
    ),
    pays as (select mine.id, mine.amount_paise, sum(mine.amount_paise) over (order by mine.grp, mine.ts, mine.id) as cum from mine),
    base as materialized (
      select greatest(0, public.player_covered_paise(v.team_id, v.player_id)
                         - coalesce((select sum(amount_paise) from mine where status = 'confirmed'), 0)) as other
    )
    select slots.mid
      from pays cross join base
      join slots on slots.lo < base.other + pays.cum and slots.hi > base.other + pays.cum - pays.amount_paise
     where pays.id = v.id;
    return;
  end if;

  if v.status <> 'confirmed' then return; end if;
  return query
  with surplus as (
    select m.id as mid, m.created_at, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin,
           (up.amt - coalesce(sh.amt, 0))::bigint as amt
      from (select e.match_id, sum(e.amount_paise)::bigint as amt from public.expenses e where e.paid_by = v.player_id group by 1) up
      join public.matches m on m.id = up.match_id and m.team_id = v.team_id and m.status = 'finalized'
      left join (select e.match_id, sum(s.amount_paise)::bigint as amt
                   from public.expenses e join public.expense_shares s on s.expense_id = e.id
                  where s.player_id = v.player_id group by 1) sh on sh.match_id = up.match_id
     where up.amt - coalesce(sh.amt, 0) > 0
  ),
  slots as (
    select s.mid, sum(s.amt) over (order by s.fin, s.created_at, s.mid) - s.amt as lo,
           sum(s.amt) over (order by s.fin, s.created_at, s.mid) as hi
      from surplus s
  ),
  outs as (
    select p.id, p.amount_paise, coalesce(p.confirmed_at, p.paid_at) as ts from public.payments p
     where p.team_id = v.team_id and p.player_id = v.player_id and p.direction = 'out'
       and p.method in ('upi', 'cash') and p.status = 'confirmed'
  ),
  paid as (select outs.id, outs.amount_paise, sum(outs.amount_paise) over (order by outs.ts, outs.id) as cum from outs),
  base as materialized (
    select greatest(0, coalesce((select sum(amt) from surplus), 0)
                       - greatest(0, -coalesce((select b.balance_paise from public.balances_for(v.team_id, v.player_id) b), 0))
                       - coalesce((select sum(amount_paise) from outs), 0)) as other
  )
  select slots.mid
    from paid cross join base
    join slots on slots.lo < base.other + paid.cum and slots.hi > base.other + paid.cum - paid.amount_paise
   where paid.id = v.id;
end;
$$;
$fn$;
end;
$do$;

commit;

-- =============================================================================
-- 28 Dec 2026 (owner's GO): the "who can read what" rules stay fast with thousands of teams. Nobody's access changes.
-- Before: for every row the database asked "is he in this row's team?" (a function call per row, for every team in the app).
-- Now: it asks once "which teams is he in, and which does he run?" and compares each row with that list.
--   (select f()) in a rule = worked out once per question, not once per row.
-- Same people, same rows: supabase/tests/read_rules_test.sql compares old and new for every kind of person and every table.
-- Only the 11 read rules below. The rules for adding and changing things are functions, and stay as they are.
-- No table, no data and no other permission changes. Works with the website that's Live now.
-- =============================================================================
begin;

-- The teams he is or was in (same as is_member()).
create function public.my_team_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(tm.team_id), '{}') from public.team_members tm where tm.player_id = public.me()
$$;

-- The teams he runs, as captain or treasurer (same as is_manager(): not while his account is on hold).
create function public.my_managed_team_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x.id), '{}') from (
    select t.id from public.teams t where t.captain_id = public.me_active()
    union
    select t.id from public.teams t where t.treasurer_id = public.me_active()) x
$$;

-- Himself, and the players of the teams he runs (same as can_view_player(), the admin aside).
create function public.my_player_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x.player_id), '{}') from (
    select public.me() as player_id
    union
    select tm.player_id from public.team_members tm
     where tm.team_id in (select t.id from public.teams t where t.captain_id = public.me()
                          union select t.id from public.teams t where t.treasurer_id = public.me())) x
   where x.player_id is not null
$$;

-- Each answers only about the person asking. The rules run as him, so he must be allowed to call them; logged out: no.
revoke execute on function public.my_team_ids(), public.my_managed_team_ids(), public.my_player_ids() from public, anon;
grant execute on function public.my_team_ids(), public.my_managed_team_ids(), public.my_player_ids() to authenticated;

create index if not exists teams_captain_id_idx on public.teams (captain_id);
create index if not exists teams_treasurer_id_idx on public.teams (treasurer_id) where treasurer_id is not null;

alter policy profiles_read on public.profiles using (
  id = any ((select public.my_player_ids())::uuid[]) or (select public.is_admin()));
alter policy teams_read on public.teams using (
  id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy team_members_read on public.team_members using (
  team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy matches_read on public.matches using (
  team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy match_participants_read on public.match_participants using (
  exists (select 1 from public.matches m where m.id = match_participants.match_id
           and (m.team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()))));
alter policy expenses_read on public.expenses using (
  team_id = any ((select public.my_team_ids())::uuid[]) or (select public.is_admin()));
alter policy expense_shares_read on public.expense_shares using (
  player_id = any ((select public.my_player_ids())::uuid[]) or (select public.is_admin())
  or exists (select 1 from public.expenses e where e.id = expense_shares.expense_id
              and e.team_id = any ((select public.my_managed_team_ids())::uuid[]))
  or exists (select 1 from public.expenses e join public.match_participants mp on mp.match_id = e.match_id
              where e.id = expense_shares.expense_id and mp.player_id = (select public.me())));
alter policy payments_read on public.payments using (
  player_id = any ((select public.my_player_ids())::uuid[]) or (select public.is_admin())
  or team_id = any ((select public.my_managed_team_ids())::uuid[]));
alter policy audit_read on public.audit_log using (
  (select public.is_admin()) or team_id = any ((select public.my_managed_team_ids())::uuid[])
  or (team_id = any ((select public.my_team_ids())::uuid[]) and entity = any (array['matches', 'expenses'])));
alter policy money_transfers_read on public.money_transfers using (
  team_id = any ((select public.my_managed_team_ids())::uuid[]) or (select public.is_admin())
  or from_player = (select public.me()) or to_player = (select public.me()));
alter policy notifications_own on public.notifications using (player_id = (select public.me()));

commit;

-- Save once (owner, 28 Dec 2026): a cost or a recorded payment sent again from the same form is never saved twice, however late.
--
-- The website and the app give each form its own number and send it in the "x-save-key" header. If the connection drops after
-- the save but before the answer, the second try finds the number here and gets the first save back. Without the header (older
-- apps, or a website from before this) everything works as before, so this file and the website can go up in any order.
-- The same number with other details is refused with a clear message, so a change made in between is never lost silently.

begin;

create table if not exists public.save_keys (
  actor  uuid not null references public.profiles (id) on delete cascade,
  key    uuid not null,
  action text not null,
  what   text not null,                -- a fingerprint of the details, not the details
  result uuid not null,                -- the cost or payment it saved
  told   boolean not null default false, -- the player's WhatsApp for it was started
  at     timestamptz not null default now(),
  primary key (actor, key)
);
create index if not exists save_keys_result on public.save_keys (result);
alter table public.save_keys enable row level security;
revoke all on public.save_keys from public, anon, authenticated;

-- The number sent with this request, if there is one and it looks right.
create or replace function public.save_key() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-save-key';
begin
  if v ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return v::uuid; end if;
  return null;
end;
$$;

-- What this person's form already saved, or nothing. Two at the same moment wait for each other.
create or replace function public.saved_before(p_action text, p_what text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_key uuid := public.save_key(); k public.save_keys;
begin
  if v_key is null or v_me is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('save-key|' || v_me || '|' || v_key, 0));
  select * into k from public.save_keys where actor = v_me and key = v_key;
  if not found then return null; end if;
  if k.action <> p_action or k.what <> p_what then
    raise exception 'This was already saved with the details you entered first. Check the list. To save this as another one, tap Save again'
      using errcode = '42501';
  end if;
  return k.result;
end;
$$;

create or replace function public.remember_save(p_action text, p_what text, p_result uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me(); v_key uuid := public.save_key();
begin
  if v_key is null or v_me is null then return; end if;
  -- Kept for 7 days: a form isn't left open longer than that.
  delete from public.save_keys where actor = v_me and at < now() - interval '7 days';
  insert into public.save_keys (actor, key, action, what, result) values (v_me, v_key, p_action, p_what, p_result)
    on conflict (actor, key) do update set action = excluded.action, what = excluded.what, result = excluded.result, told = false, at = now();
end;
$$;

-- True the first time for each save, so a second try doesn't send the player a second WhatsApp. True when no number was sent.
create or replace function public.tell_once(p_result uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.save_keys set told = true where actor = public.me() and result = p_result and not told;
  if found then return true; end if;
  return not exists (select 1 from public.save_keys where actor = public.me() and result = p_result);
end;
$$;

revoke execute on function public.save_key(), public.saved_before(text, text), public.remember_save(text, text, uuid), public.tell_once(uuid)
  from public, anon, authenticated;
grant execute on function public.tell_once(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.save_expense(p_expense uuid, p_match uuid, p_amount_paise bigint, p_category expense_category, p_description text, p_paid_by uuid, p_split_type split_type, p_sharers jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_team  uuid := public.assert_manager_of_match(p_match);
  v_id    uuid := p_expense;
  v_count int;
  v_parts int;
  v_what  text;
begin
  -- The same form sent again (28 Dec 2026): the cost it already added. If that cost was deleted since, it's added as new.
  if v_id is null then
    v_what := md5(jsonb_build_array(p_match, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type,
                                    coalesce(p_sharers, '[]'::jsonb))::text);
    v_id := public.saved_before('expense', v_what);
    if v_id is not null and exists (select 1 from public.expenses where id = v_id) then return v_id; end if;
    v_id := null;
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'Amount must be more than zero'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and player_id = p_paid_by) then
    raise exception 'The person who paid must be in the team';
  end if;

  create temp table if not exists _sharers (
    player_id uuid, adjustment public.share_adjustment, fixed_paise bigint, reason text
  ) on commit drop;
  delete from _sharers where true;
  insert into _sharers
    select (x ->> 'player_id')::uuid,
           coalesce(nullif(x ->> 'adjustment', ''), 'none')::public.share_adjustment,
           (x ->> 'fixed_paise')::bigint,
           nullif(btrim(x ->> 'reason'), '')
    from jsonb_array_elements(coalesce(p_sharers, '[]'::jsonb)) as x;

  select count(*), count(distinct player_id) into v_count, v_parts from _sharers;
  if v_count <> v_parts then raise exception 'A player appears twice in this expense'; end if;
  if exists (select 1 from _sharers s where not exists (
    select 1 from public.match_participants where match_id = p_match and player_id = s.player_id)) then
    raise exception 'Only players marked as playing can share an expense';
  end if;
  if p_split_type <> 'all' and v_count = 0 then raise exception 'Pick at least one player for this expense'; end if;
  if p_split_type = 'single' and v_count <> 1 then
    raise exception 'A single-player expense needs exactly one player';
  end if;
  -- A player paying for himself: nothing to split (owner, 10 Dec 2026).
  if p_split_type = 'single' and exists (select 1 from _sharers where player_id = p_paid_by) then
    raise exception 'They paid for their own cost, so there is nothing to split. No need to add it';
  end if;
  if exists (select 1 from _sharers where adjustment = 'fixed' and (fixed_paise is null or fixed_paise < 0)) then
    raise exception 'A reduced fee must be zero or more';
  end if;

  if v_id is null then
    insert into public.expenses (match_id, team_id, amount_paise, category, description, paid_by, split_type, created_by)
    values (p_match, v_team, p_amount_paise, p_category, nullif(btrim(p_description), ''), p_paid_by, p_split_type, public.me())
    returning id into v_id;
    perform public.remember_save('expense', v_what, v_id);
  else
    update public.expenses
       set amount_paise = p_amount_paise, category = p_category, description = nullif(btrim(p_description), ''),
           paid_by = p_paid_by, split_type = p_split_type, updated_at = now()
     where id = v_id and match_id = p_match;
    if not found then raise exception 'Expense not found in this match'; end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, player_id, adjustment, fixed_paise, adjustment_reason)
  select v_id, player_id, adjustment,
         case when adjustment = 'fixed' then fixed_paise end,
         case when adjustment <> 'none' then reason end
  from _sharers;
  perform public.resplit_expense(v_id);
  update public.matches set updated_at = now() where id = p_match;

  -- Log reductions and waivers with the reason, so everyone can see who changed what.
  if exists (select 1 from _sharers where adjustment <> 'none') then
    insert into public.audit_log (team_id, actor_id, action, entity, entity_id, details)
    select v_team, public.me(), 'adjust_shares', 'expenses', v_id,
           jsonb_agg(jsonb_build_object('player_id', player_id, 'adjustment', adjustment,
                                        'fixed_paise', fixed_paise, 'reason', reason))
    from _sharers where adjustment <> 'none';
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_payment(p_team uuid, p_player uuid, p_amount_paise bigint, p_direction payment_direction, p_method payment_method, p_paid_at timestamp with time zone, p_note text DEFAULT NULL::text, p_proof text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := public.require_me();
  v_proof text := nullif(btrim(coalesce(p_proof, '')), '');
  v_hash text;
  v_id uuid;
  v_what text;
begin
  -- Captain/treasurer record anything. Someone still holding team money (say a
  -- former treasurer) may record paying players back out of it.
  if not public.is_manager(p_team) then
    if p_direction = 'out' and p_amount_paise <= public.money_held(p_team, v_me) then
      null;
    else
      perform public.deny('Only the captain or treasurer can record payments');
    end if;
  end if;
  if not exists (select 1 from public.team_members where team_id = p_team and player_id = p_player) then
    raise exception 'That player is not in this team';
  end if;
  -- The same form sent again (28 Dec 2026): the payment it already saved. The day is compared, not the time (today's
  -- payments carry the time of the tap), and not the screenshot (a second try uploads it again).
  v_what := md5(jsonb_build_array(p_team, p_player, p_amount_paise, p_direction, p_method,
                                  (p_paid_at at time zone 'Asia/Kolkata')::date, nullif(btrim(p_note), ''))::text);
  v_id := public.saved_before('payment', v_what);
  if v_id is not null then return v_id; end if;
  if p_paid_at > now() + interval '5 minutes' then raise exception 'Payment date cannot be in the future'; end if;
  if p_method = 'write_off' then raise exception 'Use write_off_dues to write off dues'; end if;
  if p_method <> 'upi' then v_proof := null; end if;
  if p_direction = 'out' and p_method = 'upi' and v_proof is null then
    raise exception 'Add the screenshot of the UPI payment you sent';
  end if;
  if p_direction = 'in' then perform public.check_advance(p_team, p_player, p_amount_paise, false); end if;
  if v_proof is not null then v_hash := public.take_payment_proof_for(v_proof, p_team, p_player, v_me); end if;
  insert into public.payments
    (team_id, player_id, amount_paise, direction, method, note, status, paid_at, created_by, confirmed_at, confirmed_by, handled_by,
     proof_path, proof_hash, proof_added_at)
  values
    (p_team, p_player, p_amount_paise, p_direction, p_method, nullif(btrim(p_note), ''), 'confirmed',
     coalesce(p_paid_at, now()), v_me, now(), v_me, v_me,
     v_proof, v_hash, case when v_proof is not null then now() end)
  returning id into v_id;
  perform public.remember_save('payment', v_what, v_id);
  if v_proof is not null then
    update public.payment_proof_files set payment_id = v_id where path = v_proof;
  end if;
  perform public.try_complete_deletion(p_player);
  return v_id;
end;
$function$;

commit;

-- =============================================================================
-- 29 Dec 2026 (owner): "10 of 10 paid" on a match of 11 left out the captain. Now it says 11 of 11.
-- team_match_progress(): players_due and players_paid also count whoever collects the money (the treasurer, else the captain), when he
-- has a share in the match. He counts as paid: his share is team money he already holds, so there is nothing for him to send.
-- Everyone else is counted as before (a cost he paid upfront covers his own share first). A waived player has no share: not counted.
-- Only these two counts change. What is still to collect, stages, reminders, balances and Form stay the same.
-- No table, data or permission changes. Works with the website that's Live now.
-- =============================================================================
begin;

create or replace function public.team_match_progress(p_team uuid)
returns table (
  match_id uuid, due_paise bigint, paid_paise bigint, players_due int, players_paid int,
  my_share_paise bigint, my_left_paise bigint, my_in_review boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.me();
  v_collector uuid;
begin
  if not (public.is_member(p_team) or public.is_admin()) then perform public.deny('Not in this team'); end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = p_team;
  return query
  select m.id,
         coalesce(sum(p.amt) filter (where p.player_id <> v_collector), 0)::bigint,
         coalesce(sum(p.paid) filter (where p.player_id <> v_collector), 0)::bigint,
         count(p.player_id)::int,
         (count(p.player_id) filter (where p.player_id = v_collector or p.paid = p.amt))::int,
         (max(p.amt) filter (where p.player_id = v_me))::bigint,
         (max(p.amt - p.paid) filter (where p.player_id = v_me))::bigint,
         coalesce(bool_or(p.paid < p.amt and p.paid_review = p.amt) filter (where p.player_id = v_me), false)
  from public.matches m
  left join public.match_allocation(p_team) p on p.match_id = m.id
  where m.team_id = p_team
  group by m.id;
end;
$$;

commit;

-- =============================================================================
-- 29 Dec 2026 (owner): the match page shows when a player who paid upfront was paid back: how much, on which day, and how.
-- match_paybacks(): one row for each player who paid more upfront in this match than his share: what he paid, his share, what the team
-- still owes him for it, and his pay-backs for it. Same rules as the match PDF (match_paybacks_for) and team_owed_back_by_match().
--  * Who may ask: the same people as match_pay_details() (whoever played, the captain, the treasurer, the admin).
--  * How it was paid (UPI or cash): only the captain, the treasurer, the admin, and the player himself. Never a UPI ID or UTR.
--  * Whoever collects the team's money isn't listed: he keeps his from what the players pay.
-- Adds one function; changes no table, no data, no permission and no other function. Works with the website that's Live now.
-- =============================================================================
begin;

create function public.match_paybacks(p_match uuid)
returns table (player_id uuid, upfront_paise bigint, share_paise bigint, left_paise bigint, paid_back jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := public.me(); v_team uuid; v_status text; v_collector uuid; v_all boolean;
begin
  select m.team_id, m.status into v_team, v_status from public.matches m where m.id = p_match;
  if not found then raise exception 'Match not found'; end if;
  v_all := public.is_admin() or public.is_manager(v_team);
  if not (v_all or exists (select 1 from public.match_participants mp where mp.match_id = p_match and mp.player_id = v_me)) then
    perform public.deny('Only players in this match can see this');
  end if;
  if v_status <> 'finalized' then return; end if;
  select coalesce(t.treasurer_id, t.captain_id) into v_collector from public.teams t where t.id = v_team;
  return query
  with money as (
    select e.match_id as mid, e.paid_by as pid, e.amount_paise as up, 0::bigint as sh from public.expenses e where e.team_id = v_team
    union all
    select e.match_id, s.player_id, 0::bigint, s.amount_paise
      from public.expenses e join public.expense_shares s on s.expense_id = e.id where e.team_id = v_team
  ),
  surplus as (
    select x.pid, x.mid, coalesce(m.first_finalized_at, m.finalized_at, m.created_at) as fin, m.created_at,
           sum(x.up)::bigint as up, sum(x.sh)::bigint as sh, (sum(x.up) - sum(x.sh))::bigint as amt
      from money x join public.matches m on m.id = x.mid and m.team_id = v_team and m.status = 'finalized'
     where x.pid is distinct from v_collector
       and x.pid in (select e.paid_by from public.expenses e where e.match_id = p_match)
     group by x.pid, x.mid, fin, m.created_at
    having sum(x.up) - sum(x.sh) > 0
  ),
  run as (
    select s.*, sum(s.amt) over (partition by s.pid) as total,
           sum(s.amt) over (partition by s.pid order by s.fin, s.created_at, s.mid
                            rows between unbounded preceding and current row) as upto
      from surplus s
  )
  select r.pid, r.up, r.sh,
         -- What's been settled so far (total - owed now) comes off the match finalized first.
         least(r.amt, greatest(0, r.upto - greatest(0, r.total - b.owed)))::bigint,
         coalesce((select jsonb_agg(jsonb_build_object('date', (x.ts at time zone 'Asia/Kolkata')::date, 'amount_paise', x.part,
                                                       'method', case when v_all or r.pid = v_me then x.method end) order by x.ts)
                     from public.match_paybacks_for(v_team, r.pid, p_match) x), '[]'::jsonb)
    from run r
    cross join lateral (select greatest(0, -coalesce((select f.balance_paise from public.balances_for(v_team, r.pid) f), 0)) as owed) b
   where r.mid = p_match;
end;
$$;
revoke execute on function public.match_paybacks(uuid) from public, anon;
grant execute on function public.match_paybacks(uuid) to authenticated;

commit;

-- Push notifications for the mobile app (owner, 29 Dec 2026; app 0.6.0).
--
-- Every bell item also pops up on the phone. The database sends it itself, the moment the item is written, to Expo's push
-- service (which hands it to Google's Firebase for Android). No server and no secret are involved: a push carries only what the
-- bell item already says (its title, body and link), and goes only to the phones the player himself registered.
--
-- * push_tokens: each phone's push address, registered by the app after login (register_push_token) and dropped on
--   logging out (forget_push_token). A phone belongs to one player at a time: registering it moves it.
-- * Four groups a player can switch off in Profile (set_push_group): Payments, Matches and dues, Team, CricSplit.
--   Account safety (account_changed) always comes, like the bell.
-- * pg_net sends the request after the transaction commits. Where pg_net isn't there (the test copy), nothing is sent.
-- * The website stays as it is (the bell); WhatsApp messages are unchanged.

begin;

-- pg_net is one of Supabase's own extensions. The local test copy doesn't have it: then pushes are simply not sent.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end;
$$;

create table public.push_tokens (
  token      text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$'),
  player_id  uuid not null references public.profiles (id) on delete cascade,
  platform   text not null check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now()
);
create index on public.push_tokens (player_id);
alter table public.push_tokens enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.push_tokens from public, anon, authenticated;

-- The groups he switched off. Empty = all on.
alter table public.profiles add column push_off text[] not null default '{}'
  check (push_off <@ array['payments', 'matches', 'team', 'cricsplit']::text[]);

-- Which group a bell item belongs to (the Android channel too). 'account' can't be switched off.
create function public.push_group(p_kind text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_kind = 'account_changed' then 'account'
    when p_kind in ('payment_in_review', 'payment_to_approve', 'payment_approved', 'payment_not_received', 'payment_reversed',
                    'payment_restored', 'payment_recorded', 'payment_taken_back', 'owed_back', 'write_off', 'proof_viewed') then 'payments'
    when p_kind in ('match_finalized', 'fee_waived', 'dues_reminder', 'amount_changed', 'adjustment_questioned', 'question_answered',
                    'availability_asked', 'availability_cancelled') then 'matches'
    when p_kind in ('team_added', 'team_removed', 'role_changed', 'team_closed', 'team_reopened', 'join_request', 'join_declined',
                    'dispute_raised') then 'team'
    else 'cricsplit'
  end
$$;

-- The app, after login and on each start: this phone's push address now belongs to me.
create function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then perform public.deny('Log in first'); end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$' then perform public.deny('That isn''t a push address'); end if;
  if p_platform not in ('android', 'ios') then perform public.deny('Unknown phone'); end if;
  insert into public.push_tokens (token, player_id, platform) values (p_token, v_me, p_platform)
  on conflict (token) do update set player_id = v_me, platform = excluded.platform, seen_at = now(),
    created_at = case when public.push_tokens.player_id = v_me then public.push_tokens.created_at else now() end;
  -- At most 5 phones each: the ones not seen for longest go.
  delete from public.push_tokens where player_id = v_me and token in (
    select token from public.push_tokens where player_id = v_me order by seen_at desc offset 5);
end;
$$;

-- Logging out on this phone: no more pushes to it (only my own address can be dropped).
create function public.forget_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and player_id = public.me();
$$;

-- Profile: switch a group on or off.
create function public.set_push_group(p_group text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := public.me();
begin
  if v_me is null then perform public.deny('Log in first'); end if;
  if p_group not in ('payments', 'matches', 'team', 'cricsplit') then perform public.deny('Account safety notifications can''t be switched off'); end if;
  update public.profiles
     set push_off = case when p_on then array_remove(push_off, p_group)
                         else array(select distinct x from unnest(push_off || p_group) x order by 1) end
   where id = v_me;
end;
$$;

-- Profile: the groups I switched off.
create function public.my_push_off() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select push_off from public.profiles where id = public.me()), '{}')
$$;

-- Where a bell item goes: his phones, unless he switched its group off. (Its own function so the tests can check it.)
create function public.push_targets(p_notification uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select t.token
    from public.notifications n
    join public.profiles p on p.id = n.player_id
    join public.push_tokens t on t.player_id = n.player_id
   where n.id = p_notification
     and p.deleted_at is null and p.banned_at is null
     and not (public.push_group(n.kind) = any (p.push_off))
   order by t.seen_at desc
$$;

-- Each new bell item: hand it to Expo's push service for each of his phones. Never stops the bell item itself.
create function public.push_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to text[]; v_group text := public.push_group(new.kind); v_msgs jsonb;
begin
  if to_regnamespace('net') is null then return null; end if;
  select array_agg(x) into v_to from public.push_targets(new.id) x;
  if v_to is null then return null; end if;
  select jsonb_agg(jsonb_build_object(
           'to', tok, 'title', new.title, 'body', new.body, 'sound', 'default', 'priority', 'high',
           'channelId', v_group, 'data', jsonb_build_object('link', new.link, 'id', new.id)))
    into v_msgs from unnest(v_to) tok;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
    using 'https://exp.host/--/api/v2/push/send', v_msgs,
          '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
  return null;
exception when others then
  -- A push that can't go is not worth losing the bell item over.
  return null;
end;
$$;

create trigger push_after_notify after insert on public.notifications
  for each row execute function public.push_notification();

revoke execute on function public.push_group(text), public.push_targets(uuid), public.push_notification() from public, anon, authenticated;
revoke execute on function public.register_push_token(text, text), public.forget_push_token(text), public.set_push_group(text, boolean),
  public.my_push_off() from public, anon;
grant execute on function public.register_push_token(text, text), public.forget_push_token(text), public.set_push_group(text, boolean),
  public.my_push_off() to authenticated;

commit;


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
