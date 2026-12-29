"use client";

import { useCallback, useRef, useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { Avatar, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { answerAvailability } from "@/lib/actions/availability";
import type { ActionResult } from "@/lib/actions/result";
import { ANSWERS, type Answer, type AvailabilityPlayer } from "@shared/availability";

/**
 * In / Maybe / Out: one tap saves. With `player`, the captain answers for someone else.
 * The tap shows at once (owner, 28 Dec 2026); if it doesn't save, the button goes back and the reason stands under it.
 */
export function AnswerButtons({ question, answer, player }: { question: string; answer: Answer | null; player?: { id: string; name: string } }) {
  // What was tapped, until the page's own answer catches up.
  const [tapped, setTapped] = useState<Answer | null>(null);
  const [saving, setSaving] = useState(0);
  if (tapped && saving === 0 && tapped === answer) setTapped(null);
  const shown = tapped ?? answer;
  // Two quick taps save one after the other, so an older one that fails must not undo the newer.
  const saved = useRef<Answer | null>(null);
  const onResult = useCallback((r: ActionResult, form: FormData) => {
    const value = form.get("answer") as Answer;
    setSaving((n) => n - 1);
    if (r.ok) saved.current = value;
    else setTapped((now) => (now === value ? saved.current : now));
  }, []);
  return (
    <ActionForm action={answerAvailability} className="space-y-3" onResult={onResult}>
      <input type="hidden" name="question" value={question} />
      {player && <input type="hidden" name="player" value={player.id} />}
      <div className={`flex ${player ? "gap-2" : "gap-2.5"}`} role="group" aria-busy={saving > 0} aria-label={player ? `Answer for ${player.name}` : "Your answer"}>
        {ANSWERS.map((a) => (
          <button key={a.value} type="submit" name="answer" value={a.value} aria-pressed={shown === a.value}
            aria-label={player ? `${a.label} for ${player.name}` : undefined}
            onClick={() => {
              if (saving === 0) saved.current = shown;
              setTapped(a.value);
              setSaving((n) => n + 1);
            }}
            className={`flex-1 border font-[550] transition active:scale-[0.97] ${player ? "min-h-11 rounded-full text-[15px]" : "min-h-[4.75rem] rounded-[1.625rem] text-[19px]"} ${
              shown === a.value ? "border-cta bg-cta text-cta-ink" : "border-line bg-card text-ink"}`}>
            {a.label}
          </button>
        ))}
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
                <span className="block break-words font-[550]">{p.full_name}{p.player_id === me ? " (You)" : ""}</span>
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
