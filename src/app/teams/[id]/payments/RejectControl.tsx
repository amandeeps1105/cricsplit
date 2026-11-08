"use client";

import { useActionState, useState } from "react";
import { rejectPayment } from "@/lib/actions/payments";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";

/** "Not received" / "Reverse" with a short reason, so the player knows why. */
export function RejectControl({ teamId, paymentId, label, small }: { teamId: string; paymentId: string; label: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(rejectPayment, {});
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className={small ? "text-xs font-semibold capitalize text-muted underline-offset-2 hover:text-ball hover:underline" : ui.buttonSmall}>
        {label}
      </button>
    );
  }
  return (
    <form action={action} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="team" value={teamId} />
      <input type="hidden" name="payment" value={paymentId} />
      <input name="reason" required maxLength={200} placeholder="Reason, e.g. Not in my account"
        className="min-w-0 flex-1 rounded-lg border border-line px-3 py-1.5 text-sm outline-none focus:border-outfield" autoFocus />
      <SubmitButton className={ui.buttonDanger} pending="…">{label}</SubmitButton>
      <button type="button" className="text-sm text-muted" onClick={() => setOpen(false)}>Cancel</button>
      {label === "Not received" && (
        <p className="w-full text-xs text-muted">The payment is removed and counts as a late mark on their Pay Grade. Check your account first.</p>
      )}
      {state.error && <p className="w-full text-xs text-ball">{state.error}</p>}
    </form>
  );
}
