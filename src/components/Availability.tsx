import Link from "next/link";
import { clockTime, ANSWER_LABEL, countsText, type Answer, type AvailabilityRow } from "@shared/availability";
import { longDate, shortDateTime } from "@/lib/format";
import { Chip } from "./kit";
import { ChevronIcon, PeopleIcon } from "./icons";
import { ui } from "./ui";

export const ANSWER_TONE: Record<Answer, "green" | "gold" | "neutral"> = { in: "green", maybe: "gold", out: "neutral" };

/** Open "Who's playing" questions (W28), on Home and the team page. Tap one to answer or see everyone. */
export function AvailabilityCards({ rows, showTeam = false }: { rows: AvailabilityRow[]; showTeam?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-3" aria-label="Who's playing">
      {rows.map((q) => {
        const open = Date.now() <= new Date(q.reply_by).getTime();
        return (
          <li key={q.id}>
            <Link href={`/playing/${q.id}`}
              className={`${ui.card} flex items-center gap-3 px-4 py-3.5 transition active:scale-[0.99] ${open && !q.my_answer ? "!border-gold-line !bg-gold-soft" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{showTeam ? `${q.team_name} vs ${q.opponent}` : `Who's playing? vs ${q.opponent}`}</span>
                <span className="mt-0.5 block text-sm text-muted">{longDate(q.match_date)}, {clockTime(q.start_time)}</span>
                <span className="numerals mt-0.5 block text-sm text-muted">
                  {countsText({ in: q.in_count, out: q.out_count, maybe: q.maybe_count, waiting: q.waiting_count })}
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {q.my_answer
                    ? <Chip tone={ANSWER_TONE[q.my_answer]} asWritten>You: {ANSWER_LABEL[q.my_answer]}</Chip>
                    : open
                      ? <Chip tone="red" asWritten>Are you playing? Reply by {shortDateTime(q.reply_by)}</Chip>
                      : <Chip asWritten>You didn&apos;t reply</Chip>}
                </span>
              </span>
              <ChevronIcon size={18} className="shrink-0 text-muted" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Captain only, on the team page. */
export function AskCard({ teamId }: { teamId: string }) {
  return (
    <Link href={`/teams/${teamId}/playing/new`} className={`${ui.card} flex items-center gap-3 px-4 py-3 transition active:scale-[0.99]`}>
      <PeopleIcon size={22} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Ask who&apos;s playing</span>
        <span className="block text-sm text-muted">Players reply In, Out or Maybe before the match</span>
      </span>
      <ChevronIcon size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
