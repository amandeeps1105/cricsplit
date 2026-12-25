"use client";

import { Pending } from "@/components/forms";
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
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      {addedByCaptain && (
        <div className={`${ui.card} p-[1.125rem]`}>
          <p className="font-semibold">Your captain already added you.</p>
          <p className="mt-0.5 text-sm text-muted">Check your name below. Any matches recorded so far are now linked to you.</p>
        </div>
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
      <label className={`${ui.card} flex gap-3 p-4 normal-case`}>
        <input type="checkbox" name="consent" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-cta)]" required />
        <span className="text-sm leading-relaxed">
          I understand that my <strong>payment history is visible to captains and treasurers</strong> of teams I play
          for, and my <strong>Form rating is public</strong> to other CricSplit players. My phone number and UPI ID are
          never public.{" "}
          <Link href="/privacy" className={`${ui.link} !normal-case`} target="_blank">
            Read the privacy notice
          </Link>
          .
        </span>
      </label>
      {state.error && <p className={ui.error} role="alert">{state.error}</p>}
      <button className={ui.button} disabled={pending}>
        {pending ? <Pending>Saving…</Pending> : "Continue"}
      </button>
    </form>
  );
}
