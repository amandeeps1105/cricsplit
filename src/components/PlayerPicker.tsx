"use client";

import { useState } from "react";
import { Avatar } from "./kit";
import { CheckIcon } from "./icons";

/** Tap-to-tick grid of players, submitted as repeated "players" form fields. */
export function PlayerPicker({
  players,
  initial,
}: {
  players: { id: string; name: string }[];
  initial: string[];
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set(initial));
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const all = picked.size === players.length;

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <p className="text-sm font-semibold">
          Who played? <span className="numerals ml-1 text-lg text-outfield">{picked.size}</span>
        </p>
        <button type="button" className="text-sm font-semibold text-outfield"
          onClick={() => setPicked(all ? new Set() : new Set(players.map((p) => p.id)))}>
          {all ? "Clear all" : "Select all"}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {players.map((p) => {
          const on = picked.has(p.id);
          return (
            <label key={p.id}
              className={`relative flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition select-none ${
                on ? "border-outfield bg-turf" : "border-line bg-white hover:border-muted/40"
              }`}>
              <input type="checkbox" name="players" value={p.id} checked={on} onChange={() => toggle(p.id)} className="sr-only" />
              <Avatar name={p.name} size={30} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
              <span className={`grid h-5 w-5 place-items-center rounded-full ${on ? "bg-outfield text-white" : "border border-line"}`}>
                {on && <CheckIcon size={13} strokeWidth={3} />}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
