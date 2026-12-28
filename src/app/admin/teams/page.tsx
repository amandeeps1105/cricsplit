import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Chip, EmptyState, TeamBadge } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getAddAllowance, getRoster } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { shortDate } from "@/lib/format";
import { adminRenameTeam, adminSetCaptain, adminSetTeamMaxPlayers } from "@/lib/actions/admin";
import { addPlayer, deleteTeam, removePlayer } from "@/lib/actions/teams";
import { getAdminTeams } from "@/lib/admin";
import { AdminLink } from "../AdminLink";
import { Fold } from "@/components/Fold";
import { ChevronIcon } from "@/components/icons";
import { AdminPage } from "../frames";
import { FilterTabs } from "../FilterTabs";
import { Fig, SearchBox, ago, withParams } from "../kit";
import { LIMITS } from "@shared/text-rules";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teams | Admin" };

type Params = { q?: string; filter?: string; team?: string; deleted?: string };
const BUTTON = `${ui.buttonSmall} !px-0 !text-sm`;
const FILTERS = [
  { value: "active", label: "Active" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

export default async function AdminTeamsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const filter = FILTERS.some((f) => f.value === params.filter) ? params.filter! : "active";
  const q = (params.q ?? "").trim();
  const keep = { q: q || undefined, filter: filter === "active" ? undefined : filter, team: params.team };
  const link = (change: Partial<Params>) => withParams("/admin/teams", keep, { ...change, deleted: undefined });

  // A team opened from "Needs attention" shows even if it's under another filter.
  const teams = await getAdminTeams(supabase, { filter: params.team && !q ? "all" : filter, q });
  const shown = params.team && !q && filter !== "all"
    ? teams.filter((t) => t.team_id === params.team || (filter === "closed") === (t.closed_at !== null))
    : teams;
  const openTeam = shown.find((t) => t.team_id === params.team);
  const roster = openTeam ? (await getRoster(supabase, openTeam.team_id)).filter((r) => r.member_status === "active") : [];
  const allowance = openTeam ? await getAddAllowance(supabase, openTeam.team_id) : null;

  const closed = shown.filter((t) => t.closed_at).length;
  const line = q ? `${shown.length} found` : filter === "all" ? `${shown.length - closed} open, ${closed || "none"} closed` : `${shown.length} ${filter === "closed" ? "closed" : "open"}`;

  mustAnswer();
  return (
    <AdminPage line={line} title="Teams" wide>
      <SearchBox action="/admin/teams" value={q} placeholder="Search by name or ID (T-…)" keep={keep} />
      <div className="mt-3 sm:max-w-lg">
        <FilterTabs label="Teams" active={filter} options={FILTERS.map((f) => ({ ...f, href: link({ filter: f.value === "active" ? undefined : f.value, team: undefined }) }))} />
      </div>
      {params.deleted && <p className={`${ui.success} mt-3`} role="status">Team deleted.</p>}

      {shown.length === 0 ? (
        <div className="mt-4"><EmptyState title={q ? "No teams found" : filter === "closed" ? "No closed teams" : "No teams yet"} /></div>
      ) : (
        <ul className="mt-4 grid grid-cols-1 items-start gap-3.5 md:grid-cols-2" id="teams"><Steady>
          {shown.map((t) => {
            const open = openTeam?.team_id === t.team_id;
            return (
              <li key={t.team_id} id={`t-${t.team_id}`} className={`${ui.card} scroll-mt-4 p-[1.125rem] ${open ? "md:col-span-2" : ""}`}><Steady>
                <Link href={`/teams/${t.team_id}`} aria-label={`Open ${t.name}`} className="flex items-center gap-3 transition active:opacity-70">
                  <TeamBadge name={t.name} logoUrl={t.logo_url} size={46} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">{t.name}</span>
                    <span className="block break-words text-sm text-muted">
                      {t.short_id ? `${t.short_id}. ` : ""}Captain {t.captain_name}{t.treasurer_name ? `, treasurer ${t.treasurer_name}` : ""}
                    </span>
                  </span>
                  <ChevronIcon size={18} className="shrink-0 text-muted" />
                </Link>
                {(t.closed_at || !t.captain_can_login || t.captain_standing || t.in_review > 0) && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5"><Steady>
                    {t.closed_at && <Chip>Closed</Chip>}
                    {!t.captain_can_login && !t.closed_at && <Chip tone="red">Captain can&apos;t log in</Chip>}
                    {t.captain_standing && !t.closed_at && <Chip tone="red">Needs a captain</Chip>}
                    {t.in_review > 0 && <Chip tone="gold">{t.in_review} In Review</Chip>}
                  </Steady></div>
                )}

                <dl className="mt-3.5 grid grid-cols-[repeat(4,auto)] justify-between gap-2"><Steady>
                  <Fig small label="Players" value={t.players} sub={t.unregistered ? <>{t.unregistered} not<br />verified</> : undefined} />
                  <Fig small label="Matches" value={t.finalized} sub={t.drafts ? `${t.drafts} draft${t.drafts === 1 ? "" : "s"}` : undefined} />
                  <Fig small label="Costs" value={formatRupees(t.costs_paise)} />
                  <Fig small label="Owed" value={formatRupees(t.outstanding_paise)} tone={t.outstanding_paise > 0 ? "owe" : undefined} />
                </Steady></dl>

                <div className="mt-3.5 grid grid-cols-4 gap-1.5"><Steady>
                  <Link href={`/teams/${t.team_id}/payments`} className={BUTTON}>Payments</Link>
                  <Link href={`/admin/matches?team=${t.team_id}`} className={BUTTON}>Matches</Link>
                  <Link href={`/admin/activity?team=${t.team_id}`} className={BUTTON}>Activity</Link>
                  <AdminLink href={link({ team: open ? undefined : t.team_id })} change={{ team: open ? null : t.team_id }}
                    hash={open ? "" : `#t-${t.team_id}`} className={`${open ? ui.buttonSmallPrimary : ui.buttonSmall} !px-0 !text-sm`}>
                    {open ? "Close" : "Fix"}
                  </AdminLink>
                </Steady></div>
                <p className="mt-2.5 text-[13px] text-muted">
                  Since {shortDate(t.created_at.slice(0, 10))}. Last activity {ago(t.last_activity).toLowerCase()}.
                </p>

                {open && (
                  <div className="-mx-[1.125rem] -mb-[1.125rem] mt-4 divide-y divide-line border-t border-line"><Steady>
                    <Fold group={`fix-${t.team_id}`} title="Change Team Name">
                      <ActionForm action={adminRenameTeam} className="space-y-2" success="Team renamed.">
                        <input type="hidden" name="team" value={t.team_id} />
                        <label htmlFor={`name-${t.team_id}`} className={ui.label}>Team name</label>
                        <div className="flex gap-2">
                          <input id={`name-${t.team_id}`} name="name" defaultValue={t.name} maxLength={LIMITS.teamName} className={ui.input} />
                          <SubmitButton className={`${ui.buttonSmallPrimary} shrink-0 px-5`}>Save</SubmitButton>
                        </div>
                      </ActionForm>
                    </Fold>
                    <Fold group={`fix-${t.team_id}`} title="Pick a New Captain" hint="Captain can't log in, or has left">
                      <ActionForm action={adminSetCaptain} className="space-y-2" success="Captain changed.">
                        <input type="hidden" name="team" value={t.team_id} />
                        <label htmlFor={`cap-${t.team_id}`} className={ui.label}>Captain</label>
                        <div className="flex gap-2">
                          <select id={`cap-${t.team_id}`} name="player" defaultValue={t.captain_id} className={`${ui.select} min-w-0`}>
                            {roster.map((r) => (
                              <option key={r.player_id} value={r.player_id}>
                                {r.full_name}
                                {r.verified ? "" : " (not verified)"}
                              </option>
                            ))}
                          </select>
                          <SubmitButton className={`${ui.buttonSmallPrimary} shrink-0 px-5`}>Change</SubmitButton>
                        </div>
                        <p className="text-sm text-muted">For when the captain has left or lost access. The old captain stays in the team.</p>
                      </ActionForm>
                    </Fold>
                    <Fold group={`fix-${t.team_id}`} title="Set Player Limit">
                      <ActionForm action={adminSetTeamMaxPlayers} className="space-y-2" success="Player limit saved.">
                        <input type="hidden" name="team" value={t.team_id} />
                        <label htmlFor={`max-${t.team_id}`} className={ui.label}>Most current players</label>
                        <div className="flex gap-2">
                          <input id={`max-${t.team_id}`} name="max" inputMode="numeric" maxLength={3} placeholder={String(allowance?.team_default ?? 30)}
                            defaultValue={allowance && allowance.team_max !== allowance.team_default ? String(allowance.team_max) : ""} className={ui.input} />
                          <SubmitButton className={`${ui.buttonSmallPrimary} shrink-0 px-5`}>Set limit</SubmitButton>
                        </div>
                        <p className="text-sm text-muted">
                          {allowance ? `${allowance.team_count} now. ` : ""}Usually {allowance?.team_default ?? 30}. Raise it for a big club; empty puts it back.
                        </p>
                      </ActionForm>
                    </Fold>
                    {!t.closed_at && (
                      <Fold group={`fix-${t.team_id}`} title="Add a Player">
                        <ActionForm action={addPlayer} className="space-y-2.5" success="Player added.">
                          <input type="hidden" name="team" value={t.team_id} />
                          <input name="name" aria-label="Player's name" placeholder="Name" maxLength={LIMITS.playerName} className={ui.input} required />
                          <input name="phone" aria-label="Player's mobile number" placeholder="Mobile number" type="tel" inputMode="tel" className={ui.input} required />
                          <SubmitButton className={ui.button} pending="Adding…">Add to {t.name}</SubmitButton>
                          <p className="text-sm text-muted">Shows in the team&apos;s Activity as added by the admin. New players get the WhatsApp invite.</p>
                        </ActionForm>
                      </Fold>
                    )}
                    <Fold group={`fix-${t.team_id}`} title="Remove a Player">
                      <ActionForm action={removePlayer} className="space-y-2.5" success="Player removed." floating>
                        <input type="hidden" name="team" value={t.team_id} />
                        <label htmlFor={`rm-${t.team_id}`} className={ui.label}>Remove a player</label>
                        <select id={`rm-${t.team_id}`} name="player" className={ui.select} required defaultValue="">
                          <option value="" disabled>Pick a player</option>
                          {roster.filter((r) => r.player_id !== t.captain_id).map((r) => (
                            <option key={r.player_id} value={r.player_id}>{r.full_name}</option>
                          ))}
                        </select>
                        <ConfirmSubmit label="Remove from team" confirmLabel="Remove" question="Remove them from this team?" />
                        <p className="text-sm text-muted">Anything they owe stays with the team, the same as when the captain removes someone.</p>
                      </ActionForm>
                    </Fold>
                    <Fold group={`fix-${t.team_id}`} title="Delete Team" hint="Only for test or mistaken teams">
                      <ActionForm action={deleteTeam} className="space-y-2.5">
                        <input type="hidden" name="team" value={t.team_id} />
                        <input type="hidden" name="after" value="admin" />
                        <p className="text-sm text-muted">
                          Only for test or mistaken teams: no finalized matches and no payments. A real team is closed by its captain instead, so
                          players keep their records. Can&apos;t be undone.
                        </p>
                        <ConfirmSubmit label="Delete this team" confirmLabel="Delete for good" question={`Delete ${t.name}?`} />
                      </ActionForm>
                    </Fold>
                  </Steady></div>
                )}
              </Steady></li>
            );
          })}
        </Steady></ul>
      )}
    </AdminPage>
  );
}
