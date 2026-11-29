"use client";

import { useState } from "react";
import { ui } from "@/components/ui";
import { HINTS, LIMITS } from "@shared/text-rules";

/**
 * "Record a payment" (owner, 29 Nov 2026): Cash or UPI. For UPI, an optional line for the details
 * (UTR, app), saved as the payment's note and shown in History. Only there while UPI is picked.
 */
export function RecordHow() {
  const [how, setHow] = useState<"cash" | "upi">("cash");
  return (
    <>
      <input type="hidden" name="method" value={how} />
      <div className="flex gap-1 rounded-2xl bg-wash p-1" role="radiogroup" aria-label="How was it paid?">
        {([{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }] as const).map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={how === o.id} onClick={() => setHow(o.id)}
            className={`min-h-10 flex-1 rounded-xl text-sm font-semibold transition ${how === o.id ? "bg-card text-ink shadow-[0_2px_8px_-4px_rgb(11_15_20/0.45)]" : "text-muted"}`}>
            {o.label}
          </button>
        ))}
      </div>
      {how === "upi" && (
        <label className="block">
          <span className={ui.label}>UPI details (optional)</span>
          <input name="note" maxLength={LIMITS.reason} autoComplete="off" placeholder="UTR or app, e.g. Google Pay 412345678901"
            className={ui.input} aria-describedby="upi-details-hint" />
          <span id="upi-details-hint" className={`${ui.hint} mt-1 block normal-case`}>{HINTS.text} Shown in History.</span>
        </label>
      )}
    </>
  );
}
