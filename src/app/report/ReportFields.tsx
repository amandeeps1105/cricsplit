"use client";

import { useState } from "react";
import { ui } from "@/components/ui";
import { REPORT_LIMITS, REPORT_REASONS, type ReportTarget } from "@shared/reports";
import { HINTS } from "@shared/text-rules";

/**
 * The reason and the note. Kept in state so a refused send doesn't clear them, and the
 * note is required for "Something else" before anything is sent.
 */
export function ReportFields({ target }: { target: ReportTarget }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  return (
    <>
      <fieldset className="space-y-2">
        <legend className={ui.label}>What&apos;s wrong?</legend>
        {REPORT_REASONS[target].map((r) => (
          <label key={r.value} className="flex items-start gap-2.5 rounded-2xl border border-line px-3.5 py-3">
            <input type="radio" name="reason" value={r.value} required checked={reason === r.value}
              onChange={() => setReason(r.value)} className="mt-1 accent-[var(--color-outfield)]" />
            <span>{r.label}</span>
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor="report-note" className={ui.label}>{reason === "other" ? "Say what the problem is" : "A few words (optional)"}</label>
        <textarea id="report-note" name="note" rows={3} maxLength={REPORT_LIMITS.note} className={ui.input}
          value={note} onChange={(e) => setNote(e.target.value)} required={reason === "other"} />
        <p className={`${ui.hint} mt-1`}>{HINTS.text}</p>
      </div>
    </>
  );
}
