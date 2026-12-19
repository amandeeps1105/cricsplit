"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ui } from "@/components/ui";
import { completeProfile, type WelcomeState } from "./actions";
import { HINTS, LIMITS } from "@shared/text-rules";

export function WelcomeForm({ name, upi, addedByCaptain, next }: {
  name: string; upi: string; addedByCaptain: boolean;
  /** Where he was going (a team's join link), already checked to be one of our pages. */
  next: string;
}) {
  const [state, action, pending] = useActionState<WelcomeState, FormData>(completeProfile, {});

  return (
    <form action={action} className={`${ui.card} space-y-5 p-5`}>
      <input type="hidden" name="next" value={next} />
      {addedByCaptain && (
        <p className="rounded-2xl bg-turf px-3.5 py-2.5 text-sm text-pitch">
          Your captain already added you. Check your name below. Any matches recorded so far are now linked to you.
        </p>
      )}
      <div>
        <label htmlFor="full_name" className={ui.label}>
          Your name
        </label>
        <input id="full_name" name="full_name" className={ui.input} defaultValue={name === "Player" ? "" : name}
          maxLength={LIMITS.playerName} autoComplete="name" required />
        <p className={`${ui.hint} mt-1`}>{HINTS.playerName}</p>
      </div>
      <div>
        <label htmlFor="upi_id" className={ui.label}>
          UPI ID <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="upi_id" name="upi_id" className={ui.input} defaultValue={upi} placeholder="yourname@okaxis"
          autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <p className={`${ui.hint} mt-2`}>
          Needed if you're a treasurer or captain, so teammates can pay you. Only your captain and treasurer see it.
        </p>
      </div>
      <label className="flex gap-3 rounded-2xl border border-line p-3.5 normal-case">
        <input type="checkbox" name="consent" className="mt-0.5 h-5 w-5 shrink-0 accent-outfield" required />
        <span className="text-sm">
          I understand that my <strong>payment history is visible to captains and treasurers</strong> of teams I play
          for, and my <strong>Form rating is public</strong> to other CricSplit players. My phone number and UPI ID are
          never public.{" "}
          <Link href="/privacy" className={ui.link} target="_blank">
            Read the privacy notice
          </Link>
          .
        </span>
      </label>
      {state.error && <p className={ui.error} role="alert">{state.error}</p>}
      <button className={ui.button} disabled={pending}>
        {pending ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}
