"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GradeBadge } from "./kit";
import { ui } from "./ui";
import { GRADE_HINTS, GRADE_LABELS, GRADES } from "@/lib/money/payScore";

const DAYS = [
  ["Same day or next day", "1.00"],
  ["2 to 3 days", "0.85"],
  ["4 to 7 days", "0.65"],
  ["8 to 14 days", "0.35"],
  ["15 to 30 days", "0.10"],
  ["Over 30 days, or still unpaid", "0"],
];
const CUTOFFS: Record<string, string> = {
  "A+": "Never late",
  A: "0.80 or more",
  B: "0.60 to 0.79",
  C: "0.40 to 0.59",
  D: "0.20 to 0.39",
  E: "Below 0.20",
};

/** "How Form is worked out" link with a popup explaining the rating. */
export function FormInfo({ label = "How Form is worked out" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="mt-1.5 text-sm font-semibold capitalize text-pitch underline-offset-2 hover:underline">
        {label}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center"
            onClick={() => setOpen(false)}>
            <div role="dialog" aria-modal="true" aria-labelledby="form-info-title" onClick={(e) => e.stopPropagation()}
              className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-[1.75rem] bg-card p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h2 id="form-info-title" className="font-display text-xl font-semibold capitalize">How Form is worked out</h2>
                <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Close"
                  className="-mr-1 -mt-1 grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-wash">✕</button>
              </div>
              <p className="mt-1 text-sm text-muted">
                Every finalized match where you have something to pay counts. The clock starts when the captain or treasurer finalizes the
                match, and stops the moment you submit your payment.
              </p>

              <h3 className="mt-4 text-sm font-bold capitalize">1. Each match scores points</h3>
              <table className="mt-1.5 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-1.5 font-semibold">Paid within</th>
                    <th className="py-1.5 text-right font-semibold">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {DAYS.map(([d, p]) => (
                    <tr key={d}>
                      <td className="py-1.5">{d}</td>
                      <td className="numerals py-1.5 text-right font-semibold">{p}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <h3 className="mt-4 text-sm font-bold capitalize">2. Recent matches count most</h3>
              <p className="mt-1 text-sm text-muted">
                Your last 20 matches are averaged. The latest counts fully, the one before 90%, then 81%, and so on, so you can always
                improve. A match you still haven&apos;t paid for always counts fully, however old it is.
              </p>

              <h3 className="mt-4 text-sm font-bold capitalize">3. The average becomes your Form</h3>
              <table className="mt-1.5 w-full text-sm">
                <tbody className="divide-y divide-line border-y border-line">
                  {GRADES.map((g) => (
                    <tr key={g}>
                      <td className="py-1.5 pr-2"><GradeBadge grade={g} size={26} /></td>
                      <td className="py-1.5 font-semibold">{GRADE_LABELS[g]}</td>
                      <td className="numerals py-1.5 text-right text-muted">{CUTOFFS[g]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1.5 text-xs text-muted">{GRADES.map((g) => `${g}: ${GRADE_HINTS[g]}`).join(". ")}.</p>

              <h3 className="mt-4 text-sm font-bold capitalize">Good to know</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                <li>Late means more than 3 days after the match is finalized.</li>
                <li>While your payment is In Review, that match is left out until it&apos;s approved, then it counts from when you paid.</li>
                <li>A payment marked &quot;not received&quot; counts as one extra late mark.</li>
                <li>Waived matches don&apos;t count. You&apos;re rated from your first match; until 5 it says &quot;based on N matches&quot;.</li>
              </ul>

              <button type="button" onClick={() => setOpen(false)} className={`${ui.button} mt-5`}>Got it</button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
