import { RopePage } from "@/components/Ground";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, GradeBadge, SectionTitle, TeamBadge } from "@/components/kit";
import { COLUMN, GroundHead, PHOTO_LINE, PHOTO_TITLE } from "@/components/GroundHead";
import { PageMain, Steady } from "@/components/Steady";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getAddAllowance, getCreationAccess, getJoinLink, getMe, getNotReceivedCounts, getRoster, getTeamLastSeen, getTeam, getTeamDeletionRequests, getTeamDues, getTeamLifecycle, roleOf, type AddAllowance, type DeletionRequest, type RosterRow } from "@/lib/data";
import { addPlayer, removePlayer, renameTeam, setAutoReminders, setTreasurer, transferCaptaincy, writeOffDues } from "@/lib/actions/teams";
import { formatRupees } from "@/lib/money/split";
import { closeBlockers } from "@shared/teams";
import { maskPhone, shortDate } from "@/lib/format";
import { playerTypesLabel } from "@shared/profile";
import { inviteText, joinLinkText, joinLinkUrl, upiReminderText, waLink } from "@/lib/share";
import { Fold, OpenFromLink } from "@/components/Fold";
import { AddPersonIcon, EditIcon, PeopleIcon, ShareIcon, WalletIcon, WhatsAppIcon } from "@/components/icons";
import { JoinLinkCard, JoinRequests } from "./JoinLink";
import { TeamLogo } from "./TeamLogo";
import { TeamLifecyclePanel } from "./TeamLifecyclePanel";
import { Tip } from "@/components/Tip";
import { MENU_ITEM, MENU_ITEM_DANGER, RowMenu } from "./RowMenu";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { PlayerName } from "@/components/PlayerCard";
import { HINTS, LIMITS } from "@shared/text-rules";
import { lastSeenText } from "@shared/admin";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";

type FormerPlayer = {
  player_id: string; full_name: string; deleted: boolean; left_at: string | null; matches: number; owes_paise: number; owed_paise: number;
};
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
  const [roster, notReceived, dues, life, leaving, formerRes, allowance, lastSeen, join, access] = await Promise.all([
    getRoster(supabase, id),
    canManage(team, me) ? getNotReceivedCounts(supabase, id) : Promise.resolve(new Map<string, number>()),
    canManage(team, me) ? getTeamDues(supabase, id) : Promise.resolve([]),
    captain ? getTeamLifecycle(supabase, id) : Promise.resolve(null),
    canManage(team, me) ? getTeamDeletionRequests(supabase, id) : Promise.resolve(new Map<string, DeletionRequest>()),
    supabase.rpc("team_former_players", { p_team: id }),
    captain && !team.closed_at ? getAddAllowance(supabase, id) : Promise.resolve(null),
    canManage(team, me) ? getTeamLastSeen(supabase, id) : Promise.resolve(new Map<string, string>()),
    captain && !team.closed_at ? getJoinLink(supabase, id) : Promise.resolve(null),
    captain && !team.closed_at ? getCreationAccess(supabase) : Promise.resolve(null),
  ]);
  // Who can cover each write-off: players who played the match(es) still unpaid.
  const coverOptions = new Map<string, { player_id: string; full_name: string }[]>();
  if (captain) {
    await Promise.all([...leaving.values()].filter((l) => l.owes_paise > 0).map(async (l) => {
      const { data } = await supabase.rpc("write_off_cover_options", { p_team: id, p_player: l.player_id });
      coverOptions.set(l.player_id, (data ?? []) as { player_id: string; full_name: string }[]);
    }));
  }
  const held = new Map(dues.map((d) => [d.player_id, d.held_paise]));
  // "N payments not received" shows only while the player still owes the team something (owner, 17 Dec 2026, option B):
  // once he's paid up, an old payment that didn't arrive is history, not a problem.
  const owes = new Set(dues.filter((d) => d.net_paise > 0).map((d) => d.player_id));
  // Team money someone holds beyond what the team owes them: theirs to pass on.
  const toPassOn = new Map(dues.map((d) => [d.player_id, Math.min(d.held_paise, Math.max(0, d.net_paise))]));
  const treasurerName = roster.find((r) => r.player_id === team.treasurer_id)?.full_name ?? null;
  const treasurerHolds = team.treasurer_id ? (held.get(team.treasurer_id) ?? 0) : 0;
  const active = roster
    .filter((r) => r.member_status === "active")
  // Only people who left with history here (played, paid or owe); the database leaves out the rest.
  const former = (formerRes.data ?? []) as FormerPlayer[];
  const unverified = active.filter((r) => !r.verified).length;
  const captainName = roster.find((r) => r.player_id === team.captain_id)?.full_name ?? null;

  const treasurerFirst = treasurerName?.split(" ")[0];

  mustAnswer();
  return (
    <RopePage>
      <OpenFromLink />
      <GroundHead back={`/teams/${id}`} space={[0, 0]}>
        <div className="flex items-end justify-between gap-3 pt-3.5">
          <div className="min-w-0">
            <p className={PHOTO_LINE}>{team.name}</p>
            <h1 className={PHOTO_TITLE}>Team Profile</h1>
          </div>
          <span className="mb-1.5 shrink-0"><TeamBadge name={team.name} logoUrl={team.logo_url} size={60} /></span>
        </div>
        <p className={PHOTO_LINE}>
          {active.length} player{active.length === 1 ? "" : "s"}
          {unverified > 0 ? `, ${unverified} not verified yet` : ""}
        </p>
      </GroundHead>
      <PageMain className={`${COLUMN} pt-5`}>
        {isNew && (
          <p className="mb-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.
          </p>
        )}

        {join && <JoinRequests requests={join.requests} />}

        {captain && (
          <div className={`${ui.card} divide-y divide-line`} data-testid="team-sections"><Steady>
            {!team.closed_at && (
              // Open for a team just made, closed otherwise, so the squad is on the first screen (owner, 24 Dec 2026).
              <Fold group="team" icon={<AddPersonIcon size={20} />} title="Add a Player" open={!!isNew} id="add-player"
                hint={allowance?.paused_until ? `Paused until ${pauseTime(allowance.paused_until)}`
                  : allowance ? <span className="numerals">{allowance.team_count} of {allowance.team_max} places used</span> : "By mobile number"}>
                <ActionForm action={addPlayer} className="space-y-4" success="Player added.">
                  <input type="hidden" name="team" value={id} />
                  <div>
                    <label htmlFor="player-name" className={ui.label}>Name</label>
                    <input id="player-name" name="name" className={ui.input} placeholder="Player's name" maxLength={LIMITS.playerName} required aria-label="Player name" />
                    <p className={`${ui.hint} mt-1.5`}>{HINTS.playerName}</p>
                  </div>
                  <div>
                    <label htmlFor="player-phone" className={ui.label}>Mobile number</label>
                    <input id="player-phone" name="phone" className={ui.input} placeholder="98765 43210" type="tel" inputMode="tel" required />
                    <p className={`${ui.hint} mt-1.5`}>
                      New to CricSplit? They show as Verified once they log in with this number. Tap Invite in their row to send them the link.
                    </p>
                  </div>
                  {allowance && <AddLimits a={allowance} />}
                  <SubmitButton pending="Adding…"><span>Add <span className="normal-case">to</span> team</span></SubmitButton>
                </ActionForm>
              </Fold>
            )}
            {join && (
              <Fold group="team" icon={<ShareIcon size={20} />} title="Team Join Link" id="join-link-title"
                hint={join.link ? <span className="numerals">Works until {pauseTime(join.link.expires_at)}</span> : "One link for your WhatsApp group"}>
                <JoinLinkCard teamId={id} signupsOpen={access?.signupsOpen !== false}
                  url={join.link ? joinLinkUrl(join.link.token) : null}
                  share={join.link ? waLink(joinLinkText({ teamName: team.name, code: join.link.token })) : null}
                  until={join.link ? pauseTime(join.link.expires_at) : null} />
              </Fold>
            )}
            <Fold group="team" icon={<WalletIcon size={20} />} title="Who Collects the Money"
              hint={team.treasurer_id ? `${treasurerName ?? "Your treasurer"}, treasurer` : "You, captain & treasurer"}>
              {team.treasurer_id ? (
                <div className="space-y-3.5">
                  <p className="text-[15px] text-muted">
                    {treasurerName ?? "Your treasurer"} collects the money. Prefer to do it yourself as captain &amp; treasurer?
                  </p>
                  <ActionForm action={setTreasurer} className="space-y-3">
                    <input type="hidden" name="team" value={id} />
                    <input type="hidden" name="player" value="" />
                    <ConfirmSubmit label="I'll handle the money myself" confirmLabel="Yes, I'll do it"
                      question={treasurerHolds > 0
                        ? `${treasurerFirst ?? "They"} holds ${formatRupees(treasurerHolds)}; it stays with them until they hand it to you.`
                        : "You'll collect and approve payments."}
                      className={ui.buttonGhost} confirmClassName={ui.buttonSmallPrimary} />
                  </ActionForm>
                </div>
              ) : (
                <p className="text-[15px] text-muted">
                  You collect and approve payments. Want someone else to? Tap the three dots in their row below, then Make treasurer.
                </p>
              )}
            </Fold>
            <Fold group="team" icon={<EditIcon size={20} />} title="Team Name and Logo" hint={team.name}>
              <TeamLogo teamId={id} teamName={team.name} logoUrl={team.logo_url} />
              <ActionForm action={renameTeam} className="mt-4 space-y-3.5" success="Saved.">
                <input type="hidden" name="team" value={id} />
                <div>
                  <label htmlFor="team-name" className={ui.label}>Team name</label>
                  <input id="team-name" name="name" defaultValue={team.name} className={ui.input} maxLength={LIMITS.teamName} />
                </div>
                <SubmitButton>Save</SubmitButton>
              </ActionForm>
            </Fold>
          </Steady></div>
        )}

        <SectionTitle action={<span className="numerals text-lg text-muted">{active.length}</span>}>Players</SectionTitle>
        <ul className={`${ui.card} divide-y divide-line px-[1.125rem]`} aria-label="Players">
          <Steady>{active.map((r) => (
            <PlayerRow key={r.player_id} r={r} teamId={id} me={me} captain={captain}
              noTreasurer={!team.treasurer_id} held={held.get(r.player_id) ?? 0} passOn={toPassOn.get(r.player_id) ?? 0}
              treasurerHolds={treasurerHolds} treasurerName={treasurerName} notReceived={owes.has(r.player_id) ? notReceived.get(r.player_id) ?? 0 : 0}
              leaving={leaving.get(r.player_id) ?? null} coverOptions={coverOptions.get(r.player_id) ?? []} giveUpOpen={access?.giveUpOpen ?? false}
              lastSeen={r.player_id === me ? null : lastSeen.get(r.player_id) ?? null}
              invite={captain && !r.verified && r.phone ? waLink(inviteText({ name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null}
              upiReminder={captain && r.verified && !r.upi_id && r.phone ? waLink(upiReminderText({ name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null} />
          ))}
        </Steady></ul>

        {former.length > 0 && (
          <div className={`${ui.card} mt-3`}>
            <Fold icon={<PeopleIcon size={20} />} bodyClassName=""
              title={<>Former players <span className="numerals">({former.length})</span></>} hint="Left the team, with their history">
            <ul className="divide-y divide-line" aria-label="Former players"><Steady>
              {former.map((f) => (
                <li key={f.player_id} className="flex items-center gap-3 px-3.5 py-3">
                  <Avatar name={f.full_name} src={null} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold text-muted">{f.deleted ? "Former player (account deleted)" : f.full_name}</p>
                    <p className="text-sm text-muted">
                      {f.left_at ? `Left ${shortDate(f.left_at.slice(0, 10))}. ` : ""}
                      Played {f.matches} match{f.matches === 1 ? "" : "es"}.
                    </p>
                  </div>
                  {f.owes_paise > 0 ? <Chip tone="red">Owes {formatRupees(f.owes_paise)}</Chip>
                    : f.owed_paise > 0 ? <Chip tone="gold">Team owes {formatRupees(f.owed_paise)}</Chip>
                    : <Chip>Settled</Chip>}
                </li>
              ))}
            </Steady></ul>
            </Fold>
          </div>
        )}

        {canManage(team, me) && (
          <>
            <SectionTitle>WhatsApp Reminders</SectionTitle>
            <ActionForm action={setAutoReminders} className={`${ui.card} flex flex-wrap items-center gap-3.5 px-[1.125rem] py-4`}>
              <input type="hidden" name="team" value={id} />
              <input type="hidden" name="on" value={team.auto_reminders === false ? "1" : "0"} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-semibold">Remind players who owe</p>
                <p className="mt-0.5 text-sm text-muted">
                  {team.auto_reminders === false
                    ? "Off. Use Remind on a match to remind them yourself."
                    : "On. CricSplit sends a WhatsApp reminder 2 and 5 days after a match, then weekly up to 3 more, around 11 am."}
                </p>
              </div>
              <SubmitButton role="switch" aria-checked={team.auto_reminders !== false} aria-label="Remind players who owe" pending="Saving…"
                className={`relative inline-flex h-[1.875rem] w-[3.125rem] shrink-0 items-center rounded-full transition disabled:opacity-60 ${team.auto_reminders !== false ? "bg-[#1f8a57]" : "bg-muted/55"}`}>
                <span className={`absolute h-6 w-6 rounded-full bg-white shadow transition-all ${team.auto_reminders !== false ? "left-[1.4375rem]" : "left-[0.1875rem]"}`} />
              </SubmitButton>
            </ActionForm>
          </>
        )}

        {captain && life && (
          <TeamLifecyclePanel teamId={id} teamName={team.name} closed={!!life.closed_at}
            canDelete={life.finalized === 0 && life.payments === 0 && life.transfers === 0}
            blockers={closeBlockers(life)} />
        )}
      </PageMain>
    </RopePage>
  );
}

function PlayerRow({
  r, teamId, me, captain, invite, upiReminder, notReceived, noTreasurer, held, passOn, treasurerHolds, treasurerName, leaving, coverOptions, giveUpOpen, lastSeen,
}: {
  r: RosterRow; teamId: string; me: string | null; captain: boolean; invite: string | null;
  /** Captain only: WhatsApp link asking a verified player with no UPI ID to add one (he can't be treasurer without it). */
  upiReminder: string | null; notReceived: number;
  noTreasurer: boolean; held: number; passOn: number; treasurerHolds: number; treasurerName: string | null;
  leaving: DeletionRequest | null;
  coverOptions: { player_id: string; full_name: string }[];
  /** The admin's switch: may the captain choose Give up, or only Forgive? */
  giveUpOpen: boolean;
  /** Captain/treasurer only, while the admin's switch is on. */
  lastSeen: string | null;
}) {
  const isMe = r.player_id === me;
  const number = r.phone && captain ? maskPhone(r.phone) : null;
  const holdsToPass = passOn > 0 && r.role !== "treasurer" && !(r.role === "captain" && noTreasurer);
  const chips = r.whatsapp_ok === false || holdsToPass || leaving || notReceived > 0;
  const role = r.role === "captain" ? (noTreasurer ? "Captain & Treasurer" : "Captain") : r.role === "treasurer" ? "Treasurer" : null;
  // The same as in the Squad tab; the captain also gets the number after it and Last seen below (owner, 24 Dec 2026).
  const what = [role, r.verified ? playerTypesLabel(r.player_types) : "Not verified yet"].filter(Boolean).join(", ") || "Player";
  return (
    <li className="py-3.5" data-testid="player-row">
      <div className="flex items-center gap-3">
        <Avatar name={r.full_name} src={r.avatar_url} size={44} />
        <div className="min-w-0 flex-1"><Steady>
          <p className="relative flex min-w-0 flex-wrap items-center gap-x-1 font-semibold">
            <PlayerName teamId={teamId} playerId={r.player_id} name={r.full_name} role={r.role} verified={r.verified} className="!whitespace-normal break-words" />
            {r.verified && <VerifiedBadge />}
            {isMe && <span className="shrink-0 font-normal text-muted">(You)</span>}
          </p>
          {number ? (
            // "Batter | number". Where the number moves to its own line, the bar slides out of sight on the left.
            <p className="overflow-hidden text-sm text-muted">
              <span className="-ml-[13px] flex flex-wrap">
                <span className="pl-[13px] font-[550] text-ink">{what}</span>{" "}
                <span className="numerals relative whitespace-nowrap pl-[13px] before:absolute before:left-1.5 before:top-[0.2em] before:h-[1em] before:w-px before:bg-muted/50">{number}</span>
              </span>
            </p>
          ) : <p className="text-sm text-muted">{what}</p>}
          {lastSeen && <p className="text-sm text-muted" data-testid="last-seen">{lastSeenText(lastSeen)}</p>}
          {chips && (
            <div className="mt-1.5 flex flex-wrap gap-1.5"><Steady>
              {r.whatsapp_ok === false && <Chip tone="red">Not on WhatsApp</Chip>}
              {holdsToPass && <Chip tone="gold">Holds {formatRupees(passOn)} team money to pass on</Chip>}
              {leaving && (
                <Chip tone="red">
                  Asked to delete account{leaving.owes_paise > 0 ? `, owes ${formatRupees(leaving.owes_paise)}` : leaving.holds_paise > 0 ? `, holds ${formatRupees(leaving.holds_paise)}` : ""}
                </Chip>
              )}
              {notReceived > 0 && <Chip tone="red">{notReceived} payment{notReceived === 1 ? "" : "s"} not received</Chip>}
            </Steady></div>
          )}
        {captain && !isMe && invite && (
          <a href={invite} target="_blank" rel="noopener noreferrer" aria-label={`Invite on WhatsApp: ${r.full_name}`}
            className={`${ui.buttonSmall} !min-h-10 mt-2 !px-3.5 !py-1`}>
            <WhatsAppIcon size={16} /> Invite
          </a>
        )}
        </Steady></div>
        <div className="flex shrink-0 items-center gap-1">
          {r.pay_grade ? <GradeBadge grade={r.pay_grade} size={34} />
            : <span className="text-sm text-muted" title="New, no history yet">New<span className="sr-only">, no history yet</span></span>}
        {!isMe && (
          // Keyed by role: once a change saves, the menu starts closed again.
          <RowMenu key={`${r.role}-${r.verified}`} name={r.full_name}>
            {captain && (r.role === "treasurer" ? (
              <ActionForm key="remove-treasurer" action={setTreasurer} className="contents">
                <input type="hidden" name="team" value={teamId} />
                <input type="hidden" name="player" value="" />
                <ConfirmSubmit label="Remove as treasurer" confirmLabel="Remove" className={MENU_ITEM}
                  question={held > 0
                    ? `They hold ${formatRupees(held)} of team money. It stays with them until they hand it over or pay players back.`
                    : "You'll collect the money yourself."} />
              </ActionForm>
            ) : !r.upi_id ? (
              // A treasurer needs a UPI ID: players pay him by it (the database refuses otherwise too).
              <div key="needs-upi" className="rounded-xl px-3 py-2" data-testid="treasurer-needs-upi">
                <p className="text-sm font-semibold text-muted">Make treasurer</p>
                <p className="mt-0.5 text-xs text-muted">
                  {r.verified
                    ? `${r.full_name.split(" ")[0]} hasn't added a UPI ID yet. He needs one to collect money. Ask him to add it in Profile, then make him treasurer.`
                    : `${r.full_name.split(" ")[0]} hasn't logged in yet. Once he logs in and adds a UPI ID, you can make him treasurer.`}
                </p>
                {upiReminder && (
                  <a href={upiReminder} target="_blank" rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-pitch underline decoration-pitch/30 underline-offset-4">
                    <WhatsAppIcon size={15} /> Remind on WhatsApp
                  </a>
                )}
              </div>
            ) : (
              <ActionForm key="make-treasurer" action={setTreasurer} className="contents">
                <input type="hidden" name="team" value={teamId} />
                <input type="hidden" name="player" value={r.player_id} />
                {treasurerHolds > 0 ? (
                  <ConfirmSubmit label="Make treasurer" confirmLabel="Make treasurer" confirmClassName={ui.buttonSmallPrimary} className={MENU_ITEM}
                    question={`${treasurerName?.split(" ")[0] ?? "The current treasurer"} keeps the ${formatRupees(treasurerHolds)} they hold until they hand it over.`} />
                ) : (
                  <SubmitButton className={MENU_ITEM}>Make treasurer</SubmitButton>
                )}
              </ActionForm>
            ))}
            {captain && r.verified && (
              <ActionForm action={transferCaptaincy} className="contents">
                <input type="hidden" name="team" value={teamId} />
                <input type="hidden" name="player" value={r.player_id} />
                <ConfirmSubmit label="Make captain" confirmLabel="Hand over" question="You'll stop being captain." className={MENU_ITEM} />
              </ActionForm>
            )}
            <Link href={`/report?player=${r.player_id}`} prefetch={false} className={MENU_ITEM}>Report</Link>
            {captain && (
              <>
                <hr className="my-1 border-line" />
                <ActionForm action={removePlayer} className="contents">
                  <input type="hidden" name="team" value={teamId} />
                  <input type="hidden" name="player" value={r.player_id} />
                  <ConfirmSubmit label="Remove from team" confirmLabel="Remove" className={MENU_ITEM_DANGER}
                    question={`Remove ${r.full_name.split(" ")[0]} from the team? Their history and dues stay.`} />
                </ActionForm>
              </>
            )}
          </RowMenu>
        )}
        </div>
      </div>
      {captain && !isMe && leaving && leaving.owes_paise > 0 && (
        <ActionForm action={writeOffDues} className="mt-3 space-y-3" success="Written off. Their account is now deleted.">
          <input type="hidden" name="team" value={teamId} />
          <input type="hidden" name="player" value={r.player_id} />
          <p className="text-sm text-muted">
            Their account is deleted once they pay. If they won&apos;t, you can write off the {formatRupees(leaving.owes_paise)}, and choose who covers it.
          </p>
          {giveUpOpen ? (
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-1 flex items-center text-xs font-semibold normal-case sm:col-span-2">Forgive or give up?<Tip id="writeOff" label="Forgive and Give up" /></legend>
              <label className="flex cursor-pointer gap-2.5 rounded-2xl border border-line bg-card p-3 has-[:checked]:border-outfield has-[:checked]:bg-turf">
                <input type="radio" name="kind" value="forgive" required className="mt-1 accent-[var(--color-outfield)]" />
                <span>
                  <span className="block text-sm font-bold">Forgive</span>
                  <span className="block text-xs normal-case text-muted">The team lets them off. Doesn&apos;t count against their Form.</span>
                </span>
              </label>
              <label className="flex cursor-pointer gap-2.5 rounded-2xl border border-line bg-card p-3 has-[:checked]:border-outfield has-[:checked]:bg-turf">
                <input type="radio" name="kind" value="give_up" required className="mt-1 accent-[var(--color-outfield)]" />
                <span>
                  <span className="block text-sm font-bold">Give up</span>
                  <span className="block text-xs normal-case text-muted">
                    They won&apos;t pay. Counts as unpaid on their Form, and their number can&apos;t rejoin CricSplit for 6 months unless they settle it.
                  </span>
                </span>
              </label>
            </fieldset>
          ) : (
            <p className="text-xs text-muted">
              <input type="hidden" name="kind" value="forgive" />
              The team lets them off (Forgive). It doesn&apos;t count against their Form.
            </p>
          )}
          <div>
            <label htmlFor={`cover-${r.player_id}`} className="mb-1 block text-xs font-semibold normal-case">Who covers the {formatRupees(leaving.owes_paise)}?</label>
            <select id={`cover-${r.player_id}`} name="cover" required defaultValue="team" className={ui.select}>
              <option value="team">Share with the team</option>
              {coverOptions.map((o) => (
                <option key={o.player_id} value={`player:${o.player_id}`}>
                  {o.player_id === me ? `${o.full_name} (me)` : o.full_name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-muted">
              &quot;Share with the team&quot; splits it equally among everyone else who played. It&apos;s added to their dues as a separate
              cost on the match, and doesn&apos;t affect anyone&apos;s Form.
            </p>
          </div>
          <div className="space-y-3">
            <input name="reason" placeholder="Reason, e.g. left the company" maxLength={200} className={ui.input} aria-label="Reason for writing off" required />
            <ConfirmSubmit label="Write off" confirmLabel="Write off" question="Can't be undone." className={ui.buttonGhost} />
          </div>
        </ActionForm>
      )}
    </li>
  );
}

/** Indian time, e.g. "27 Nov, 9:40 pm". */
const pauseTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/** How many more players the captain can add (limits from the database). */
function AddLimits({ a }: { a: AddAllowance }) {
  if (a.paused_until) {
    return (
      <p className={ui.error} role="status">
        Adding players is paused until {pauseTime(a.paused_until)}: 3 numbers you added couldn&apos;t get WhatsApp messages.
        Check the numbers with your players.
      </p>
    );
  }
  const teamLeft = Math.max(0, a.team_max - a.team_count);
  return (
    <p className={`${ui.hint} numerals`}>
      {teamLeft === 0
        ? `This team has ${a.team_max} players, the most allowed. Remove someone who has left to make room.`
        : `${a.team_count} of ${a.team_max} places used. You can add ${Math.min(a.hour_left, a.day_left, teamLeft)} more right now `
          + `(up to 20 an hour and 30 a day).`}
    </p>
  );
}
