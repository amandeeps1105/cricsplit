"use client";

import { useState } from "react";
import { Avatar } from "./kit";
import { CheckIcon } from "./icons";

/** Tap-to-tick list of players, one per row, submitted as repeated "players" form fields. */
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
          Who played? <span className="numerals ml-1 text-lg text-pitch">{picked.size}</span>
        </p>
        <button type="button" className="text-sm font-semibold text-pitch"
          onClick={() => setPicked(all ? new Set() : new Set(players.map((p) => p.id)))}>
          {all ? "Clear all" : "Select all"}
        </button>
      </div>
      <ul className={`divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card`}>
        {players.map((p) => {
          const on = picked.has(p.id);
          return (
            <li key={p.id}>
            <label
              className={`flex cursor-pointer items-center gap-3 px-4 py-3 transition select-none focus-within:bg-turf/60 ${
                on ? "bg-turf" : "hover:bg-turf/40"
              }`}>
              <input type="checkbox" name="players" value={p.id} checked={on} onChange={() => toggle(p.id)} className="sr-only" />
              <Avatar name={p.name} size={36} />
              <span className="min-w-0 flex-1 font-medium">{p.name}</span>
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${on ? "bg-outfield text-white" : "border-2 border-line"}`}>
                {on && <CheckIcon size={14} strokeWidth={3} />}
              </span>
            </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
