"use client";

import { createContext, useContext, useId, useState } from "react";
import { PaidIcon, ReviewIcon } from "@/components/icons";
import type { PayBackLine } from "@shared/pay-back";

/**
 * A player who paid upfront: the row shows only a sign ("Paid back", or "To get ₹30"); the details stand under the row, and a tap closes or opens them
 * (owner, 29 Dec 2026). The sign stands beside his amount and the details below everything, so they share the open state here.
 * The details take the row's full width and the sign never changes size, so nothing moves sideways.
 */
const Open = createContext<{ open: boolean; toggle: () => void; id: string } | null>(null);

export function PayBackRow({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true); // open at first, for now (owner, 29 Dec 2026)
  const id = useId();
  return <Open.Provider value={{ open, id, toggle: () => setOpen((o) => !o) }}>{children}</Open.Provider>;
}

export function PayBackSign({ label, done, who }: { label: string; done: boolean; who: string }) {
  const row = useContext(Open)!;
  return (
    <button type="button" onClick={row.toggle} aria-expanded={row.open} aria-controls={row.id} aria-label={`${label}. Details for ${who}`} data-testid="pay-back-sign"
      className={`pay-back-sign relative ml-auto flex items-center justify-end gap-1 whitespace-nowrap rounded-md text-sm after:absolute after:-inset-x-2 after:-inset-y-3 focus-visible:outline-2 focus-visible:outline-outfield ${done ? "text-pitch" : "text-gold-ink"}`}>
      {done ? <PaidIcon size={18} className="shrink-0" /> : <ReviewIcon size={18} className="shrink-0" />}<span className="numerals">{label}</span>
    </button>
  );
}

export function PayBackDetails({ lines, note }: { lines: PayBackLine[]; note: string | null }) {
  const row = useContext(Open)!;
  if (!row.open) return null;
  return (
    <div id={row.id} className="w-full min-w-0 basis-full rounded-2xl bg-wash px-4 py-2.5 text-[15px]" data-testid="pay-back-details">
      <dl>
        {lines.map((l, i) => (
          <div key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1">
            <dt className="shrink-0 text-muted">{l.label}</dt>
            <dd className="numerals min-w-0 flex-1 break-words text-right font-medium">{l.value}</dd>
            {l.sub && <dd className="numerals w-full text-right text-sm text-muted">{l.sub}</dd>}
          </div>
        ))}
      </dl>
      {note && <p className="border-t border-line pb-0.5 pt-2 text-sm text-muted">{note}</p>}
    </div>
  );
}
