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
 * (reason optional). The button stands at the end of the player's row (which must be `relative`, and keep that room free). Food, drinks and One player costs still count (owner, 10 Dec 2026).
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
      <button type="button" onClick={() => { setReason(""); setOpen(true); }} aria-label={waived ? "Undo waiver" : "Waive match fee"}
        className={`absolute right-0 top-3.5 min-h-11 w-16 rounded-full border max-[359px]:static max-[359px]:ml-14 text-sm font-semibold transition active:scale-95 ${waived ? "border-cta bg-cta text-cta-ink" : "border-line text-ink"}`}>
        {waived ? "Undo" : "Waive"}
      </button>
    );
  }
  return (
    <form action={action} className="flex w-full flex-wrap items-center gap-2 pl-14">
      <input type="hidden" name="match" value={matchId} />
      <input type="hidden" name="player" value={playerId} />
      <input type="hidden" name="waived" value={waived ? "false" : "true"} />
      {!waived && effect && <p className="w-full text-sm text-muted" data-testid="waive-effect">{effect}</p>}
      <div className="w-full">
        <ReasonPicker name="reason" picks={waived ? UNDO_PICKS : WAIVE_PICKS} optional={waived} value={reason} onChange={setReason}
          label={waived ? `Why remove ${playerName}'s waiver` : `Why waive ${playerName}`} size="md" />
      </div>
      <SubmitButton className={ui.buttonSmall} pending={waived ? "Removing…" : "Waiving…"}>{waived ? "Remove waiver" : "Waive match fee"}</SubmitButton>
      <button type="button" className="min-h-11 px-2 text-sm font-semibold text-muted" onClick={() => setOpen(false)}>Cancel</button>
      {state.error && <p className="w-full text-xs text-owe">{state.error}</p>}
    </form>
  );
}
