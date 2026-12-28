"use client";

import { useState } from "react";
import { PLAYER_TYPES, type PlayerType } from "@shared/profile";

/** Pick any number of roles (e.g. Batter + Wicket-keeper). */
export function PlayerTypePicker({ initial }: { initial: PlayerType[] }) {
  const [picked, setPicked] = useState<PlayerType[]>(initial);
  const toggle = (t: PlayerType) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  return (
    <div>
      {picked.map((t) => (
        <input key={t} type="hidden" name="player_types" value={t} />
      ))}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Player type">
        {PLAYER_TYPES.map((t) => {
          const on = picked.includes(t.value);
          return (
            <button key={t.value} type="button" aria-pressed={on} onClick={() => toggle(t.value)}
              className={`flex min-h-[2.875rem] items-center justify-center gap-1.5 rounded-full border px-2 text-[15px] font-semibold capitalize transition active:scale-[0.98] ${
                on ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink"
              }`}>
              {on && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              )}
              {t.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-muted">Pick all that apply.</p>
    </div>
  );
}
