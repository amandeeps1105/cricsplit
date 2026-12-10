"use client";

import { useActionState, useEffect, useState } from "react";
import { setWaiver } from "@/lib/actions/matches";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { useRefreshOnOk } from "@/components/useRefreshOnOk";
import { ReasonPicker } from "@/components/ReasonPicker";
import { UNDO_PICKS, WAIVE_PICKS } from "@shared/waiver-reasons";

/**
 * "Waive match fee": the player's share of every Everyone cost (ground, balls, umpire), reason required; or undo it
 * (reason optional). Food, drinks and One player costs still count (owner, 10 Dec 2026).
 */
export function WaiverControl({ matchId, playerId, playerName, waived, effect }: {
  matchId: string; playerId: string; playerName: string; waived: boolean;
  /** What waiving does, e.g. "Waives ₹33 (Ground Fee, Balls). Food and drinks still count." */
  effect?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, action] = useActionState(setWaiver, {});
  useRefreshOnOk(state);
  useEffect(() => { if (state.ok) setOpen(false); }, [state]);

  if (!open) {
    return (
      <button type="button" onClick={() => { setReason(""); setOpen(true); }}
        className={`text-xs font-semibold underline-offset-2 hover:underline ${waived ? "text-pitch" : "text-muted hover:text-ink"}`}>
        {waived ? "Undo waiver" : "Waive match fee"}
      </button>
    );
  }
  return (
    <form action={action} className="mt-2 flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="match" value={matchId} />
      <input type="hidden" name="player" value={playerId} />
      <input type="hidden" name="waived" value={waived ? "false" : "true"} />
      {!waived && effect && <p className="w-full text-xs text-muted" data-testid="waive-effect">{effect}</p>}
      <ReasonPicker name="reason" picks={waived ? UNDO_PICKS : WAIVE_PICKS} optional={waived} value={reason} onChange={setReason}
        label={waived ? `Why remove ${playerName}'s waiver` : `Why waive ${playerName}`} size="md" />
      <SubmitButton className={ui.buttonSmall} pending={waived ? "Removing…" : "Waiving…"}>{waived ? "Remove waiver" : "Waive match fee"}</SubmitButton>
      <button type="button" className="text-sm text-muted" onClick={() => setOpen(false)}>Cancel</button>
      {state.error && <p className="w-full text-xs text-owe">{state.error}</p>}
    </form>
  );
}
