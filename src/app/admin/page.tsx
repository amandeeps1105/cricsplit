import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, EmptyState, GradeBadge, SectionTitle, TeamBadge, TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getRoster } from "@/lib/data";
import { formatRupees } from "@/lib/money/split";
import { shortDate } from "@/lib/format";
import { adminDeletePlayer, adminFixPlayer, adminMergePlayers, adminRefreshGrades, adminRenameTeam, adminSetCaptain } from "@/lib/actions/admin";
import { deleteTeam } from "@/lib/actions/teams";
import { AdminLink } from "./AdminLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin" };

interface AdminTeam {
  team_id: string;
  name: string;
  logo_url: string | null;
  created_at: string;
  captain_id: string;
  captain_name: string;
  treasurer_name: string | null;
  players: number;
  unregistered: number;
  matches: number;
  finalized: number;
  outstanding_paise: number;
  in_review: number;
}

interface FoundPlayer {
  player_id: string;
  full_name: string;
  phone: string | null;
  verified: boolean;
  login: "phone" | "google" | "none";
  avatar_url: string | null;
  pay_grade: string | null;
  teams: string | null;
  created_at: string;
  deleted: boolean;
}

interface DupRow {
  group_name: string;
  player_id: string;
  full_name: string;
  phone: string | null;
  verified: boolean;
  login: "phone" | "google" | "none";
  teams: string | null;
}

const LOGIN = { phone: "Logs in by number", google: "Logs in with Google", none: "Not registered" } as const;

type Params = { q?: string; team?: string; edit?: string; keep?: string; remove?: string; merged?: string };

/** Builds an /admin link that keeps the current choices and changes some. */
function href(current: Params, change: Partial<Params>, hash = "") {
  const next = { ...current, ...change, merged: undefined };
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
  return `/admin${qs.size ? `?${qs}` : ""}${hash}`;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) notFound();

  const q = (params.q ?? "").trim();
  const one = async (id?: string) =>
    id ? (((await supabase.rpc("admin_find_players", { p_query: id })).data ?? []) as FoundPlayer[])[0] ?? null : null;
  const [{ data: teamRows }, { data: dupRows }, found, keep, remove, edit] = await Promise.all([
    supabase.rpc("admin_teams"),
    supabase.rpc("admin_possible_duplicates"),
    q.length >= 2 ? supabase.rpc("admin_find_players", { p_query: q }) : Promise.resolve({ data: [] }),
    one(params.keep),
    one(params.remove),
    one(params.edit),
  ]);
  const teams = ((teamRows ?? []) as AdminTeam[]).map((t) => ({ ...t, outstanding_paise: Number(t.outstanding_paise) }));
  const players = (found.data ?? []) as FoundPlayer[];
  const dups = (dupRows ?? []) as DupRow[];
  const dupGroups = [...new Set(dups.map((d) => d.group_name))].map((g) => dups.filter((d) => d.group_name === g));
  const openTeam = teams.find((t) => t.team_id === params.team);
  const roster = openTeam ? (await getRoster(supabase, openTeam.team_id)).filter((r) => r.member_status === "active") : [];

  const totalOutstanding = teams.reduce((s, t) => s + t.outstanding_paise, 0);
  const totalReview = teams.reduce((s, t) => s + t.in_review, 0);

  return (
    <>
      <TopBar back="/profile" title="Admin" />
      <main className={ui.page}>
        <h1 className={ui.h1}>Admin</h1>
        <p className={`${ui.hint} mt-1.5`}>Every team and player. Changes here are saved in the audit log.</p>

        <div className="mt-5 grid grid-cols-3 gap-2">
          {[
            ["Teams", String(teams.length)],
            ["Outstanding", formatRupees(totalOutstanding)],
            ["In Review", String(totalReview)],
          ].map(([label, value]) => (
            <div key={label} className={`${ui.card} px-3 py-3`}>
              <p className="text-xs font-semibold capitalize text-muted">{label}</p>
              <p className="numerals truncate text-xl font-extrabold">{value}</p>
            </div>
          ))}
        </div>

        {/* ------------------------------------------------------------ Teams */}
        <SectionTitle>All teams</SectionTitle>
        {teams.length === 0 ? (
          <EmptyState title="No teams yet" />
        ) : (
          <ul className="space-y-2.5" id="teams">
            {teams.map((t) => {
              const open = openTeam?.team_id === t.team_id;
              return (
                <li key={t.team_id} className={`${ui.card} p-4`}>
                  <div className="flex items-center gap-3">
                    <TeamBadge name={t.name} logoUrl={t.logo_url} size={42} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{t.name}</p>
                      <p className="truncate text-xs text-muted">
                        Captain {t.captain_name}
                        {t.treasurer_name ? `, treasurer ${t.treasurer_name}` : ""}
                      </p>
                    </div>
                    {t.in_review > 0 && <Chip tone="gold">{t.in_review} In Review</Chip>}
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-wash py-1.5">
                      <dt className="text-[11px] font-semibold capitalize text-muted">Players</dt>
                      <dd className="numerals font-bold">
                        {t.players}
                        {t.unregistered > 0 && <span className="text-xs font-semibold text-muted"> ({t.unregistered} new)</span>}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-wash py-1.5">
                      <dt className="text-[11px] font-semibold capitalize text-muted">Matches</dt>
                      <dd className="numerals font-bold">{t.finalized}/{t.matches}</dd>
                    </div>
                    <div className="rounded-lg bg-wash py-1.5">
                      <dt className="text-[11px] font-semibold capitalize text-muted">Owed</dt>
                      <dd className={`numerals font-bold ${t.outstanding_paise > 0 ? "text-owe" : ""}`}>{formatRupees(t.outstanding_paise)}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={`/teams/${t.team_id}`} className={ui.buttonSmall}>Open team</Link>
                    <Link href={`/teams/${t.team_id}/payments`} className={ui.buttonSmall}>Payments</Link>
                    <AdminLink href={open ? href(params, { team: undefined }, "#teams") : href(params, { team: t.team_id }, `#t-${t.team_id}`)}
                      change={{ team: open ? null : t.team_id }} hash={open ? "#teams" : `#t-${t.team_id}`}
                      className={ui.buttonSmall}>
                      {open ? "Close" : "Fix"}
                    </AdminLink>
                    <span className="ml-auto self-center text-xs text-muted">Since {shortDate(t.created_at.slice(0, 10))}</span>
                  </div>
                  {open && (
                    <div id={`t-${t.team_id}`} className="mt-4 space-y-4 border-t border-line pt-4">
                      <ActionForm action={adminRenameTeam} className="space-y-2" success="Team renamed.">
                        <input type="hidden" name="team" value={t.team_id} />
                        <label htmlFor={`name-${t.team_id}`} className={ui.label}>Team name</label>
                        <div className="flex gap-2">
                          <input id={`name-${t.team_id}`} name="name" defaultValue={t.name} maxLength={60} className={ui.input} />
                          <SubmitButton className={`${ui.buttonSmall} shrink-0 px-4`}>Save</SubmitButton>
                        </div>
                      </ActionForm>
                      <ActionForm action={adminSetCaptain} className="space-y-2" success="Captain changed.">
                        <input type="hidden" name="team" value={t.team_id} />
                        <label htmlFor={`cap-${t.team_id}`} className={ui.label}>Captain</label>
                        <div className="flex gap-2">
                          <select id={`cap-${t.team_id}`} name="player" defaultValue={t.captain_id} className={ui.input}>
                            {roster.map((r) => (
                              <option key={r.player_id} value={r.player_id}>
                                {r.full_name}
                                {r.verified ? "" : " (not registered)"}
                              </option>
                            ))}
                          </select>
                          <SubmitButton className={`${ui.buttonSmall} shrink-0 px-4`}>Change</SubmitButton>
                        </div>
                        <p className="text-xs text-muted">For when the captain has left or lost access. The old captain stays in the team.</p>
                      </ActionForm>
                      <ActionForm action={deleteTeam} className="space-y-2 border-t border-line pt-4">
                        <input type="hidden" name="team" value={t.team_id} />
                        <input type="hidden" name="after" value="admin" />
                        <p className={ui.label}>Delete team</p>
                        <p className="text-xs text-muted">
                          Removes the team with all its matches and payments, for test or mistaken teams. Players&apos; Form is recalculated without it.
                          Can&apos;t be undone.
                        </p>
                        <ConfirmSubmit label="Delete this team" confirmLabel="Delete for good" question={`Delete ${t.name}?`} />
                      </ActionForm>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* ---------------------------------------------------------- Players */}
        <SectionTitle>Players</SectionTitle>
        <form action="/admin" className="flex gap-2" id="players">
          {params.keep && <input type="hidden" name="keep" value={params.keep} />}
          {params.remove && <input type="hidden" name="remove" value={params.remove} />}
          <input name="q" defaultValue={q} placeholder="Search by name or number" className={ui.input} aria-label="Search players" />
          <button className={`${ui.buttonSmallPrimary} shrink-0 px-4`}>Search</button>
        </form>
        {params.merged && <p className={`${ui.success} mt-3`} role="status">Merged. Everything is now on this player.</p>}

        {edit && (
          <ActionForm action={adminFixPlayer} className={`${ui.card} mt-3 space-y-3 p-4`} success="Saved.">
            <input type="hidden" name="player" value={edit.player_id} />
            <div className="flex items-center justify-between">
              <p className="font-bold capitalize">Fix player details</p>
              <AdminLink href={href(params, { edit: undefined }, "#players")} change={{ edit: null }} hash="#players" className="text-sm font-semibold capitalize text-muted">Close</AdminLink>
            </div>
            <div>
              <label htmlFor="fix-name" className={ui.label}>Name</label>
              <input id="fix-name" name="name" defaultValue={edit.full_name} maxLength={80} className={ui.input} required />
            </div>
            <div>
              <label htmlFor="fix-phone" className={ui.label}>Mobile number</label>
              <input id="fix-phone" name="phone" placeholder={edit.phone ? `Now ${edit.phone}. Type the right number` : "Mobile number"} type="tel" inputMode="tel"
                className={ui.input} disabled={edit.login !== "none"} />
              <p className="mt-1 text-xs text-muted">
                {edit.login === "none"
                  ? "Fix a number the captain typed wrong. If the right number already has an account, merge the two instead."
                  : "This player has registered, so only he can change his number."}
              </p>
            </div>
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        )}

        {(keep || remove) && (
          <section className={`${ui.card} mt-3 space-y-3 border-gold-line p-4`}>
            <p className="font-bold capitalize">Merge duplicate accounts</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <MergeSlot label="Keep" player={keep} clearKey="keep" clear={href(params, { keep: undefined }, "#players")} />
              <MergeSlot label="Merge into it, then delete" player={remove} clearKey="remove" clear={href(params, { remove: undefined }, "#players")} />
            </div>
            {keep && remove ? (
              <ActionForm action={adminMergePlayers} className="space-y-2">
                <input type="hidden" name="keep" value={keep.player_id} />
                <input type="hidden" name="remove" value={remove.player_id} />
                <p className="text-sm text-muted">
                  {remove.full_name}&apos;s teams, matches, payments and history move to {keep.full_name}, then {remove.full_name}
                  &apos;s account is deleted. This can&apos;t be undone.
                </p>
                <ConfirmSubmit label="Merge accounts" confirmLabel="Merge" question="Sure?" className={ui.buttonSmallPrimary} />
              </ActionForm>
            ) : (
              <p className="text-sm text-muted">Pick the {keep ? "duplicate" : "account to keep"} from the list below.</p>
            )}
          </section>
        )}

        {q.length >= 2 && (
          <div className="mt-3">
            {players.length === 0 ? (
              <EmptyState title="No players found" />
            ) : (
              <ul className={`${ui.card} divide-y divide-line`}>
                {players.map((p) => (
                  <PlayerRow key={p.player_id} p={p} params={params} />
                ))}
              </ul>
            )}
          </div>
        )}

        <SectionTitle>Possible duplicates</SectionTitle>
        {dupGroups.length === 0 ? (
          <EmptyState title="None found">Players with the same name show up here.</EmptyState>
        ) : (
          <div className="space-y-2.5">
            {dupGroups.map((g) => (
              <ul key={g[0].group_name} className={`${ui.card} divide-y divide-line`}>
                {g.map((d) => (
                  <PlayerRow key={d.player_id} params={params}
                    p={{ ...d, avatar_url: null, pay_grade: null, created_at: "", deleted: false }} />
                ))}
              </ul>
            ))}
          </div>
        )}

        <SectionTitle>Tools</SectionTitle>
        <ActionForm action={adminRefreshGrades} className={`${ui.card} flex flex-wrap items-center gap-3 p-4`} success="Form recalculated for everyone.">
          <p className="min-w-0 flex-1 text-sm text-muted">Everyone's Form updates by itself. Use this after fixing data by hand.</p>
          <SubmitButton className={ui.buttonSmall} pending="Working…">Recalculate everyone's Form</SubmitButton>
        </ActionForm>
      </main>
    </>
  );
}

function PlayerRow({ p, params }: { p: FoundPlayer; params: Params }) {
  const isKeep = params.keep === p.player_id;
  const isRemove = params.remove === p.player_id;
  return (
    <li className={`px-4 py-3 ${isKeep || isRemove ? "bg-gold-soft" : ""}`}>
      <div className="flex items-center gap-3">
        <Avatar name={p.full_name} src={p.avatar_url} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{p.full_name}</p>
          <p className="truncate text-xs text-muted">
            {p.phone ?? "No number"}
            {p.teams ? `. ${p.teams}` : ". No teams"}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Chip tone={p.login === "none" ? "neutral" : "green"}>{LOGIN[p.login]}</Chip>
            {p.deleted && <Chip tone="red">Deleted</Chip>}
          </div>
        </div>
        {p.pay_grade !== null && <GradeBadge grade={p.pay_grade} size={30} />}
      </div>
      <div className="mt-2 flex flex-wrap gap-2 pl-12">
        <AdminLink href={href(params, { edit: p.player_id }, "#players")} change={{ edit: p.player_id }} hash="#players" className={ui.buttonSmall}>Fix details</AdminLink>
        {!isRemove && (
          <AdminLink href={href(params, { keep: p.player_id }, "#players")} change={{ keep: p.player_id }} hash="#players" className={ui.buttonSmall}>{isKeep ? "Keeping" : "Keep this one"}</AdminLink>
        )}
        {!isKeep && (
          <AdminLink href={href(params, { remove: p.player_id }, "#players")} change={{ remove: p.player_id }} hash="#players" className={ui.buttonSmall}>{isRemove ? "Merging" : "Merge this one"}</AdminLink>
        )}
        {!p.deleted && (
          <ActionForm action={adminDeletePlayer} className="contents" success="Deleted.">
            <input type="hidden" name="player" value={p.player_id} />
            <input type="hidden" name="avatar" value={p.avatar_url ?? ""} />
            <ConfirmSubmit label="Delete account" confirmLabel="Delete"
              question="Erases their details and login. If they owe money, it waits until that's settled." />
          </ActionForm>
        )}
      </div>
    </li>
  );
}

function MergeSlot({ label, player, clear, clearKey }: { label: string; player: FoundPlayer | null; clear: string; clearKey: "keep" | "remove" }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-xs font-semibold capitalize text-muted">{label}</p>
      {player ? (
        <div className="mt-1 flex items-center gap-2">
          <Avatar name={player.full_name} src={player.avatar_url} size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{player.full_name}</p>
            <p className="truncate text-xs text-muted">{LOGIN[player.login]}{player.teams ? `. ${player.teams}` : ""}</p>
          </div>
          <AdminLink href={clear} change={{ [clearKey]: null }} hash="#players" className="text-xs font-semibold capitalize text-muted">Change</AdminLink>
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted">Not picked yet</p>
      )}
    </div>
  );
}
