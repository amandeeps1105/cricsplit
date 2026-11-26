import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, EmptyState, GradeBadge, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatRupees } from "@/lib/money/split";
import { adminClearEmailCheck, adminDeletePlayer, adminFixPlayer, adminMergePlayers, adminSetCanCreateTeams } from "@/lib/actions/admin";
import { getAdminPlayers, type AdminPlayer } from "@/lib/admin";
import { AdminLink } from "../AdminLink";
import { FilterPills, PER_PAGE, Pager, SearchBox, ago, pageOf, withParams } from "../kit";
import { LIMITS } from "@shared/text-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Players · Admin" };

type Params = { q?: string; filter?: string; grade?: string; page?: string; edit?: string; keep?: string; remove?: string; merged?: string };

interface FoundPlayer {
  player_id: string; full_name: string; phone: string | null; verified: boolean;
  login: "phone" | "google" | "none"; avatar_url: string | null; teams: string | null; deleted: boolean;
}
interface DupRow { group_name: string; player_id: string; full_name: string; phone: string | null; login: "phone" | "google" | "none"; teams: string | null }

const STATUS = [
  { value: "all", label: "All" },
  { value: "registered", label: "Registered" },
  { value: "not_registered", label: "Not registered" },
  { value: "deletion_pending", label: "Deletion pending" },
  { value: "deleted", label: "Deleted" },
  { value: "duplicates", label: "Possible duplicates" },
];
const GRADES = ["any", "A+", "A", "B", "C", "D", "E", "unrated"];
const STATUS_CHIP: Record<AdminPlayer["status"], { text: string; tone: "green" | "neutral" | "gold" | "red" }> = {
  registered: { text: "Registered", tone: "green" },
  not_registered: { text: "Not registered", tone: "neutral" },
  deletion_pending: { text: "Deletion pending", tone: "gold" },
  deleted: { text: "Deleted", tone: "red" },
};

export default async function AdminPlayersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const filter = STATUS.some((s) => s.value === params.filter) ? params.filter! : "all";
  const grade = GRADES.includes(params.grade ?? "") && params.grade !== "any" ? params.grade : undefined;
  const page = pageOf(params.page);
  const q = (params.q ?? "").trim();
  const keepParams = { q: q || undefined, filter: filter === "all" ? undefined : filter, grade, page: page > 1 ? String(page) : undefined,
    edit: params.edit, keep: params.keep, remove: params.remove };
  const link = (change: Partial<Params>) => withParams("/admin/players", keepParams, { ...change, merged: undefined });

  const one = async (id?: string) =>
    id ? (((await supabase.rpc("admin_find_players", { p_query: id })).data ?? []) as FoundPlayer[]).find((p) => p.player_id === id) ?? null : null;
  const dupMode = filter === "duplicates";
  const [list, dupRes, edit, keep, remove, blockedRes] = await Promise.all([
    dupMode ? Promise.resolve({ rows: [] as AdminPlayer[], total: 0 }) : getAdminPlayers(supabase, { q, filter, grade, page, perPage: PER_PAGE }),
    dupMode ? supabase.rpc("admin_possible_duplicates") : Promise.resolve({ data: [] }),
    one(params.edit),
    one(params.keep),
    one(params.remove),
    supabase.rpc("admin_blocked_from_teams"),
  ]);
  const blocked = new Set(((blockedRes.data ?? []) as string[]).map(String));
  const dups = (dupRes.data ?? []) as DupRow[];
  const dupGroups = [...new Set(dups.map((d) => d.group_name))].map((g) => dups.filter((d) => d.group_name === g));

  return (
    <>
      <h2 className="sr-only">Players</h2>
      <SearchBox action="/admin/players" value={q} placeholder="Search by name or number" keep={keepParams} />
      <div className="mt-3 space-y-2">
        <FilterPills label="Status" options={STATUS} active={filter} hrefFor={(v) => link({ filter: v === "all" ? undefined : v, page: undefined })} />
        {!dupMode && (
          <FilterPills label="Form" active={grade ?? "any"}
            options={GRADES.map((g) => ({ value: g, label: g === "any" ? "Any Form" : g === "unrated" ? "New, no history" : g }))}
            hrefFor={(v) => link({ grade: v === "any" ? undefined : v, page: undefined })} />
        )}
      </div>

      {params.merged && <p className={`${ui.success} mt-3`} role="status">Merged. Everything is now on this player.</p>}

      {edit && (
        <ActionForm action={adminFixPlayer} className={`${ui.card} mt-4 space-y-3 p-4`} success="Saved.">
          <input type="hidden" name="player" value={edit.player_id} />
          <div className="flex items-center justify-between">
            <p className="font-semibold capitalize">Fix player details</p>
            <AdminLink href={link({ edit: undefined })} change={{ edit: null }} className="text-sm font-semibold capitalize text-muted">Close</AdminLink>
          </div>
          <div>
            <label htmlFor="fix-name" className={ui.label}>Name</label>
            <input id="fix-name" name="name" defaultValue={edit.full_name} maxLength={LIMITS.playerName} className={ui.input} required />
          </div>
          <div>
            <label htmlFor="fix-phone" className={ui.label}>Mobile number</label>
            <input id="fix-phone" name="phone" placeholder={edit.phone ? `Now ${edit.phone}. Type the right number` : "Mobile number"} type="tel" inputMode="tel"
              className={ui.input} disabled={edit.login !== "none"} />
            <p className="mt-1 text-xs text-muted">
              {edit.login === "none"
                ? "Fix a number the captain typed wrong. If the right number already has an account, merge the two instead."
                : "This player has registered, so only they can change their number."}
            </p>
          </div>
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
      )}

      {(keep || remove) && (
        <section className={`${ui.card} mt-4 space-y-3 border-gold-line p-4`}>
          <p className="font-semibold capitalize">Merge duplicate accounts</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <MergeSlot label="Keep" player={keep} clearKey="keep" clear={link({ keep: undefined })} />
            <MergeSlot label="Merge into it, then delete" player={remove} clearKey="remove" clear={link({ remove: undefined })} />
          </div>
          {keep && remove ? (
            <ActionForm action={adminMergePlayers} className="space-y-2">
              <input type="hidden" name="keep" value={keep.player_id} />
              <input type="hidden" name="remove" value={remove.player_id} />
              <p className="text-sm text-muted">
                {remove.full_name}&apos;s teams, matches, payments and history move to {keep.full_name}, then {remove.full_name}&apos;s account is deleted.
                This can&apos;t be undone.
              </p>
              <ConfirmSubmit label="Merge accounts" confirmLabel="Merge" question="Sure?" className={ui.buttonSmallPrimary} />
            </ActionForm>
          ) : (
            <p className="text-sm text-muted">Pick the {keep ? "duplicate" : "account to keep"} from the list below.</p>
          )}
        </section>
      )}

      {dupMode ? (
        <>
          <SectionTitle>Same name, maybe the same person</SectionTitle>
          {dupGroups.length === 0 ? (
            <EmptyState title="None found">Players with the same name show up here.</EmptyState>
          ) : (
            <div className="space-y-2.5">
              {dupGroups.map((g) => (
                <ul key={g[0].group_name} className={`${ui.card} divide-y divide-line`}>
                  {g.map((d) => (
                    <PlayerRow key={d.player_id} params={params} link={link} blocked={blocked.has(d.player_id)} p={{
                      player_id: d.player_id, full_name: d.full_name, avatar_url: null, phone: d.phone, phone_verified: d.login === "phone",
                      email: null, email_verified: false, status: d.login === "none" ? "not_registered" : "registered", teams: d.teams,
                      pay_grade: null, owes_paise: 0, last_active: null, rated: false,
                    }} />
                  ))}
                </ul>
              ))}
            </div>
          )}
        </>
      ) : list.rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No players found">{q ? "Try part of the name, or the last 4 digits of the number." : "Try another filter."}</EmptyState>
        </div>
      ) : (
        <>
          <ul className={`${ui.card} mt-4 divide-y divide-line`} aria-label="Players">
            {list.rows.map((p) => <PlayerRow key={p.player_id} p={{ ...p, rated: true }} params={params} link={link} blocked={blocked.has(p.player_id)} />)}
          </ul>
          <Pager total={list.total} page={page} perPage={PER_PAGE} hrefFor={(n) => link({ page: n > 1 ? String(n) : undefined })} />
        </>
      )}
    </>
  );
}

type RowPlayer = Pick<AdminPlayer, "player_id" | "full_name" | "avatar_url" | "phone" | "phone_verified" | "email" | "email_verified"
  | "status" | "teams" | "pay_grade" | "owes_paise" | "last_active"> & { rated: boolean };

function PlayerRow({ p, params, link, blocked }: { p: RowPlayer; params: Params; link: (c: Partial<Params>) => string; blocked: boolean }) {
  const isKeep = params.keep === p.player_id;
  const isRemove = params.remove === p.player_id;
  const chip = STATUS_CHIP[p.status];
  const gone = p.status === "deleted";
  return (
    <li className={`px-4 py-3.5 ${isKeep || isRemove ? "bg-gold-soft" : ""}`} data-player={p.player_id}>
      <div className="flex items-start gap-3">
        <Avatar name={p.full_name} src={p.avatar_url} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate font-semibold">{p.full_name}</p>
            <Chip tone={chip.tone}>{chip.text}</Chip>
            {blocked && !gone && <Chip tone="red">Can&apos;t start teams</Chip>}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted">
            <Contact value={p.phone} verified={p.phone_verified} empty="No number" />
            {p.email && <Contact value={p.email} verified={p.email_verified} />}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">
            {p.teams || "No teams"}
            {p.rated && <>. Last active {ago(p.last_active).toLowerCase()}</>}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {p.rated && <GradeBadge grade={p.pay_grade} size={30} />}
          {p.owes_paise > 0 && <span className="numerals text-xs font-semibold text-owe">Owes {formatRupees(p.owes_paise)}</span>}
        </div>
      </div>
      {!gone && (
        <details className="group mt-1.5 pl-[3.25rem]" open={Boolean(params.keep || params.remove) || params.edit === p.player_id}>
          <summary aria-label={`Manage ${p.full_name}`}
            className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md py-1 text-sm font-semibold capitalize text-pitch hover:underline [&::-webkit-details-marker]:hidden">
            Manage
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="transition group-open:rotate-180"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </summary>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <AdminLink href={link({ edit: p.player_id })} change={{ edit: p.player_id }} className={ui.buttonSmall}>Fix details</AdminLink>
          {!isRemove && (
            <AdminLink href={link({ keep: p.player_id })} change={{ keep: p.player_id }} className={ui.buttonSmall}>{isKeep ? "Keeping" : "Keep this one"}</AdminLink>
          )}
          {!isKeep && (
            <AdminLink href={link({ remove: p.player_id })} change={{ remove: p.player_id }} className={ui.buttonSmall}>{isRemove ? "Merging" : "Merge this one"}</AdminLink>
          )}
          <ActionForm action={adminSetCanCreateTeams} className="contents" floating
            success={blocked ? "They can start teams again." : "They can't start new teams now."}>
            <input type="hidden" name="player" value={p.player_id} />
            <input type="hidden" name="on" value={blocked ? "1" : "0"} />
            <SubmitButton className={ui.buttonSmall} pending="Saving…">{blocked ? "Allow starting teams" : "Stop starting teams"}</SubmitButton>
          </ActionForm>
          <ActionForm action={adminClearEmailCheck} className="contents" floating success="Let in. He can use CricSplit now.">
            <input type="hidden" name="player" value={p.player_id} />
            <ConfirmSubmit label="Let in without email code" confirmLabel="Let in"
              question="Only for a player whose number was unused for 6 months and who can't open his old email. Check it's really him first (call him, ask his captain)." />
          </ActionForm>
          {p.status !== "deletion_pending" && (
            <ActionForm action={adminDeletePlayer} className="contents" success="Deleted.">
              <input type="hidden" name="player" value={p.player_id} />
              <input type="hidden" name="avatar" value={p.avatar_url ?? ""} />
              <ConfirmSubmit label="Delete account" confirmLabel="Delete"
                question="Erases their details and login. If they owe money, it waits until that's settled." />
            </ActionForm>
          )}
        </div>
        </details>
      )}
    </li>
  );
}

/** A masked phone or email with a small Verified tick. */
function Contact({ value, verified, empty }: { value: string | null; verified: boolean; empty?: string }) {
  if (!value) return empty ? <span>{empty}</span> : null;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="numerals">{value}</span>
      {verified ? (
        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-pitch" title="Verified">
          <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden><path fill="currentColor" d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0Zm3.7 6.2-4.2 4.3a.8.8 0 0 1-1.1 0L4.3 8.4a.8.8 0 1 1 1.1-1.1l1.5 1.5 3.7-3.7a.8.8 0 0 1 1.1 1.1Z" /></svg>
          Verified
        </span>
      ) : (
        <span className="text-xs text-muted/80">Not verified</span>
      )}
    </span>
  );
}

function MergeSlot({ label, player, clear, clearKey }: { label: string; player: FoundPlayer | null; clear: string; clearKey: "keep" | "remove" }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-3">
      <p className="text-xs font-semibold capitalize text-muted">{label}</p>
      {player ? (
        <div className="mt-1 flex items-center gap-2">
          <Avatar name={player.full_name} src={player.avatar_url} size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{player.full_name}</p>
            <p className="truncate text-xs text-muted">{player.login === "none" ? "Not registered" : "Registered"}{player.teams ? `. ${player.teams}` : ""}</p>
          </div>
          <AdminLink href={clear} change={{ [clearKey]: null }} className="text-xs font-semibold capitalize text-muted">Change</AdminLink>
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted">Not picked yet</p>
      )}
    </div>
  );
}
