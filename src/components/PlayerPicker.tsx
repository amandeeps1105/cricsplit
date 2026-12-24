"use client";

import { useEffect, useState } from "react";
import { Faces, type Face } from "./Faces";
import { CheckIcon } from "./icons";

/** "Who Played?": tap the faces, submitted as repeated "players" form fields. */
export function PlayerPicker({
  players,
  initial,
  last,
  onPicked,
}: {
  players: Face[];
  initial: string[];
  /** The team's latest match, to tick the same players in one tap. */
  last?: { ids: string[]; label: string };
  /** Told who is ticked, at first and after every change. */
  onPicked?: (ids: Set<string>) => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set(initial));
  useEffect(() => { onPicked?.(picked); }, [picked, onPicked]);
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const all = picked.size === players.length;
  const sameAsLast = !!last && picked.size === last.ids.length && last.ids.every((id) => picked.has(id));

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 px-1.5">
        <h2 className="font-display text-xl font-[550] tracking-[-0.02em]">
          Who Played? <span className="numerals ml-0.5 font-normal text-muted" data-testid="who-played-count">{picked.size}</span>
        </h2>
        <button type="button" className="min-h-11 text-[15px] font-semibold capitalize text-muted"
          onClick={() => setPicked(all ? new Set() : new Set(players.map((p) => p.id)))}>
          {all ? "Clear all" : "Select all"}
        </button>
      </div>
      {last && (
        <button type="button" onClick={() => setPicked(new Set(last.ids))} aria-pressed={sameAsLast}
          className="card-surface mb-5 flex min-h-14 w-full items-center justify-between gap-3 px-[1.125rem] py-2.5 text-left normal-case">
          <span className="min-w-0">
            <span className="block font-semibold">Same as Last Match</span>
            <span className="block break-words text-sm text-muted">{last.ids.length} players, {last.label}</span>
          </span>
          {sameAsLast
            ? <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cta text-cta-ink"><CheckIcon size={14} strokeWidth={3} /></span>
            : <span className="shrink-0 text-[15px] font-semibold">Use</span>}
        </button>
      )}
      <Faces players={players} picked={picked} onToggle={toggle} name="players" listLabel="Who played?" />
    </div>
  );
}
