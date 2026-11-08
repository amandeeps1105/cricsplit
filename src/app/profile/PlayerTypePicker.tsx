"use client";

import { useState } from "react";
import { PLAYER_TYPES, type PlayerType } from "@/lib/profile";

export function PlayerTypePicker({ initial }: { initial: PlayerType | null }) {
  const [value, setValue] = useState<PlayerType | "">(initial ?? "");
  return (
    <div>
      <input type="hidden" name="player_type" value={value} />
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Player type">
        {PLAYER_TYPES.map((t) => {
          const on = value === t.value;
          return (
            <button key={t.value} type="button" role="radio" aria-checked={on} onClick={() => setValue(t.value)}
              className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition active:scale-[0.98] ${
                on ? "border-turf-deep bg-turf-deep text-white" : "border-line bg-white text-ink"
              }`}>
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
