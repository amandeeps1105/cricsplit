"use client";

import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar } from "@/components/kit";
import { ShareIcon, WhatsAppIcon } from "@/components/icons";
import { ui } from "@/components/ui";
import { copyText } from "@/lib/copy";
import { answerJoinRequest, shareJoinLink, stopJoinLink } from "@/lib/actions/join";
import type { JoinRequest } from "@/lib/data";

/** Captain only: the team's join link (W27). `url`/`share`/`until` only while one is live. */
export function JoinLinkCard({ teamId, url, share, until, signupsOpen }: {
  teamId: string; url: string | null; share: string | null; until: string | null; signupsOpen: boolean;
}) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  return (
    <section className={`${ui.card} mt-4 space-y-3 p-4`} aria-labelledby="join-link-title" data-testid="join-link">
      <div>
        <h2 id="join-link-title" className="font-display text-lg font-semibold">Team join link</h2>
        <p className={`${ui.hint} mt-1`}>
          Post one link in your team&apos;s WhatsApp group. Players ask to join, and nobody gets in until you approve.
        </p>
      </div>
      {url && share ? (
        <>
          <a href={share} target="_blank" rel="noopener noreferrer" className={ui.buttonWhatsApp}>
            <WhatsAppIcon size={20} /> Share join link
          </a>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={ui.buttonSmall} onClick={async () => setCopied((await copyText(url)) ? "yes" : "no")}>
              {copied === "yes" ? "Copied" : "Copy link"}
            </button>
            <ActionForm action={stopJoinLink} className="contents">
              <input type="hidden" name="team" value={teamId} />
              <ConfirmSubmit label="Switch off" confirmLabel="Switch off" question="The link stops working for everyone." />
            </ActionForm>
          </div>
          {copied === "no" && <p className={ui.hint} role="status">Couldn&apos;t copy. Use Share join link instead.</p>}
          <p className={`${ui.hint} numerals`}>Works until {until}.</p>
        </>
      ) : (
        <ActionForm action={shareJoinLink} className="space-y-3">
          <input type="hidden" name="team" value={teamId} />
          <SubmitButton className={ui.buttonGhost} pending="Making…"><ShareIcon size={18} /> Make a join link</SubmitButton>
          <p className={ui.hint}>It works for 7 days. You can switch it off sooner.</p>
        </ActionForm>
      )}
      {!signupsOpen && (
        <p className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
          New sign-ups are paused, so for now only players already on CricSplit can use the link.
        </p>
      )}
    </section>
  );
}

/** Captain only: who's waiting to be let in, oldest first. */
export function JoinRequests({ requests }: { requests: JoinRequest[] }) {
  if (requests.length === 0) return null;
  return (
    <section className={`${ui.card} mt-5 overflow-hidden !border-gold-line`} aria-labelledby="join-requests-title" data-testid="join-requests">
      <h2 id="join-requests-title" className="bg-gold-soft px-4 py-3 font-display text-lg font-semibold text-gold-ink">
        Wants to join <span className="numerals">({requests.length})</span>
      </h2>
      <ul className="divide-y divide-line">
        {requests.map((r) => (
          <li key={r.id} className="px-4 py-3.5">
            <div className="flex items-center gap-3">
              <Avatar name={r.full_name} src={r.avatar_url} size={44} />
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold">{r.full_name}</p>
                <p className="numerals mt-0.5 text-xs text-muted">{r.phone_masked}{r.played_before ? " · Was in this team before" : ""}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 pl-14">
            <ActionForm action={answerJoinRequest} className="contents">
              <input type="hidden" name="request" value={r.id} />
              <input type="hidden" name="answer" value="approve" />
              <SubmitButton className={ui.buttonSmallPrimary} pending="Working…" aria-label={`Approve ${r.full_name}`}>Approve</SubmitButton>
            </ActionForm>
            <ActionForm action={answerJoinRequest} className="contents">
              <input type="hidden" name="request" value={r.id} />
              <input type="hidden" name="answer" value="decline" />
              <ConfirmSubmit label="Decline" confirmLabel="Decline" question="They're told, without a reason." />
            </ActionForm>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
