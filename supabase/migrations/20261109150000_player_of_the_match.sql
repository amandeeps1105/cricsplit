-- Wording: "Man of the match" is now "Player of the match". Update reasons
-- already saved on waivers and fee changes.
update public.match_participants
   set waive_reason = regexp_replace(waive_reason, 'man of the match', 'Player of the match', 'i')
 where waive_reason ~* 'man of the match';
update public.expense_shares
   set adjustment_reason = regexp_replace(adjustment_reason, 'man of the match', 'Player of the match', 'i')
 where adjustment_reason ~* 'man of the match';
