"use client";

import { useActionState, useState } from "react";
import { rejectPayment } from "@/lib/actions/payments";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { useRefreshOnOk } from "@/components/useRefreshOnOk";

/**
 * "Not received" (payment In Review) or "Reverse" (approved payment), with a
 * short reason so the player knows why. Reversing a player's own submission
 * asks whether the money never arrived (late mark) or it was a mistake.
 */
export function RejectControl({
  teamId,
  paymentId,
  label,
  small,
  askWhy,
}: {
  teamId: string;
  paymentId: string;
  label: string;
  small?: boolean;
  askWhy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(rejectPayment, {});
  useRefreshOnOk(state);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className={small ? "text-xs font-semibold capitalize text-muted underline-offset-2 hover:text-owe hover:underline" : ui.buttonSmall}>
        {label}
      </button>
    );
  }
  return (
    <form action={action} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="team" value={teamId} />
      <input type="hidden" name="payment" value={paymentId} />
      {askWhy && (
        <fieldset className="w-full space-y-1.5 text-sm">
          <legend className="mb-1 text-xs font-semibold text-muted">Why are you reversing it?</legend>
          <label className="flex items-start gap-2 normal-case">
            <input type="radio" name="why" value="never_arrived" required className="mt-1 accent-[var(--color-owe)]" />
            <span><b>The money never arrived.</b> <span className="text-muted">Counts as a late mark on their Form.</span></span>
          </label>
          <label className="flex items-start gap-2 normal-case">
            <input type="radio" name="why" value="mistake" required className="mt-1 accent-[var(--color-pitch)]" />
            <span><b>My mistake</b> (wrong player or amount). <span className="text-muted">No effect on their Form.</span></span>
          </label>
        </fieldset>
      )}
      <input name="reason" required maxLength={200} placeholder={askWhy ? "Reason, e.g. Approved the wrong player" : "Reason, e.g. Not in my account"}
        className="min-w-0 flex-1 rounded-xl border border-line bg-card px-3 py-1.5 text-sm outline-none focus:border-ink focus:ring-4 focus:ring-ink/10" autoFocus />
      <SubmitButton className={ui.buttonDanger} pending="…">{label}</SubmitButton>
      <button type="button" className="text-sm text-muted" onClick={() => setOpen(false)}>Cancel</button>
      {label === "Not received" && (
        <p className="w-full text-xs text-muted">The payment is removed and counts as a late mark on their Form. Check your account first. You can undo this for 7 days.</p>
      )}
      {state.error && <p className="w-full text-xs text-owe">{state.error}</p>}
    </form>
  );
}
