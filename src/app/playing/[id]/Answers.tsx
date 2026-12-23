"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ActionForm } from "@/components/ActionForm";
import { Avatar, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { answerAvailability } from "@/lib/actions/availability";
import { ANSWERS, type Answer, type AvailabilityPlayer } from "@shared/availability";

function AnswerButton({ value, label, on, small, who }: { value: Answer; label: string; on: boolean; small?: boolean; who?: string }) {
  const { pending, data } = useFormStatus();
  return (
    <button type="submit" name="answer" value={value} disabled={pending} aria-pressed={on} aria-label={who ? `${label} for ${who}` : undefined}
      className={`flex-1 border font-[550] transition active:scale-[0.97] disabled:opacity-60 ${small ? "min-h-11 rounded-full text-[15px]" : "min-h-[4.75rem] rounded-[1.625rem] text-[19px]"} ${
        on ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink"}`}>
      {pending && data?.get("answer") === value ? "Saving…" : label}
    </button>
  );
}

/** In / Maybe / Out: one tap saves. With `player`, the captain answers for someone else. */
export function AnswerButtons({ question, answer, player }: { question: string; answer: Answer | null; player?: { id: string; name: string } }) {
  return (
    <ActionForm action={answerAvailability} className="space-y-3">
      <input type="hidden" name="question" value={question} />
      {player && <input type="hidden" name="player" value={player.id} />}
      <div className={`flex ${player ? "gap-2" : "gap-2.5"}`} role="group" aria-label={player ? `Answer for ${player.name}` : "Your answer"}>
        {ANSWERS.map((a) => <AnswerButton key={a.value} {...a} on={answer === a.value} small={!!player} who={player?.name} />)}
      </div>
    </ActionForm>
  );
}

/** In first, then Maybe, Out, and whoever hasn't replied. */
const ORDER: (Answer | null)[] = ["in", "maybe", "out", null];
const SAYS: Record<Answer, { text: string; tone: string }> = {
  in: { text: "In", tone: "text-pitch" }, maybe: { text: "Maybe", tone: "text-gold-ink" }, out: { text: "Out", tone: "text-muted" },
};

/** Everyone's answers in one list; the totals (`children`) stand above it. The captain can switch on buttons to answer for players. */
export function TeamAnswers({ question, players, me, canAnswer, children }: {
  question: string; players: AvailabilityPlayer[]; me: string; canAnswer: boolean; children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const edit = editing && canAnswer;
  const rows = ORDER.flatMap((a) => players.filter((p) => p.answer === a));
  return (
    <section aria-label="Answers">
      <SectionTitle action={canAnswer && (
        <button type="button" className={ui.buttonSmall} aria-pressed={edit} onClick={() => setEditing(!edit)}>
          {edit ? "Done" : "Answer for players"}
        </button>
      )}>Who&apos;s in</SectionTitle>
      <div className="mb-3 text-[15px] text-muted">{children}</div>
      <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} aria-label="Everyone's answers">
        {rows.map((p) => (
          <li key={p.player_id} className="py-3.5" data-answer={p.answer ?? "none"}>
            <div className="flex items-center gap-3">
              <Avatar name={p.full_name} src={p.avatar_url} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-[550]">{p.full_name}{p.player_id === me ? " (you)" : ""}</span>
                {p.by_captain && <span className="block text-sm text-muted">Answered by the captain</span>}
              </span>
              {p.answer ? <b className={`shrink-0 font-semibold ${SAYS[p.answer].tone}`}>{SAYS[p.answer].text}</b>
                : <span className="shrink-0 text-sm text-muted">Hasn&apos;t replied</span>}
            </div>
            {edit && p.player_id !== me && (
              <div className="mt-3"><AnswerButtons question={question} answer={p.answer} player={{ id: p.player_id, name: p.full_name }} /></div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
