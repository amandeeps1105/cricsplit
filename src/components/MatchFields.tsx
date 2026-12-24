"use client";

import { useState } from "react";
import { HINTS, LIMITS } from "@shared/text-rules";
import { PlayerPicker } from "./PlayerPicker";
import { Ticket, TicketStub, dateParts } from "./Ticket";
import { ui } from "./ui";

/**
 * A match's details and who played (New Match, Repeat Last Match, Edit Match), with the match ticket filling in as they're
 * typed. The boxes keep their own values, as in any form; the ticket only follows them.
 */
export function MatchFields({ teamName, match, picker, children, onPicked }: {
  teamName: string;
  match: { opponent?: string; date: string; venue?: string };
  picker: Omit<Parameters<typeof PlayerPicker>[0], "onPicked">;
  /** Told who is ticked (last match's costs: only they can have paid). */
  onPicked?: (ids: Set<string>) => void;
  children?: React.ReactNode;
}) {
  const [opponent, setOpponent] = useState(match.opponent ?? "");
  const [date, setDate] = useState(match.date);
  const [venue, setVenue] = useState(match.venue ?? "");
  const [played, setPlayed] = useState(picker.initial.length);
  const [pick] = useState(() => (ids: Set<string>) => { setPlayed(ids.size); onPicked?.(ids); });
  const on = /^\d{4}-\d{2}-\d{2}$/.test(date) ? dateParts(date) : null;

  return (
    <>
      {/* The boxes below say the same to a screen reader. */}
      <div aria-hidden data-testid="match-ticket">
        <Ticket title={<>
          {teamName} <span className="text-base text-muted">vs</span>{" "}
          <span className={opponent.trim() ? "" : "text-muted"}>{opponent.trim() || "Opponent"}</span>
        </>} stub={<TicketStub top={on?.top} main={on?.main ?? "–"} bottom={on?.bottom} />}>
          <p className="break-words">{venue.trim() || "Ground"}, {played} played</p>
        </Ticket>
      </div>
      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="opponent" className={ui.label}>Opponent</label>
          <input id="opponent" name="opponent" className={ui.input} placeholder="Home XI" defaultValue={match.opponent} maxLength={LIMITS.opponent}
            onChange={(e) => setOpponent(e.target.value)} required />
          <p className={`${ui.hint} mt-1.5`}>{HINTS.teamName}</p>
        </div>
        <div>
          <div className="grid grid-cols-1 gap-x-2.5 gap-y-4 min-[350px]:grid-cols-2 [&>*]:min-w-0">
            <div>
              <label htmlFor="date" className={ui.label}>Date</label>
              <input id="date" name="date" type="date" defaultValue={match.date} className={ui.input} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="venue" className={ui.label}>Ground</label>
              <input id="venue" name="venue" className={ui.input} placeholder="Sector 21" defaultValue={match.venue} maxLength={LIMITS.ground}
                onChange={(e) => setVenue(e.target.value)} aria-describedby="venue-hint" required />
            </div>
          </div>
          <p id="venue-hint" className={`${ui.hint} mt-1.5`}>Ground: {HINTS.ground}</p>
        </div>
      </div>
      <div className="mt-7"><PlayerPicker {...picker} onPicked={pick} /></div>
      {children}
    </>
  );
}
