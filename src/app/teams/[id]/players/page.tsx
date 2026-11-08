import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, SectionTitle, TopBar } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getMe, getNotReceivedCounts, getRoster, getTeam, roleOf, type RosterRow } from "@/lib/data";
import { addPlayer, removePlayer, renameTeam, setTreasurer, transferCaptaincy } from "@/lib/actions/teams";
import { GRADE_LABELS } from "@/lib/money/payScore";
import { formatPhone } from "@/lib/format";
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
  const [roster, notReceived] = await Promise.all([
    getRoster(supabase, id),
    canManage(team, me) ? getNotReceivedCounts(supabase, id) : Promise.resolve(new Map<string, number>()),
  ]);
  const captain = roleOf(team, me) === "captain";
  const order = { captain: 0, treasurer: 1, player: 2 } as const;
  const active = roster
    .filter((r) => r.member_status === "active")
    .sort((a, b) => order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name));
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
          <p className="mt-4 rounded-xl bg-[#fbf0d2] px-4 py-3 text-sm text-[#5c3f0a]">
            Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.
          </p>
        )}

        {captain && (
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
            <PlayerRow key={r.player_id} r={r} teamId={id} me={me} captain={captain} notReceived={notReceived.get(r.player_id) ?? 0}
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
          </>
        )}
      </main>
    </>
  );
}

function PlayerRow({ r, teamId, me, captain, invite, notReceived }: { r: RosterRow; teamId: string; me: string | null; captain: boolean; invite: string | null; notReceived: number }) {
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
            {r.role === "captain" && <Chip tone="gold">Captain</Chip>}
            {r.role === "treasurer" && <Chip tone="gold">Treasurer</Chip>}
            {r.verified ? <Chip tone="green">Registered</Chip> : <Chip tone="red">Not registered yet</Chip>}
            {PLAYER_TYPES.filter((t) => r.player_types?.includes(t.value)).map((t) => <Chip key={t.value}>{t.label}</Chip>)}
            {r.pay_grade ? <Chip tone="green">Grade {r.pay_grade}, {GRADE_LABELS[r.pay_grade]}</Chip> : <Chip>Not rated yet</Chip>}
            {notReceived > 0 && <Chip tone="red">{notReceived} payment{notReceived === 1 ? "" : "s"} not received</Chip>}
            {r.phone && captain && <span className="text-xs text-muted">{formatPhone(r.phone)}</span>}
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
              <SubmitButton className={ui.buttonSmall}>Remove as treasurer</SubmitButton>
            </ActionForm>
          ) : (
            <ActionForm action={setTreasurer} className="contents">
              <input type="hidden" name="team" value={teamId} />
              <input type="hidden" name="player" value={r.player_id} />
              <SubmitButton className={ui.buttonSmall}>Make treasurer</SubmitButton>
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
