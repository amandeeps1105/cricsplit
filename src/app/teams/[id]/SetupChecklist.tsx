"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckIcon, ChevronIcon } from "@/components/icons";
import { ui } from "@/components/ui";

/**
 * A new captain's first steps; ticks itself off and disappears once the first
 * match is finalized. The captain can hide it on this phone ("Hide").
 */
export function SetupChecklist({ teamId, players, matches, hasCosts, finalized, draftId }: {
  teamId: string; players: number; matches: number; hasCosts: boolean; finalized: boolean; draftId: string | null;
}) {
  const steps = [
    { done: players > 1, label: "Add your players", hint: "By mobile number, or share one join link in your WhatsApp group.", href: `/teams/${teamId}/players` },
    { done: matches > 0, label: "Create a match", hint: "Who played, the opponent and the date.", href: `/teams/${teamId}/matches/new` },
    { done: hasCosts, label: "Add the costs", hint: "Ground, balls, food: who paid and who shares.", href: draftId ? `/matches/${draftId}` : null },
    { done: finalized, label: "Finalize the match", hint: "Players see what they owe and can pay.", href: draftId ? `/matches/${draftId}` : null },
  ];
  const key = `cs-setup-hidden-${teamId}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { setShow(!localStorage.getItem(key)); } catch { setShow(true); }
  }, [key]);
  if (!show || steps.every((s) => s.done)) return null;
  const hide = () => {
    try { localStorage.setItem(key, "1"); } catch {}
    setShow(false);
  };
  const next = steps.findIndex((s) => !s.done);
  return (
    <section aria-labelledby="setup-title" className={`${ui.card} mt-4 p-4`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="setup-title" className="font-display text-lg font-semibold">Get your team going</h2>
        <span className="flex items-baseline gap-3">
          <span className="numerals text-sm text-muted">{steps.filter((s) => s.done).length} of {steps.length}</span>
          <button type="button" onClick={hide} className="text-sm font-semibold text-muted hover:text-ink">Hide</button>
        </span>
      </div>
      <ol className="mt-3 space-y-1">
        {steps.map((s, i) => {
          const body = (
            <>
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                s.done ? "bg-pitch text-card" : i === next ? "border-2 border-outfield text-pitch" : "border-2 border-line text-muted"}`}>
                {s.done ? <CheckIcon size={13} strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${s.done ? "text-muted line-through" : ""}`}>{s.label}</span>
                {!s.done && i === next && <span className="block text-xs text-muted">{s.hint}</span>}
              </span>
              {!s.done && s.href && <ChevronIcon size={16} className="text-muted" />}
            </>
          );
          return (
            <li key={s.label}>
              {!s.done && s.href
                ? <Link href={s.href} className="flex items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-wash">{body}</Link>
                : <div className="flex items-center gap-3 px-2 py-2">{body}</div>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
