import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, SectionTitle, TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getMe, getNotReceivedCounts, getRoster, getTeam, getTeamDues, getTeamLifecycle, roleOf, type RosterRow, type TeamLifecycle } from "@/lib/data";
import { addPlayer, closeTeam, deleteTeam, removePlayer, renameTeam, reopenTeam, setTreasurer, transferCaptaincy } from "@/lib/actions/teams";
import { formatRupees } from "@/lib/money/split";
import { GRADE_LABELS } from "@/lib/money/payScore";
import { maskPhone } from "@/lib/format";
import { PLAYER_TYPES } from "@/lib/profile";
import { inviteText, waLink } from "@/lib/share";
import { WhatsAppIcon } from "@/components/icons";
import { TeamLogo } from "./TeamLogo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team profile" };

export default async function PlayersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const supabase = await createClient();
  const [team, me] = await Promise.all([getTeam(supabase, id), getMe(supabase)]);
  if (!team) notFound();
  const captain = roleOf(team, me) === "captain";
  const [roster, notReceived, dues, life] = await Promise.all([
    getRoster(supabase, id),
    canManage(team, me) ? getNotReceivedCounts(supabase, id) : Promise.resolve(new Map<string, number>()),
    canManage(team, me) ? getTeamDues(supabase, id) : Promise.resolve([]),
    captain ? getTeamLifecycle(supabase, id) : Promise.resolve(null),
  ]);
  const held = new Map(dues.map((d) => [d.player_id, d.held_paise]));
  // Team money someone holds beyond what the team owes them: theirs to pass on.
  const toPassOn = new Map(dues.map((d) => [d.player_id, Math.min(d.held_paise, Math.max(0, d.net_paise))]));
  const treasurerName = roster.find((r) => r.player_id === team.treasurer_id)?.full_name ?? null;
  const treasurerHolds = team.treasurer_id ? (held.get(team.treasurer_id) ?? 0) : 0;
  const active = roster
    .filter((r) => r.member_status === "active")
  const former = roster.filter((r) => r.member_status === "removed");
  const unregistered = active.filter((r) => !r.verified).length;
  const captainName = roster.find((r) => r.player_id === team.captain_id)?.full_name ?? null;

  return (
    <>
      <TopBar back={`/teams/${id}`} title="Team profile" />
      <main className={ui.page}>
        <TeamLogo teamId={id} teamName={team.name} logoUrl={team.logo_url} canEdit={captain} />
        <h1 className={`${ui.h1} mt-4 text-center`}>{team.name}</h1>
        <p className={`${ui.hint} mt-1.5 text-center`}>
          {active.length} player{active.length === 1 ? "" : "s"}
          {unregistered > 0 ? `, ${unregistered} not registered yet` : ""}
        </p>

        {isNew && (
          <p className="mt-4 rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.
          </p>
        )}

        {captain && team.treasurer_id && (
          <div className={`${ui.card} mt-5 flex flex-wrap items-center gap-3 p-4`}>
            <p className="min-w-0 flex-1 text-sm text-muted">
              {treasurerName ?? "Your treasurer"} collects the money. Prefer to do it yourself as captain & treasurer?
            </p>
            <ActionForm action={setTreasurer} className="contents">
              <input type="hidden" name="team" value={id} />
              <input type="hidden" name="player" value="" />
              <ConfirmSubmit label="I'll handle the money myself" confirmLabel="Yes, I'll do it"
                question={treasurerHolds > 0
                  ? `${treasurerName?.split(" ")[0] ?? "They"} holds ${formatRupees(treasurerHolds)}; it stays with them until they hand it to you.`
                  : "You'll collect and approve payments."}
                className={ui.buttonSmall} confirmClassName={ui.buttonSmallPrimary} />
            </ActionForm>
          </div>
        )}

        {captain && !team.closed_at && (
          <ActionForm action={addPlayer} className={`${ui.card} mt-5 space-y-3 p-4`} success="Player added.">
            <input type="hidden" name="team" value={id} />
            <p className="font-display text-lg font-extrabold capitalize">Add a player</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="name" className={ui.input} placeholder="Name" maxLength={80} required aria-label="Player name" />
              <input name="phone" className={ui.input} placeholder="Mobile number" type="tel" inputMode="tel" required
                aria-label="Mobile number" />
            </div>
            <p className={ui.hint}>
              New to CricSplit? They show as “Not registered yet” until they log in with this number. Send them the invite
              from their row below.
            </p>
            <SubmitButton pending="Adding…">Add to team</SubmitButton>
          </ActionForm>
        )}

        <SectionTitle>Players</SectionTitle>
        <ul className={`${ui.card} divide-y divide-line`}>
          {active.map((r) => (
            <PlayerRow key={r.player_id} r={r} teamId={id} me={me} captain={captain}
              noTreasurer={!team.treasurer_id} held={held.get(r.player_id) ?? 0} passOn={toPassOn.get(r.player_id) ?? 0}
              treasurerHolds={treasurerHolds} treasurerName={treasurerName} notReceived={notReceived.get(r.player_id) ?? 0}
              invite={captain && !r.verified && r.phone ? waLink(inviteText({ name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null} />
          ))}
        </ul>

        {former.length > 0 && (
          <>
            <SectionTitle>Former players</SectionTitle>
            <ul className={`${ui.card} divide-y divide-line`}>
              {former.map((r) => (
                <li key={r.player_id} className="flex items-center gap-3 px-4 py-3 text-muted">
                  <Avatar name={r.full_name} src={r.avatar_url} size={34} />
                  <span className="flex-1 truncate">{r.full_name}</span>
                  <Chip>Left the team</Chip>
                </li>
              ))}
            </ul>
          </>
        )}

        {captain && (
          <>
            <SectionTitle>Team name</SectionTitle>
            <ActionForm action={renameTeam} className={`${ui.card} flex gap-2 p-3`} success="Saved.">
              <input type="hidden" name="team" value={id} />
              <input name="name" defaultValue={team.name} className={ui.input} maxLength={60} aria-label="Team name" />
              <SubmitButton className={`${ui.buttonSmall} shrink-0 px-4`}>Save</SubmitButton>
            </ActionForm>
            {life && <TeamLifecycleCard teamId={id} teamName={team.name} life={life} />}
          </>
        )}
      </main>
    </>
  );
}

function PlayerRow({
  r, teamId, me, captain, invite, notReceived, noTreasurer, held, passOn, treasurerHolds, treasurerName,
}: {
  r: RosterRow; teamId: string; me: string | null; captain: boolean; invite: string | null; notReceived: number;
  noTreasurer: boolean; held: number; passOn: number; treasurerHolds: number; treasurerName: string | null;
}) {
  const isMe = r.player_id === me;
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-center gap-3">
        <Avatar name={r.full_name} src={r.avatar_url} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {r.full_name}
            {isMe && <span className="font-normal text-muted"> (you)</span>}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {r.role === "captain" && <Chip tone="gold">{noTreasurer ? "Captain & Treasurer" : "Captain"}</Chip>}
            {r.role === "treasurer" && <Chip tone="gold">Treasurer</Chip>}
            {r.verified ? <Chip tone="green">Registered</Chip> : <Chip tone="red">Not registered yet</Chip>}
            {PLAYER_TYPES.filter((t) => r.player_types?.includes(t.value)).map((t) => <Chip key={t.value}>{t.label}</Chip>)}
            {r.pay_grade ? <Chip tone="green">Form {r.pay_grade}, {GRADE_LABELS[r.pay_grade]}</Chip> : <Chip>Not rated yet</Chip>}
            {passOn > 0 && r.role !== "treasurer" && !(r.role === "captain" && noTreasurer) && (
              <Chip tone="gold">Holds {formatRupees(passOn)} team money to pass on</Chip>
            )}
            {notReceived > 0 && <Chip tone="red">{notReceived} payment{notReceived === 1 ? "" : "s"} not received</Chip>}
            {r.phone && captain && <span className="text-xs text-muted">{maskPhone(r.phone)}</span>}
          </div>
        </div>
      </div>
      {captain && !isMe && (
        <div className="mt-3 flex flex-wrap gap-2 pl-[52px]">
          {invite && (
            <a href={invite} target="_blank" rel="noopener noreferrer"
              className={`${ui.buttonSmallPrimary} inline-flex items-center gap-1.5 !bg-[#1fa855]`}>
              <WhatsAppIcon size={16} /> Invite on WhatsApp
            </a>
          )}
          {r.role === "treasurer" ? (
            <ActionForm action={setTreasurer} className="contents">
              <input type="hidden" name="team" value={teamId} />
              <input type="hidden" name="player" value="" />
              <ConfirmSubmit label="Remove as treasurer" confirmLabel="Remove"
                question={held > 0
                  ? `They hold ${formatRupees(held)} of team money. It stays with them until they hand it over or pay players back.`
                  : "You'll collect the money yourself."} />
            </ActionForm>
          ) : (
            <ActionForm action={setTreasurer} className="contents">
              <input type="hidden" name="team" value={teamId} />
              <input type="hidden" name="player" value={r.player_id} />
              {treasurerHolds > 0 ? (
                <ConfirmSubmit label="Make treasurer" confirmLabel="Make treasurer" confirmClassName={ui.buttonSmallPrimary}
                  question={`${treasurerName?.split(" ")[0] ?? "The current treasurer"} keeps the ${formatRupees(treasurerHolds)} they hold until they hand it over.`} />
              ) : (
                <SubmitButton className={ui.buttonSmall}>Make treasurer</SubmitButton>
              )}
            </ActionForm>
          )}
          {r.verified && (
            <ActionForm action={transferCaptaincy} className="contents">
              <input type="hidden" name="team" value={teamId} />
              <input type="hidden" name="player" value={r.player_id} />
              <ConfirmSubmit label="Make captain" confirmLabel="Hand over" question="You'll stop being captain." />
            </ActionForm>
          )}
          <ActionForm action={removePlayer} className="contents">
            <input type="hidden" name="team" value={teamId} />
            <input type="hidden" name="player" value={r.player_id} />
            <ConfirmSubmit label="Remove from team" confirmLabel="Remove" question="Their history and dues stay." />
          </ActionForm>
        </div>
      )}
    </li>
  );
}

/** Close, reopen or delete the team, with the reason when it can't be done yet. */
function TeamLifecycleCard({ teamId, teamName, life }: { teamId: string; teamName: string; life: TeamLifecycle }) {
  const canDelete = life.finalized === 0 && life.payments === 0 && life.transfers === 0;
  const blockers = [
    life.drafts > 0 && `${life.drafts} draft match${life.drafts === 1 ? "" : "es"} to finalize or delete`,
    life.in_review > 0 && `${life.in_review} payment${life.in_review === 1 ? "" : "s"} In Review`,
    life.unsettled > 0 && `${life.unsettled} player${life.unsettled === 1 ? "" : "s"} not settled (owing, owed, or holding team money)`,
  ].filter(Boolean) as string[];
  return (
    <>
      <SectionTitle>{life.closed_at ? "Closed team" : canDelete ? "Delete team" : "Close team"}</SectionTitle>
      <div className={`${ui.card} space-y-3 p-4`}>
        {life.closed_at ? (
          <ActionForm action={reopenTeam} className="space-y-3" success="Team reopened.">
            <input type="hidden" name="team" value={teamId} />
            <p className="text-sm text-muted">{teamName} is closed. Reopen it to add matches and players again.</p>
            <SubmitButton className={ui.buttonSmallPrimary}>Reopen team</SubmitButton>
          </ActionForm>
        ) : canDelete ? (
          <ActionForm action={deleteTeam} className="space-y-3">
            <input type="hidden" name="team" value={teamId} />
            <p className="text-sm text-muted">
              No matches have been finalized and no money has moved, so you can delete {teamName} completely. Players are removed from it and
              draft matches are deleted.
            </p>
            <ConfirmSubmit label="Delete team" confirmLabel="Delete for good" question="This can't be undone." />
          </ActionForm>
        ) : (
          <ActionForm action={closeTeam} className="space-y-3" success="Team closed.">
            <input type="hidden" name="team" value={teamId} />
            <p className="text-sm text-muted">
              {teamName} has match and payment history, so it can&apos;t be deleted: everyone&apos;s Form depends on it. Once everyone is
              settled you can close it. It moves to Closed teams, history stays, and no new matches can be added.
            </p>
            {blockers.length > 0 ? (
              <div className="rounded-xl bg-wash px-3 py-2.5 text-sm">
                <p className="font-semibold">Before you can close it:</p>
                <ul className="mt-1 list-disc pl-5 text-muted">
                  {blockers.map((b) => <li key={b}>{b}</li>)}
                </ul>
              </div>
            ) : (
              <ConfirmSubmit label="Close team" confirmLabel="Close team" question="You can reopen it later." />
            )}
          </ActionForm>
        )}
      </div>
    </>
  );
}
