"use client";

import { useState } from "react";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { ui } from "@/components/ui";

/**
 * The UPI ID box on Profile. Changing or removing a saved UPI ID needs a fresh
 * WhatsApp code (the database checks it too): once you edit it, the code step
 * appears right under the box. Adding your first UPI ID doesn't need one.
 */
export function UpiField({ saved, masked, codeNeeded, confirmed, phone }: {
  /** Your real UPI ID, or "" if none. */
  saved: string;
  /** How others see it. */
  masked: string | null;
  /** You have one saved (or removed one before). */
  codeNeeded: boolean;
  /** A code or login in the last 10 minutes. */
  confirmed: boolean;
  phone: string | null;
}) {
  const [value, setValue] = useState(saved);
  const changing = codeNeeded && value.trim().toLowerCase() !== saved.trim().toLowerCase();

  return (
    <div>
      <label htmlFor="upi_id" className={ui.label}>UPI ID <span className="font-normal text-muted">(optional)</span></label>
      <input id="upi_id" name="upi_id" value={value} onChange={(e) => setValue(e.target.value)} placeholder="yourname@okaxis"
        autoCapitalize="none" autoCorrect="off" spellCheck={false} className={ui.input} />
      <p className={`${ui.hint} mt-1.5`}>
        Stored encrypted. Others see it masked ({masked ?? "ab••••@okaxis"}); it&apos;s only used inside the QR code or the
        Copy button when someone pays you.
      </p>
      {changing && (
        <div className="mt-3 space-y-3">
          <p className="rounded-2xl bg-gold-soft px-3 py-2 text-sm text-gold-ink" role="note">
            {value.trim() ? "Changing" : "Removing"} your UPI ID needs a WhatsApp code, so no one else can send your team&apos;s money
            somewhere else. We&apos;ll also let you know on WhatsApp and by email.
          </p>
          {confirmed ? (
            <p className={ui.success} role="status">Confirmed it&apos;s you. Save within 10 minutes.</p>
          ) : (
            <ConfirmItsYou phone={phone} title="Confirm it's you" codeLabel="Enter the code to change your UPI ID" next="/profile#details" />
          )}
        </div>
      )}
    </div>
  );
}
