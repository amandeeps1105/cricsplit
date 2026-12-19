"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { ActionForm } from "@/components/ActionForm";
import { Avatar } from "@/components/kit";
import { ui } from "@/components/ui";
import { answerAvailability } from "@/lib/actions/availability";
import { ANSWERS, type Answer, type AvailabilityPlayer } from "@shared/availability";

const ON: Record<Answer, string> = {
  in: "border-pitch bg-turf text-pitch", maybe: "border-gold-line bg-gold-soft text-gold-ink", out: "border-ink bg-wash text-ink",
};

function AnswerButton({ value, label, on, small, who }: { value: Answer; label: string; on: boolean; small?: boolean; who?: string }) {
  const { pending, data } = useFormStatus();
  return (
    <button type="submit" name="answer" value={value} disabled={pending} aria-pressed={on} aria-label={who ? `${label} for ${who}` : undefined}
      className={`flex-1 rounded-2xl border font-semibold transition active:scale-[0.97] disabled:opacity-60 ${small ? "min-h-11 text-sm" : "min-h-14 text-lg"} ${
        on ? ON[value] : "border-line bg-card text-ink"}`}>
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
      <div className="flex gap-2" role="group" aria-label={player ? `Answer for ${player.name}` : "Your answer"}>
        {ANSWERS.map((a) => <AnswerButton key={a.value} {...a} on={answer === a.value} small={!!player} who={player?.name} />)}
      </div>
    </ActionForm>
  );
}

const GROUPS: { answer: Answer | null; title: string }[] = [
  { answer: "in", title: "In" }, { answer: "maybe", title: "Maybe" }, { answer: "out", title: "Out" }, { answer: null, title: "Haven't replied" },
];

/** Everyone's answers, by answer. The captain can switch on buttons to answer for players. */
export function TeamAnswers({ question, players, me, canAnswer }: {
  question: string; players: AvailabilityPlayer[]; me: string; canAnswer: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const edit = editing && canAnswer;
  return (
    <section className="mt-8" aria-label="Answers">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold tracking-tight">The team</h2>
        {canAnswer && (
          <button type="button" className={ui.buttonSmall} aria-pressed={edit} onClick={() => setEditing(!edit)}>
            {edit ? "Done" : "Answer for players"}
          </button>
        )}
      </div>
      <div className="space-y-4">
        {GROUPS.map((g) => {
          const rows = players.filter((p) => p.answer === g.answer);
          if (rows.length === 0) return null;
          return (
            <div key={g.title} className={`${ui.card} overflow-hidden`}>
              <h3 className="border-b border-line bg-wash px-4 py-2.5 text-sm font-semibold">
                {g.title} <span className="numerals text-muted">({rows.length})</span>
              </h3>
              <ul className="divide-y divide-line" aria-label={g.title}>
                {rows.map((p) => (
                  <li key={p.player_id} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={p.full_name} src={p.avatar_url} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium">{p.full_name}{p.player_id === me ? " (you)" : ""}</span>
                        {p.by_captain && <span className="block text-xs text-muted">Answered by the captain</span>}
                      </span>
                    </div>
                    {edit && p.player_id !== me && (
                      <div className="mt-2.5"><AnswerButtons question={question} answer={p.answer} player={{ id: p.player_id, name: p.full_name }} /></div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
