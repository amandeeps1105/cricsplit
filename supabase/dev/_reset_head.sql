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
drop table if exists public.save_keys, public.app_numbers, public.team_start_requests, public.availability_answers, public.availability_questions, public.team_join_requests, public.team_join_links, public.payment_proof_views, public.payment_proof_files, public.reports, public.account_actions, public.email_checks, public.session_logins, public.number_deletions, public.code_sends, public.app_config, public.notifications, public.contact_changes, public.held_numbers, public.contact_change_requests, public.login_security, public.account_notices, public.rate_events, public.rate_limits, public.announcements, public.adjustment_questions, public.match_adjustments, public.nav_timings, public.match_statements, public.message_log, public.former_numbers, public.app_settings, public.money_transfers, public.audit_log, public.payments, public.expense_shares, public.expenses,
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
        'team_lifecycle','delete_team','close_team','reopen_team','players_owed','reopen_match','my_deletion_check','complete_pending_deletions','team_deletion_requests','recently_signed_in','mask_email','admin_overview','admin_players','admin_team_list','admin_matches','admin_attention','admin_activity','team_match_progress','match_allocation','match_unpaid','app_open','runs_open_team','one_team_stops_me','guard_one_team','default_team_max','give_up_allowed','admin_set_switch','guard_creation','refresh_hold','my_hold','settle_write_off','team_given_up','phone_fingerprint','merge_profiles','restore_former','forget_expired_numbers','write_off_portions','write_off_cover_options','cron_key_ok','set_auto_reminders','due_reminders','cron_due_reminders','admin_due_reminders','log_message','payment_message_data','invite_message_data','admin_messages','is_admin_account','admin_check','admin_set_can_create_teams','admin_blocked_from_teams','can_i_create_teams','signups_open','guard_signup','match_fingerprint','match_payment_dates','admin_match_statement','check_statement','team_former_players','log_nav_timing','admin_nav_timings','archive_due_matches','match_archived','archive_match','guard_share_sign','match_original_total','count_adjustment','promote_adjustments','add_adjustment','cancel_adjustment','correct_adjustment','question_adjustment','answer_question','withdraw_question','admin_settle_adjustment','adjustment_message_data','match_adjustment_list','my_questioned_adjustments','current_announcement','admin_post_announcement','admin_end_announcement','admin_announcements','pay_grade_inputs','on_time_streak_calc','my_on_time_streak','recent_announcements','my_activity','admin_weekly_money','match_paid_status','match_payments_for','match_pay_details','my_payment_matches','mark_announcements_seen','clean_team_name','clean_ground','clean_free_text','storage_url_ok','refuse_repeat','clean_line','clean_multiline','has_link','mixed_alphabets','clean_name','clean_message_text','clean_profile_text','clean_team_text','clean_match_text','clean_expense_text','clean_adjustment_text','clean_question_text','clean_waive_text','clean_share_text','clean_payment_text','clean_transfer_text','clean_announcement_text','rate_limit','limit_claims','limit_add_player','limit_create_team','limit_create_match','limit_question','my_upi_status','upi_recently_changed','claim_account_notices','log_account_notice','cricsplit_number','admin_undoing','check_new_number','email_state','guard_contact_change','after_number_change','after_email_change','my_number_change','request_number_change','confirm_contact_change','preview_contact_change','cancel_number_change','phone_code_allowed','cancel_email_change','my_email_trust','admin_contact_changes','admin_undo_contact_change','notif_rupees','notif_text','notif_first_name','notif_match_label','notify','my_bell_status','mark_notifications_read','open_notification','delete_old_notifications','notify_payment','clear_reject_kind','notify_match','notify_member','notify_team','notify_adjustment','notify_question','notify_account','forget_notifications','not_received_message_data','version_parts','app_update_required','admin_set_app_version','login_code_allowed','my_session_id','session_live','admin_email_ok','device_label','india_time','after_new_session','email_check_needed','claim_session','my_logins','log_out_everywhere','my_email_check','start_email_check','verify_email_check','admin_clear_email_check','junk_mobile','undeliverable_code','whatsapp_undeliverable','adding_paused_until','add_player_allowance','admin_set_team_max_players','deletion_allowed_from','standing_of','hold_message','me_active','require_me_to_pay','my_hold_message','guard_team_roles','standing_target','standing_notice','hand_over_teams','admin_warn','admin_hold','admin_ban','admin_lift','standing_flags','admin_standings','admin_player_standing','my_standing','cron_forget_account_actions','report_kind','report_target','raise_report','withdraw_report','my_reports','team_disputes','admin_reports','admin_set_report','cron_forget_reports','touch_last_seen','last_seen_shared','team_last_seen','whatsapp_status','admin_message_totals','can_upload_payment_proof','can_see_payment_proof','proof_marked_for_delete','start_payment_proof','take_payment_proof','replace_payment_proof','discard_payment_proof','payment_proof_paths','payment_has_proof','admin_view_payment_proof','cron_payment_proofs_due','cron_payment_proofs_deleted','take_payment_proof_for','match_payment_ids_for','match_proofs','team_open_dues','waiver_reason_problem','check_waive_reason','check_share_reason','rupees_text','waiver_notes','even_share','waivers_for','my_waivers','player_card','new_short_id','cat_label','usual_share','match_log','normal_share','advance_allowed','check_advance','recorded_payment_message_data','player_match_dues','player_covered_paise','team_owed_back_by_match','match_owed_message_data','team_payment_matches','reverse_allowed','match_paybacks_for','name_key','create_match_with_costs','team_join_link','share_join_link','stop_join_link','join_link_info','ask_to_join','my_join_requests','team_join_requests_list','answer_join_request','settle_join_request','forget_join_requests','cron_forget_join_requests','availability_allowed','require_availability','availability_when','check_availability','ask_availability','change_availability','cancel_availability','answer_availability','my_availability','availability_question','create_match_from_question','forget_availability','cron_forget_availability','team_start_problem','my_team_start','team_start_approved','ask_to_start_team','admin_team_requests','team_decline_text','admin_answer_team_request','forget_team_start_requests','cron_forget_team_start_requests','admin_set_default_team_max','start_admin_reconfirm','payment_match_ids','report_matches','my_team_ids','my_managed_team_ids','my_player_ids','save_key','saved_before','remember_save','tell_once','match_paybacks')
  loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end $$;
drop type if exists public.member_status, public.match_status, public.split_type, public.share_adjustment,
  public.expense_category, public.payment_direction, public.payment_method, public.payment_status cascade;

-- ----------------------------------------------------------------------------
-- Fresh schema
-- ----------------------------------------------------------------------------
