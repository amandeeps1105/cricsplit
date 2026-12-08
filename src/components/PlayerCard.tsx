"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/kit";
import { FlameIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { GRADE_LABELS, PROVISIONAL_BELOW } from "@shared/money/payScore";
import { playerTypesLabel } from "@shared/profile";

/** "Same day", "2.5 days" (average time to pay). */
export function payTime(days: number | null | undefined) {
  if (days === null || days === undefined) return "–";
  const d = Number(days);
  if (d < 1) return "Same day";
  const r = Math.round(d * 10) / 10;
  return `${r} day${r === 1 ? "" : "s"}`;
}

export interface FormCardData {
  full_name: string;
  player_types: string[] | null;
  pay_grade: string | null;
  dues_count: number;
  on_time_pct: number | null;
  avg_days_to_pay: number | null;
  streak: number | null;
}

/**
 * The Profile card: photo, name, player type and Form. The Profile page shows yours; tapping a name in
 * the squad or on a match shows a teammate's (owner, 7 Dec 2026). Nothing private: no phone, UPI ID or email.
 */
export function FormCardBody({ p, photo, you = true }: { p: FormCardData; photo: React.ReactNode; you?: boolean }) {
  const grade = p.pay_grade as keyof typeof GRADE_LABELS | null;
  const streak = p.streak ?? 0;
  return (
    <>
      <div className="flex items-center gap-3.5">
        {photo}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-semibold">{p.full_name}</p>
          <p className="truncate text-[13px] text-muted">{playerTypesLabel((p.player_types ?? []) as never) || "Player"}</p>
        </div>
      </div>
      <div className="mt-6 flex min-h-7 items-center justify-between gap-3">
        <p className="label-mono text-muted">Form</p>
        {streak >= 2 && <span className="obs-chip"><FlameIcon size={14} /> {streak} on time in a row</span>}
      </div>
      <p className="mt-1 flex min-w-0 items-baseline gap-2.5">
        {grade && <span className="amount-hero text-[3.6rem]">{grade}</span>}
        <span className="truncate font-display text-lg font-medium capitalize">{grade ? GRADE_LABELS[grade] : "New, no history yet"}</span>
      </p>
      <p className="mt-1 text-[13px] text-muted">
        {grade
          ? p.dues_count < PROVISIONAL_BELOW
            ? `Based on ${p.dues_count} match${p.dues_count === 1 ? "" : "es"} so far`
            : `${p.on_time_pct ?? 0}% paid on time across ${p.dues_count} matches`
          : `Rated after ${you ? "your" : "their"} first match`}
      </p>
      {p.dues_count > 0 && (
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
          <div><dt className="label-mono text-[9.5px] text-faint">Matches</dt><dd className="amount-hero mt-1.5 text-[1.4rem] font-normal">{p.dues_count}</dd></div>
          <div><dt className="label-mono text-[9.5px] text-faint">On time</dt><dd className="amount-hero mt-1.5 text-[1.4rem] font-normal">{p.on_time_pct ?? 0}%</dd></div>
          <div><dt className="label-mono text-[9.5px] text-faint">Pay time</dt><dd className="amount-hero mt-1.5 whitespace-nowrap text-[1.4rem] font-normal">{payTime(p.avg_days_to_pay)}</dd></div>
        </dl>
      )}
    </>
  );
}

type Card = FormCardData & { avatar_url: string | null };

/**
 * A player's name you can tap: opens his Profile card over the page (no new page).
 * The card comes from public.player_card: teammates only, never phone, UPI ID or email.
 */
export function PlayerName({ teamId, playerId, name, className = "" }: { teamId: string; playerId: string; name: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The pop-up is added to the page only once it's opened (and outside the name's paragraph).
  const [shown, setShown] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (shown && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [shown]);

  async function open() {
    setError(null);
    if (shown) dialog.current?.showModal();
    else setShown(true);
    if (card) return;
    const { data, error: e } = await createClient().rpc("player_card", { p_team: teamId, p_player: playerId });
    const row = ((data ?? []) as Card[])[0];
    if (e || !row) setError("Couldn't load the card. Please try again.");
    else setCard(row);
  }

  return (
    <>
      <button type="button" onClick={() => void open()} aria-haspopup="dialog"
        className={`min-w-0 truncate text-left underline decoration-ink/20 decoration-dotted underline-offset-4 hover:decoration-ink/60 ${className}`}>
        {name}
      </button>
      {shown && createPortal(<dialog ref={dialog} aria-label={`${name}'s card`}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(92vw,26rem)] bg-transparent p-0 backdrop:bg-black/50">
        <section className="obs p-5" data-testid="player-card">
          {card ? (
            <FormCardBody p={card} you={false} photo={<Avatar name={card.full_name} src={card.avatar_url} size={56} />} />
          ) : (
            <p className="py-6 text-center text-sm text-muted" role={error ? "alert" : "status"}>{error ?? "Loading…"}</p>
          )}
          <button type="button" onClick={() => dialog.current?.close()}
            className="mt-5 w-full rounded-2xl border border-white/15 py-2.5 text-sm font-semibold">Close</button>
        </section>
      </dialog>, document.body)}
    </>
  );
}
