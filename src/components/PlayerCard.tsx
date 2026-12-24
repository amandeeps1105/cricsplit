"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar, GradeBadge } from "@/components/kit";
import { FlameIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { GRADE_LABELS, payTime, PROVISIONAL_BELOW } from "@shared/money/payScore";
import { playerTypesLabel } from "@shared/profile";

interface FormCardData {
  full_name: string;
  player_types: string[] | null;
  pay_grade: string | null;
  dues_count: number;
  on_time_pct: number | null;
  avg_days_to_pay: number | null;
  streak: number | null;
}

/**
 * A teammate's card, opened by tapping his name in the squad, on a match or on Payments (owner, 7 Dec 2026): photo, name,
 * player type and Form. Nothing private: no phone, UPI ID or email.
 */
function CardBody({ p }: { p: Card }) {
  const grade = p.pay_grade as keyof typeof GRADE_LABELS | null;
  const streak = p.streak ?? 0;
  const facts = [["Matches", p.dues_count], ["On time", `${p.on_time_pct ?? 0}%`], ["Pay time", payTime(p.avg_days_to_pay)]];
  return (
    <>
      <div className="flex items-center gap-3.5">
        <Avatar name={p.full_name} src={p.avatar_url} size={60} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-[1.375rem] font-medium leading-tight tracking-[-0.02em]">{p.full_name}</p>
          <p className="mt-0.5 text-[15px] text-muted">{playerTypesLabel((p.player_types ?? []) as never) || "Player"}</p>
        </div>
      </div>
      <div className="mt-5 flex items-center gap-3.5 rounded-3xl bg-wash p-4">
        <GradeBadge grade={grade} size={52} />
        <div className="min-w-0">
          <p className="font-semibold">Form: {grade ? GRADE_LABELS[grade] : "new, no history yet"}</p>
          <p className="text-sm text-muted">
            {grade
              ? p.dues_count < PROVISIONAL_BELOW
                ? `Based on ${p.dues_count} match${p.dues_count === 1 ? "" : "es"} so far`
                : `${p.on_time_pct ?? 0}% paid on time across ${p.dues_count} matches`
              : "Rated after their first match"}
          </p>
          {streak >= 2 && <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-pitch"><FlameIcon size={14} /> {streak} on time in a row</p>}
        </div>
      </div>
      {p.dues_count > 0 && (
        <dl className="mt-4 grid grid-cols-3 gap-2 px-1 text-center">
          {facts.map(([k, v]) => (
            <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="numerals mt-0.5 text-xl font-medium">{v}</dd></div>
          ))}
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
        className={`min-w-0 truncate text-left ${className}`}>
        {name}
      </button>
      {shown && createPortal(<dialog ref={dialog} aria-label={`${name}'s card`}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(92vw,26rem)] overflow-visible bg-transparent p-0 backdrop:bg-black/50">
        <section className="max-h-[90dvh] overflow-y-auto rounded-[2.125rem] border border-line bg-card p-[1.375rem] text-ink shadow-[0_24px_60px_-12px_rgb(8_16_28/0.6)]" data-testid="player-card">
          {card ? (
            <CardBody p={card} />
          ) : (
            <p className="py-6 text-center text-sm text-muted" role={error ? "alert" : "status"}>{error ?? "Loading…"}</p>
          )}
          <button type="button" onClick={() => dialog.current?.close()}
            className={`${ui.buttonGhost} mt-5`}>Close</button>
        </section>
      </dialog>, document.body)}
    </>
  );
}
