"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar, GradeBadge } from "@/components/kit";
import { CloseIcon } from "@/components/icons";
import { PhotoView } from "@/components/PhotoView";
import { openDialog } from "@/components/openDialog";
import { Seal } from "@/components/VerifiedBadge";
import { createClient } from "@/lib/supabase/client";
import { GRADE_LABELS, payTime, PROVISIONAL_BELOW, streakText } from "@shared/money/payScore";
import { shortDate, todayIST } from "@shared/format";
import { playerTypesLabel } from "@shared/profile";
import { lastPlayed } from "@shared/teams";

interface FormCardData {
  full_name: string;
  player_types: string[] | null;
  pay_grade: string | null;
  dues_count: number;
  on_time_pct: number | null;
  avg_days_to_pay: number | null;
  streak: number | null;
}

const ROLES: Record<string, string> = { captain: "Captain", treasurer: "Treasurer" };

/**
 * A teammate's card, opened by tapping his name in the squad, on a match or on Payments (owner, 7 Dec 2026): the ground, his photo,
 * name, player type and Form (new look 24 Dec 2026), and when he last played for this team. Nothing private: no phone, UPI ID or email.
 */
function CardBody({ p, last, role, verified }: { p: Card; last: string | null; role?: string; verified?: boolean }) {
  const [viewing, setViewing] = useState(false);
  const grade = p.pay_grade as keyof typeof GRADE_LABELS | null;
  const streak = p.streak ?? 0;
  const onTime = p.on_time_pct ?? 0;
  const types = playerTypesLabel(p.player_types ?? []);
  const facts = [["Matches", p.dues_count], ["On Time", `${onTime}%`], ["Pay Time", payTime(p.avg_days_to_pay)]];
  return (
    <>
      <div aria-hidden className="h-[9.875rem] bg-cover" style={{ backgroundImage: "var(--ph-stadium)", backgroundPosition: "50% 62%" }} />
      <div className="relative -mt-[3.375rem] px-5 pb-[1.375rem] text-center">
        <span className="inline-flex rounded-full bg-[var(--color-card-1)] p-1 shadow-[0_10px_24px_-10px_rgb(8_16_28/0.6)]">
          {p.avatar_url
            ? <button type="button" onClick={() => setViewing(true)} aria-label={`View ${p.full_name}'s photo`} aria-haspopup="dialog" className="block rounded-full"><Avatar name={p.full_name} src={p.avatar_url} size={88} /></button>
            : <Avatar name={p.full_name} src={null} size={88} />}
        </span>
        {viewing && p.avatar_url && <PhotoView src={p.avatar_url} name={p.full_name} onClose={() => setViewing(false)} />}
        <p className="mt-2 flex items-center justify-center gap-1.5 text-2xl font-semibold leading-tight tracking-[-0.025em]">
          <span className="min-w-0 break-words">{p.full_name}</span>
          {verified && <><Seal size={21} /><span className="sr-only">, verified</span></>}
        </p>
        <p className="mt-0.5 text-[15px] text-muted">{[role && ROLES[role], types].filter(Boolean).join(", ") || "Player"}</p>
        <div className="mt-[1.125rem] flex items-center gap-3.5 rounded-3xl bg-[linear-gradient(160deg,var(--color-accent-1),var(--color-accent-2))] p-4 text-left text-white">
          {/* The ring fills with the share paid on time. */}
          <span className="grid h-[4.125rem] w-[4.125rem] shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(#fff ${grade ? onTime : 0}%, rgb(255 255 255 / 0.22) 0)` }}>
            <span className="grid h-[3.6875rem] w-[3.6875rem] place-items-center rounded-full bg-accent-2"><GradeBadge grade={grade} size={52} /></span>
          </span>
          <div className="min-w-0">
            <p className="text-[1.1875rem] font-semibold leading-snug tracking-[-0.01em]">{grade ? `${GRADE_LABELS[grade]} Form` : "New"}</p>
            <p className="text-sm text-white/90">
              {!grade ? "No history yet. Rated after their first match"
                : p.dues_count < PROVISIONAL_BELOW ? `Based on ${p.dues_count} match${p.dues_count === 1 ? "" : "es"} so far`
                : streak >= 2 ? streakText(streak)
                : `${onTime}% paid on time across ${p.dues_count} matches`}
            </p>
            {last && <p className="mt-1.5 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[13px] font-semibold">Last played {shortDate(last)}</p>}
          </div>
        </div>
        {p.dues_count > 0 && (
          <dl className="mt-[1.125rem] grid grid-cols-3 divide-x divide-line">
            {facts.map(([k, v]) => (
              <div key={k} className="px-1"><dt className="text-[13px] text-muted">{k}</dt><dd className="numerals mt-0.5 text-lg font-semibold leading-snug">{v}</dd></div>
            ))}
          </dl>
        )}
      </div>
    </>
  );
}

type Card = FormCardData & { avatar_url: string | null };

/**
 * A player's name you can tap: opens his Profile card over the page (no new page).
 * The card comes from public.player_card: teammates only, never phone, UPI ID or email.
 */
export function PlayerName({ teamId, playerId, name, role, verified, className = "" }: {
  teamId: string; playerId: string; name: string; className?: string;
  /** From the team's roster: his role and tick on the card. */
  role?: string; verified?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The pop-up is added to the page only once it's opened (and outside the name's paragraph).
  const [shown, setShown] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (shown) openDialog(dialog.current); }, [shown]);

  async function open() {
    setError(null);
    if (shown) openDialog(dialog.current);
    else setShown(true);
    if (card) return;
    const supabase = createClient();
    const [{ data, error: e }, { data: played }] = await Promise.all([
      supabase.rpc("player_card", { p_team: teamId, p_player: playerId }),
      // This team's matches only (the database shows them to teammates). A few rows: today's may not be played yet.
      supabase.from("matches").select("match_date, status, match_participants!inner(player_id)")
        .eq("team_id", teamId).eq("match_participants.player_id", playerId).lte("match_date", todayIST())
        .order("match_date", { ascending: false }).limit(5),
    ]);
    setLast(lastPlayed(played ?? [], todayIST()));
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
      {shown && createPortal(<dialog ref={dialog} tabIndex={-1} aria-label={`${name}'s card`}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(92vw,24.375rem)] overflow-visible bg-transparent p-0 outline-none backdrop:bg-black/50">
        <section className="relative overflow-hidden rounded-[2.125rem] bg-[linear-gradient(var(--sheet-1),var(--color-card-2)_60%)] text-ink shadow-[0_0_0_1px_var(--color-line),0_24px_60px_-12px_rgb(8_16_28/0.6)]" data-testid="player-card">
          <div className="max-h-[90dvh] overflow-y-auto">
            {card ? (
              <CardBody p={card} last={last} role={role} verified={verified} />
            ) : (
              <p className="px-14 py-10 text-center text-sm text-muted" role={error ? "alert" : "status"}>{error ?? "Loading…"}</p>
            )}
          </div>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="sky-btn !absolute right-3 top-3"><CloseIcon size={20} /></button>
        </section>
      </dialog>, document.body)}
    </>
  );
}
