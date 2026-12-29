import { Chip } from "@/components/kit";
import { ui } from "@/components/ui";
import { formatRupees } from "@/lib/money/split";
import type { Adjustment } from "@/lib/data";
import { answerQuestion, closeAdjustment, questionAdjustment, settleAdjustment, withdrawQuestion } from "@/lib/actions/adjustments";
import { NoteAction } from "./NoteAction";
import { Steady } from "@/components/Steady";

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const dayTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/** Extra costs and refunds on an archived match, with what each person can do about them. */
export function AdjustmentList({ items, matchId, myName, captain, admin }: {
  /** So the payer reads "you" (onlyMine in shared/split-explain.ts). */
  myName: string | null;
  items: Adjustment[]; matchId: string; captain: boolean; admin: boolean;
}) {
  return (
    <ul className={`${ui.card} divide-y divide-line`} aria-label="Adjustments"><Steady>
      {items.map((a) => <Row key={a.id} a={a} myName={myName} matchId={matchId} captain={captain} admin={admin} />)}
    </Steady></ul>
  );
}

function Row({ a, myName, matchId, captain, admin }: { a: Adjustment; myName: string | null; matchId: string; captain: boolean; admin: boolean }) {
  const gone = a.status === "cancelled" || a.status === "corrected";
  const waiting = a.status === "pending" && new Date(a.counts_from).getTime() > Date.now();
  const sign = a.kind === "extra" ? "+" : "−";
  const what = a.corrects ? "Correction" : a.kind === "extra" ? "Extra cost" : "Refund";
  const myOpenQuestion = a.questions.find((q) => q.mine && !q.withdrawn);
  // Questions can be answered or withdrawn only while it hasn't counted or been closed.
  const live = a.status === "pending" || a.status === "questioned";
  const base = { adjustment: a.id, match: matchId };
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-lg font-semibold ${
          a.kind === "extra" ? "bg-owe/10 text-owe" : "bg-turf text-pitch"}`}>{sign}</span>
        <div className="min-w-0 flex-1"><Steady>
          <p className={`font-semibold ${gone ? "text-muted line-through" : ""}`}>{a.reason}</p>
          <p className="text-sm text-muted">
            {what} {formatRupees(a.amount_paise)}, shared by {a.players}. {a.kind === "extra" ? "Paid by" : "Received by"} {a.paid_by_name === myName ? "you" : a.paid_by_name}. Added {day(a.created_at)}.
          </p>
          {a.my_part !== null && !gone && (
            <p className="text-sm font-semibold">Your part: {sign}{formatRupees(a.my_part)}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><Steady>
            {a.status === "pending" && (waiting
              ? <Chip tone="gold">Pending, counts from {dayTime(a.counts_from)}</Chip>
              : <Chip tone="gold">Counting now</Chip>)}
            {a.status === "questioned" && <Chip tone="red">Questioned, paused</Chip>}
            {a.status === "cancelled" && <Chip>Cancelled</Chip>}
            {a.status === "corrected" && <Chip>Taken back</Chip>}
          </Steady></div>
          {gone && a.closed_note && <p className="mt-1 text-sm text-muted">{a.closed_note}</p>}

          {a.shares && !gone && (
            <details className="mt-1.5 text-sm">
              <summary className="cursor-pointer font-semibold text-pitch">Who shares it</summary>
              <ul className="mt-1 space-y-0.5 text-muted"><Steady>
                {a.shares.map((s) => <li key={s.name} className="flex justify-between"><span>{s.name}</span><span className="numerals">{sign}{formatRupees(s.amount_paise)}</span></li>)}
              </Steady></ul>
            </details>
          )}

          {a.questions.length > 0 && (
            <ul className="mt-2 space-y-2 border-l-2 border-line pl-3 text-sm"><Steady>
              {a.questions.map((q) => (
                <li key={q.id}>
                  <p className={q.withdrawn ? "text-muted" : ""}>
                    <span className="font-semibold">{q.mine ? "You" : q.asker}</span> asked: {q.reason}
                    {q.withdrawn && <span className="text-muted"> (withdrawn)</span>}
                  </p>
                  {q.answer && <p className="text-muted"><span className="font-semibold text-ink">Captain:</span> {q.answer}</p>}
                  <div className="mt-1 flex flex-wrap gap-3">
                    {live && captain && !q.withdrawn && !q.answer && (
                      <NoteAction action={answerQuestion} fields={{ question: q.id, match: matchId }} label="Answer"
                        prompt="Your answer (players see it)" submit="Send answer" done="Answer sent." />
                    )}
                    {live && q.mine && !q.withdrawn && (
                      <NoteAction action={withdrawQuestion} fields={{ question: q.id, match: matchId }} label="Withdraw my question"
                        submit="Withdraw" done="Question withdrawn." noNote />
                    )}
                  </div>
                </li>
              ))}
            </Steady></ul>
          )}

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1"><Steady>
            {a.my_part !== null && !myOpenQuestion && (waiting || a.status === "questioned") && (
              <NoteAction action={questionAdjustment} fields={base} label="Question this"
                prompt="What looks wrong? (your captain sees this)" placeholder="We never bought new kit" submit="Send question"
                done="Question sent. It's paused until it's sorted out." />
            )}
            {captain && (a.status === "pending" || a.status === "questioned") && (
              <NoteAction action={closeAdjustment} fields={{ ...base, how: "cancel" }} label="Cancel it" danger
                prompt="Why? (players see this)" submit="Cancel it" done="Cancelled. Players are told on WhatsApp." />
            )}
            {captain && a.status === "counted" && !a.corrects && (
              <NoteAction action={closeAdjustment} fields={{ ...base, how: "mistake" }} label="This was a mistake" danger
                prompt="What was wrong? (players see this)" placeholder="Typed ₹6,000 instead of ₹600" submit="Take it back"
                done="Taken back. Players are told on WhatsApp." />
            )}
            {admin && a.status === "questioned" && !waiting && (
              <NoteAction action={settleAdjustment} fields={base} label="Settle this (admin)"
                prompt="Your note for the team" submit="Settle" done="Settled."
                choices={[{ value: "count", label: "Count it" }, { value: "cancel", label: "Cancel it" }]} />
            )}
          </Steady></div>
        </Steady></div>
      </div>
    </li>
  );
}
