"use client";

import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Avatar } from "@/components/kit";
import { ui } from "@/components/ui";
import { recordPayment } from "@/lib/actions/payments";
import type { OwedPlayer } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { formatRupees } from "@/lib/money/split";
import { PayByQr } from "@/components/PayByQr";
import { ProofPicker, type PickedProof } from "@/components/ProofPicker";
import { recordCheck } from "./payments/RecordForms";
import { ownPocketQuestion, payBackReady, payBackWaitText } from "@shared/payback";
import { useState } from "react";

/**
 * One card per player the team owes: pay them by UPI (when we're allowed
 * their real UPI ID, i.e. we hold the money), then record it in one tap.
 * Section T2: the screenshot of the UPI payment (required for UPI since 11 Dec 2026: it's sent
 * to the player on WhatsApp), and "Check before you record".
 */
export function PayBackList({
  teamId,
  teamName,
  owed,
  upi,
  holdingHint,
  holdingPaise,
}: {
  teamId: string;
  teamName: string;
  owed: OwedPlayer[];
  /** Real UPI IDs by player id, only for the person holding the money. */
  upi: Record<string, string | null>;
  holdingHint: boolean;
  /** Team money the collector holds now: Pay Back waits until it covers the player (11 Dec 2026). */
  holdingPaise: number;
}) {
  return (
    <div className="space-y-2.5">
      {owed.map((d) => (
        <PayBackCard key={d.player_id} d={d} id={upi[d.player_id] ?? null} teamId={teamId} teamName={teamName} holdingHint={holdingHint}
          holdingPaise={holdingPaise} />
      ))}
    </div>
  );
}

function PayBackCard({ d, id, teamId, teamName, holdingHint, holdingPaise }: {
  d: OwedPlayer; id: string | null; teamId: string; teamName: string; holdingHint: boolean; holdingPaise: number;
}) {
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [busy, setBusy] = useState(false);
  // Not enough team money in hand yet: the card waits, unless the collector chooses to pay from his own pocket.
  const { ready, held } = payBackReady(holdingPaise, d.owed_paise);
  const [early, setEarly] = useState(false);
  const [asking, setAsking] = useState(false);
  const first = d.full_name.split(" ")[0];
  if (!ready && !early) {
    return (
      <div className={`${ui.card} p-4`} data-testid="payback-waiting">
        <div className="flex items-center gap-3">
          <Avatar name={d.full_name} src={d.avatar_url} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{d.full_name}</p>
            <p className="text-xs text-muted">Team owes them</p>
          </div>
          <span className="numerals text-xl font-bold text-pitch">{formatRupees(d.owed_paise)}</span>
        </div>
        {d.for_text && <p className="mt-2 pl-[50px] text-xs font-semibold text-ink" data-testid="payback-for">{d.for_text}</p>}
        <div className="mt-3 pl-[50px]">
          <button type="button" disabled aria-disabled className={`${ui.buttonSmall} opacity-50`}>Pay back</button>
          <p className="mt-2 text-xs text-muted">{payBackWaitText(held, d.owed_paise)}</p>
          {asking ? (
            <div className="mt-2 rounded-2xl bg-wash p-3" role="group" aria-label="Pay from your own pocket">
              <p className="text-sm">{ownPocketQuestion(first, d.owed_paise)}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className={ui.buttonSmallPrimary} onClick={() => setEarly(true)}>Yes, pay now</button>
                <button type="button" className={ui.buttonSmall} onClick={() => setAsking(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAsking(true)} className="mt-1.5 text-sm font-semibold text-pitch underline underline-offset-2">
              Pay from my own pocket
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
          <div className={`${ui.card} p-4`}>
            <div className="flex items-center gap-3">
              <Avatar name={d.full_name} src={d.avatar_url} size={38} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{d.full_name}</p>
                <p className="text-xs text-muted">Team owes them</p>
              </div>
              <span className="numerals text-xl font-bold text-pitch">{formatRupees(d.owed_paise)}</span>
            </div>
            {d.for_text && <p className="mt-2 pl-[50px] text-xs font-semibold text-ink" data-testid="payback-for">{d.for_text}</p>}
            <div className="mt-3 pl-[50px]">
              <ProofPicker teamId={teamId} forPlayer={d.player_id} value={proof} onChange={setProof} onUploading={setBusy} compact
                label="Add UPI screenshot" />
              <p className="mt-1 text-xs text-muted" data-testid="payback-screenshot-hint">
                {proof ? "" : "Needed to mark it paid by UPI. "}It will also be sent to {d.full_name.split(" ")[0]} on WhatsApp.
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 pl-[50px]">
              {id && (
                <PayByQr compactLabel={`1. Pay ${formatRupees(d.owed_paise)} by UPI`}
                  payTo={d.full_name.split(" ")[0]}
                  payment={{ upiId: id, payeeName: d.full_name, amountPaise: d.owed_paise, note: `CricSplit ${teamName} refund` }} />
              )}
              <ActionForm action={recordPayment} className="contents" floating success={`Recorded: ${formatRupees(d.owed_paise)} paid back.`}
                confirm={(f) => recordCheck(f, { name: () => d.full_name, direction: "out", forText: d.for_text })}>
                <input type="hidden" name="proof" value={proof?.path ?? ""} />
                <input type="hidden" name="team" value={teamId} />
                <input type="hidden" name="direction" value="out" />
                <input type="hidden" name="player" value={d.player_id} />
                <input type="hidden" name="amount" value={(d.owed_paise / 100).toFixed(2)} />
                <input type="hidden" name="date" value={todayIST()} />
                <SubmitButton name="method" value="upi" className={ui.buttonSmall} pending="Saving…" disabled={busy || !proof}>
                  {id ? "2. " : ""}Mark paid by UPI
                </SubmitButton>
                <SubmitButton name="method" value="cash" className={ui.buttonSmall} pending="Saving…">
                  Paid in cash
                </SubmitButton>
              </ActionForm>
            </div>
            {!id && holdingHint && (
              <p className="mt-2 pl-[50px] text-xs text-muted">
                {d.full_name.split(" ")[0]} hasn&apos;t added a UPI ID, so pay them directly, then mark it here.
              </p>
            )}
          </div>
  );
}
