"use client";

import { useActionState, useState } from "react";
import { setWaiver } from "@/lib/actions/matches";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { useRefreshOnOk } from "@/components/useRefreshOnOk";

export function WaiverControl({ matchId, playerId, waived }: { matchId: string; playerId: string; waived: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(setWaiver, {});
  useRefreshOnOk(state);

  if (waived) {
    return (
      <form action={action}>
        <input type="hidden" name="match" value={matchId} />
        <input type="hidden" name="player" value={playerId} />
        <input type="hidden" name="waived" value="false" />
        <SubmitButton className="text-xs font-semibold text-pitch underline-offset-2 hover:underline" pending="…">
          Undo waiver
        </SubmitButton>
        {state.error && <p className="mt-1 text-xs text-owe">{state.error}</p>}
      </form>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold capitalize text-muted underline-offset-2 hover:text-ink hover:underline">
        Waive
      </button>
    );
  }
  return (
    <form action={action} className="mt-2 flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="match" value={matchId} />
      <input type="hidden" name="player" value={playerId} />
      <input type="hidden" name="waived" value="true" />
      <input name="reason" placeholder="Reason, e.g. Player of the match" maxLength={100}
        className="min-w-0 flex-1 rounded-xl border border-line px-3 py-1.5 text-sm outline-none focus:border-ink focus:ring-4 focus:ring-ink/10" autoFocus />
      <SubmitButton className={ui.buttonSmall} pending="Waiving…">Waive fee</SubmitButton>
      <button type="button" className="text-sm text-muted" onClick={() => setOpen(false)}>Cancel</button>
      {state.error && <p className="w-full text-xs text-owe">{state.error}</p>}
    </form>
  );
}
