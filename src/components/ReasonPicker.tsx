"use client";

import { useState } from "react";
import { SOMETHING_ELSE } from "@shared/waiver-reasons";

/**
 * A reason for waiving, reducing or undoing a fee: quick picks, or "Something else…" to type one
 * (shared/waiver-reasons.ts has the picks and the rules). With `name`, the chosen reason is also
 * sent with the surrounding form.
 */
export function ReasonPicker({
  picks, value, onChange, label, optional = false, name, size = "sm",
}: {
  picks: readonly string[];
  value: string;
  onChange: (reason: string) => void;
  /** For screen readers, e.g. "Reason for Rahul". */
  label: string;
  /** Undo waiver: a reason isn't needed. */
  optional?: boolean;
  name?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [other, setOther] = useState(value !== "" && !picks.includes(value));
  const box = size === "lg" ? "min-h-11 bg-field px-2.5 py-1" : size === "md" ? "bg-card px-3 py-1.5" : "bg-card px-2 py-1";
  return (
    <span className={`flex min-w-0 flex-1 flex-wrap items-center gap-2 ${size === "lg" ? "basis-40" : ""}`}>
      <select
        value={other ? SOMETHING_ELSE : value}
        onChange={(e) => {
          const v = e.target.value;
          setOther(v === SOMETHING_ELSE);
          onChange(v === SOMETHING_ELSE ? "" : v);
        }}
        className={`min-w-0 max-w-full rounded-xl border border-line ${box} text-sm`}
        aria-label={label}
      >
        <option value="">{optional ? "No reason (optional)" : "Pick a reason…"}</option>
        {picks.map((p) => <option key={p} value={p}>{p}</option>)}
        <option value={SOMETHING_ELSE}>{SOMETHING_ELSE}</option>
      </select>
      {other && (
        <input
          value={value}
          maxLength={100}
          autoFocus
          placeholder="Type the reason"
          onChange={(e) => onChange(e.target.value)}
          className={`min-w-0 flex-1 rounded-xl border border-line ${box} text-sm outline-none focus:border-ink focus:ring-4 focus:ring-ink/10`}
          aria-label={`${label} (typed)`}
        />
      )}
      {name && <input type="hidden" name={name} value={value} />}
    </span>
  );
}
