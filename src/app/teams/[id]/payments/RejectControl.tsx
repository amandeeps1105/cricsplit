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
        className={small ? "min-h-10 text-sm font-semibold capitalize text-muted underline decoration-ink/25 underline-offset-4 hover:text-owe" : `${ui.buttonGhost} !w-auto shrink-0 !px-6`}>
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
          <legend className="mb-1 text-sm font-semibold">Why are you reversing it?</legend>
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
        className={`${ui.input} basis-full`} aria-label="Reason" autoFocus />
      <SubmitButton className={ui.buttonDanger} pending="Saving…">{label}</SubmitButton>
      <button type="button" className={ui.buttonSmall} onClick={() => setOpen(false)}>Cancel</button>
      {label === "Not received" && (
        <p className="w-full text-sm text-muted">The payment is removed and counts as a late mark on their Form. Check your account first. You can undo this for 7 days.</p>
      )}
      {state.error && <p className="w-full text-sm text-owe">{state.error}</p>}
    </form>
  );
}
