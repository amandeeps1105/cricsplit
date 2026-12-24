"use client";

import { useState } from "react";
import { Fold } from "@/components/Fold";
import { HistoryIcon } from "@/components/icons";
import { ui } from "@/components/ui";

export interface MatchLogLine { at: string; who: string; what: string; tone: "green" | "gold" | "red" | "neutral" }

const WHEN = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const DOT: Record<MatchLogLine["tone"], string> = { green: "bg-pitch", gold: "bg-gold-ink", red: "bg-owe", neutral: "bg-faint" };

/**
 * Match log (owner, 9 Dec 2026): who did what in this match, newest first, from public.match_log.
 * Only the captain, treasurer and admin get it. Closed until tapped, 10 lines at a time; `open`: the list on its own (the
 * draft's Log tab).
 */
export function MatchLog({ lines, open = false }: { lines: MatchLogLine[]; open?: boolean }) {
  const [shown, setShown] = useState(10);
  const list = (
    <>
      <ol className="divide-y divide-line">
        {lines.slice(0, shown).map((l, i) => (
          <li key={`${l.at}-${i}`} className="flex gap-3 px-4 py-2.5">
            <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[l.tone] ?? DOT.neutral}`} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{l.who}</span> {l.what}
              <span className="block text-xs text-muted">{WHEN.format(new Date(l.at))}</span>
            </span>
          </li>
        ))}
      </ol>
      {lines.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + 20)} className="w-full border-t border-line py-3 text-sm font-semibold text-muted">
          Show more
        </button>
      )}
    </>
  );
  if (open) return <div className={`${ui.card} overflow-hidden`} data-testid="match-log">{list}</div>;
  return (
    <div className="-mx-1.5 border-t border-line">
      <Fold testId="match-log" icon={<HistoryIcon size={20} />} title="Match Log" bodyClassName=""
        hint={<>{lines.length} {lines.length === 1 ? "entry" : "entries"} | only captain, treasurer and admin</>}>
        {list}
      </Fold>
    </div>
  );
}
