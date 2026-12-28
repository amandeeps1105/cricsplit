import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { Chip, EmptyState } from "@/components/kit";
import { ui } from "@/components/ui";
import { adminAnswerTeamRequest } from "@/lib/actions/admin";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime } from "@/lib/format";
import { DECLINE_REASONS, TEAM_REQUEST_LIMITS, heardLabel } from "@shared/team-requests";
import { FilterPills } from "../kit";
import { InboxFrame } from "../InboxFrame";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team requests | Admin" };

interface Row {
  id: string; player_id: string; full_name: string; avatar_url: string | null; phone_masked: string | null; team_name: string; city: string;
  players: number; heard: string; status: "pending" | "waitlisted" | "approved" | "declined"; reason: string | null; asked_at: string;
  decided_at: string | null; used_at: string | null; asked_before: number; runs_team: boolean;
  same_name: { team_id: string; name: string; captain: string }[];
}

const FILTERS = [
  { value: "open", label: "To Answer" },
  { value: "list", label: "Not Yet" },
  { value: "answered", label: "Answered" },
];
const STATUS = {
  pending: { label: "New", tone: "gold" }, waitlisted: { label: "Not yet", tone: "neutral" },
  approved: { label: "Approved", tone: "green" }, declined: { label: "Declined", tone: "red" },
} as const;
const EMPTY: Record<string, string> = { open: "Nothing to answer", list: "Nobody on the list", answered: "None answered yet" };

/**
 * People asking to start a team while "Anyone can start a team" is off (owner, W30). Approve lets him start one team,
 * Not yet keeps him on the list, Decline says why. He's told by notification, WhatsApp and email.
 */
export default async function AdminTeamRequestsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter: f } = await searchParams;
  const filter = FILTERS.some((x) => x.value === f) ? f! : "open";
  const supabase = await createClient();
  const [{ data, error }, { data: limit }] = await Promise.all([
    supabase.rpc("admin_team_requests", { p_filter: filter }), supabase.rpc("default_team_max"),
  ]);
  const max = (limit as number | null) ?? 30;
  const rows = (data ?? []) as Row[];

  mustAnswer();
  return (
    <InboxFrame tab="team-requests">
      <h2 className="sr-only">Team requests</h2>
      <FilterPills label="Team requests" options={FILTERS} active={filter}
        hrefFor={(v) => (v === "open" ? "/admin/team-requests" : `/admin/team-requests?filter=${v}`)} />
      {error ? (
        <div className="mt-4"><EmptyState title="Couldn't load the requests">Refresh the page to try again.</EmptyState></div>
      ) : rows.length === 0 ? (
        <div className="mt-4"><EmptyState title={EMPTY[filter]}>People asking to start a team show up here while &ldquo;Anyone can start a team&rdquo; is off.</EmptyState></div>
      ) : (
        <ul className="mt-4 space-y-3.5" aria-label="Team requests"><Steady>
          {rows.map((r) => {
            const waiting = r.status === "pending" || r.status === "waitlisted";
            return (
              <li key={r.id} className={`${ui.card} space-y-2.5 p-[1.125rem]`} data-team-request={r.id}><Steady>
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                  {r.status === "approved" && <Chip>{r.used_at ? "Team started" : "Not started yet"}</Chip>}
                  <span className="text-[13px] text-muted">{shortDateTime(r.asked_at)}</span>
                </div>
                <p className="break-words font-display text-lg font-semibold">{r.team_name}</p>
                <p className="text-sm text-muted">{r.city}, about {r.players} players. Heard from: {heardLabel(r.heard)}.</p>
                <p className="text-sm">
                  <Link href={`/admin/players?q=${r.player_id}`} className={ui.link}>{r.full_name}</Link>{" "}
                  <span className="numerals text-muted">{r.phone_masked}</span>
                  {r.asked_before > 0 && <span className="text-muted"> | asked {r.asked_before} time{r.asked_before === 1 ? "" : "s"} before</span>}
                </p>
                {waiting && r.same_name.map((t) => (
                  <p key={t.team_id} className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
                    A team called {t.name} already exists (captain {t.captain}).{" "}
                    <Link href={`/admin/teams?team=${t.team_id}`} className="font-semibold underline underline-offset-4">Open team</Link>
                  </p>
                ))}
                {waiting && r.players > max && (
                  <p className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">
                    Asked for {r.players}, the limit is {max}. You can raise one team&apos;s limit under Teams.
                  </p>
                )}
                {waiting && r.runs_team && (
                  <p className="rounded-2xl bg-gold-soft px-3.5 py-2.5 text-sm text-gold-ink">Already captain or treasurer of an open team.</p>
                )}
                {r.reason && <p className="break-words text-sm"><span className="font-semibold">Reason sent:</span> {r.reason}</p>}
                {waiting && (
                  <div className="space-y-3 border-t border-line pt-3">
                    <div className="flex flex-wrap items-start gap-2 [&>details[open]]:w-full">
                      <ActionForm action={adminAnswerTeamRequest} className="space-y-2" success="Approved. They've been told." floating>
                        <input type="hidden" name="request" value={r.id} />
                        <input type="hidden" name="answer" value="approve" />
                        <SubmitButton className={ui.buttonSmallPrimary} pending="Saving…">Approve</SubmitButton>
                      </ActionForm>
                      {r.status === "pending" && (
                        <ActionForm action={adminAnswerTeamRequest} className="space-y-2" success="On the list. They've been told." floating>
                          <input type="hidden" name="request" value={r.id} />
                          <input type="hidden" name="answer" value="wait" />
                          <SubmitButton className={ui.buttonSmall} pending="Saving…">Not yet</SubmitButton>
                        </ActionForm>
                      )}
                    <details>
                      <summary className={`${ui.buttonSmall} w-fit cursor-pointer list-none !text-owe [&::-webkit-details-marker]:hidden`}>Decline…</summary>
                      <ActionForm action={adminAnswerTeamRequest} className="space-y-2 pt-1" success="Declined. They've been told why." floating keep>
                        <input type="hidden" name="request" value={r.id} />
                        <input type="hidden" name="answer" value="decline" />
                        <label htmlFor={`reason-${r.id}`} className={ui.label}>Reason (the player sees it)</label>
                        <select id={`reason-${r.id}`} name="reason" className={ui.select} defaultValue="" required>
                          <option value="" disabled>Choose one</option>
                          {DECLINE_REASONS.map((d) => <option key={d.value} value={d.value}>{d.text}</option>)}
                          <option value="other">Other (write it below)</option>
                        </select>
                        <label htmlFor={`note-${r.id}`} className={ui.label}>Note (added to the reason)</label>
                        <input id={`note-${r.id}`} name="note" maxLength={TEAM_REQUEST_LIMITS.note} className={ui.input} />
                        <SubmitButton className={ui.buttonDanger} pending="Saving…">Decline</SubmitButton>
                      </ActionForm>
                    </details>
                    </div>
                  </div>
                )}
              </Steady></li>
            );
          })}
        </Steady></ul>
      )}
    </InboxFrame>
  );
}
