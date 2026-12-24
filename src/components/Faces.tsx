"use client";

import { shortNames } from "@shared/short-names";
import { Avatar } from "./kit";
import { CheckIcon } from "./icons";

export interface Face { id: string; name: string; avatar?: string | null }

/**
 * Players as round faces, four in a row: tap to tick. Real checkboxes (or radio buttons with `one`), so they submit with the
 * form and work with a keyboard. Screen readers hear the full name; two players with the same first name show as "Rahul S.".
 */
export function Faces({ players, picked, onToggle, name, one = false, label, under, listLabel }: {
  players: Face[];
  picked: Set<string>;
  onToggle: (id: string) => void;
  /** The form field's name. */
  name: string;
  /** Only one can be picked. */
  one?: boolean;
  /** What a screen reader hears for a player, if not just the name. */
  label?: (name: string) => string;
  /** A small line under a player's name (his share). */
  under?: (id: string) => React.ReactNode;
  listLabel: string;
}) {
  const short = shortNames(players);
  return (
    <ul className="grid grid-cols-4 gap-x-1.5 gap-y-3.5" aria-label={listLabel}>
      {players.map((p) => {
        const on = picked.has(p.id);
        const small = under?.(p.id);
        return (
          <li key={p.id}>
            <label className={`face ${on ? "" : "face-off"}`} title={p.name}>
              <input type={one ? "radio" : "checkbox"} name={name} value={p.id} checked={on} onChange={() => onToggle(p.id)}
                className="absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0" aria-label={label?.(p.name)} />
              <span className="face-photo">
                <Avatar name={p.name} src={p.avatar} size={56} />
                {on && <span className="face-tick"><CheckIcon size={13} strokeWidth={3.4} /></span>}
              </span>
              <span className="sr-only">{p.name}</span>
              <span aria-hidden className="line-clamp-2 w-full break-words">{short.get(p.id)}</span>
              {small && <span className="numerals block text-[13px] font-medium text-muted">{small}</span>}
            </label>
          </li>
        );
      })}
    </ul>
  );
}
