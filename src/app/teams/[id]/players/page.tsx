import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit, SubmitButton } from "@/components/forms";
import { Avatar, Chip, HeroHeader, SectionTitle } from "@/components/kit";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { canManage, getAddAllowance, getCreationAccess, getJoinLink, getMe, getNotReceivedCounts, getRoster, getTeamLastSeen, getTeam, getTeamDeletionRequests, getTeamDues, getTeamLifecycle, roleOf, type AddAllowance, type DeletionRequest, type RosterRow } from "@/lib/data";
import { addPlayer, removePlayer, renameTeam, setAutoReminders, setTreasurer, transferCaptaincy, writeOffDues } from "@/lib/actions/teams";
import { formatRupees } from "@/lib/money/split";
import { closeBlockers } from "@shared/teams";
import { GRADE_LABELS } from "@/lib/money/payScore";
import { maskPhone, shortDate } from "@/lib/format";
import { PLAYER_TYPES } from "@/lib/profile";
import { inviteText, joinLinkText, joinLinkUrl, upiReminderText, waLink } from "@/lib/share";
import { WhatsAppIcon } from "@/components/icons";
import { JoinLinkCard, JoinRequests } from "./JoinLink";
import { TeamLogo } from "./TeamLogo";
import { TeamLifecyclePanel } from "./TeamLifecyclePanel";
import { Tip } from "@/components/Tip";
import { MENU_ITEM, MENU_ITEM_DANGER, RowMenu, VerifiedBadge } from "./RowMenu";
import { PlayerName } from "@/components/PlayerCard";
import { HINTS, LIMITS } from "@shared/text-rules";
import { lastSeenText } from "@shared/admin";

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

  return (
    <>
      <HeroHeader back={`/teams/${id}`} eyebrow="Team profile" title={team.name} tall={false} />
      <main className={`${ui.page} pt-2`}>
        <TeamLogo teamId={id} teamName={team.name} logoUrl={team.logo_url} canEdit={captain} />
        <p className={`${ui.hint} mt-2 text-center`}>
          {active.length} player{active.length === 1 ? "" : "s"}
          {unverified > 0 ? `, ${unverified} not verified yet` : ""}
        </p>

        {isNew && (
          <p className="mt-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
            Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.
          </p>
        )}

        {join && <JoinRequests requests={join.requests} />}

        {captain && team.treasurer_id && (
          <div className={`${ui.card} mt-5 flex flex-col items-start gap-3 p-4`}>
            <p className="text-sm text-muted">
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
            <p className="font-display text-lg font-semibold capitalize">Add a player</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="name" className={ui.input} placeholder="Name" maxLength={LIMITS.playerName} required aria-label="Player name" />
              <input name="phone" className={ui.input} placeholder="Mobile number" type="tel" inputMode="tel" required
                aria-label="Mobile number" />
            </div>
            <p className={ui.hint}>
              {HINTS.playerName} New to CricSplit? They show as Verified once they log in with this number. Send them the invite
              from their row below.
            </p>
            {allowance && <AddLimits a={allowance} />}
            <SubmitButton pending="Adding…">Add to team</SubmitButton>
          </ActionForm>
        )}
        {join && (
          <JoinLinkCard teamId={id} signupsOpen={access?.signupsOpen !== false}
            url={join.link ? joinLinkUrl(join.link.token) : null}
            share={join.link ? waLink(joinLinkText({ teamName: team.name, code: join.link.token })) : null}
            until={join.link ? pauseTime(join.link.expires_at) : null} />
        )}

        <SectionTitle>Players</SectionTitle>
        <ul className={`${ui.card} divide-y divide-line`}>
          {active.map((r) => (
            <PlayerRow key={r.player_id} r={r} teamId={id} me={me} captain={captain}
              noTreasurer={!team.treasurer_id} held={held.get(r.player_id) ?? 0} passOn={toPassOn.get(r.player_id) ?? 0}
              treasurerHolds={treasurerHolds} treasurerName={treasurerName} notReceived={owes.has(r.player_id) ? notReceived.get(r.player_id) ?? 0 : 0}
              leaving={leaving.get(r.player_id) ?? null} coverOptions={coverOptions.get(r.player_id) ?? []} giveUpOpen={access?.giveUpOpen ?? false}
              lastSeen={r.player_id === me ? null : lastSeen.get(r.player_id) ?? null}
              invite={captain && !r.verified && r.phone ? waLink(inviteText({ name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null}
              upiReminder={captain && r.verified && !r.upi_id && r.phone ? waLink(upiReminderText({ name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null} />
          ))}
        </ul>

        {former.length > 0 && (
          <details className="group mt-8">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-2xl border border-line bg-card px-4 py-3.5 [&::-webkit-details-marker]:hidden">
              <span className="font-display text-lg font-semibold">Former players <span className="numerals font-semibold text-muted">({former.length})</span></span>
              <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden className="text-muted transition group-open:rotate-180"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <ul className={`${ui.card} mt-2 divide-y divide-line`} aria-label="Former players">
              {former.map((f) => (
                <li key={f.player_id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={f.full_name} src={null} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-muted">{f.deleted ? "Former player (account deleted)" : f.full_name}</p>
                    <p className="truncate text-xs text-muted">
                      {f.left_at ? `Left ${shortDate(f.left_at.slice(0, 10))}. ` : ""}
                      Played {f.matches} match{f.matches === 1 ? "" : "es"}.
                    </p>
                  </div>
                  {f.owes_paise > 0 ? <Chip tone="red">Owes {formatRupees(f.owes_paise)}</Chip>
                    : f.owed_paise > 0 ? <Chip tone="gold">Team owes {formatRupees(f.owed_paise)}</Chip>
                    : <Chip>Settled</Chip>}
                </li>
              ))}
            </ul>
          </details>
        )}

        {canManage(team, me) && (
          <>
            <SectionTitle>WhatsApp reminders</SectionTitle>
            <ActionForm action={setAutoReminders} className={`${ui.card} flex items-center gap-3 p-4`}>
              <input type="hidden" name="team" value={id} />
              <input type="hidden" name="on" value={team.auto_reminders === false ? "1" : "0"} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Remind players who owe</p>
                <p className="text-xs text-muted">
                  {team.auto_reminders === false
                    ? "Off. Use Remind unpaid on a match to remind them yourself."
                    : "On. CricSplit sends a WhatsApp reminder 2 and 5 days after a match, then weekly up to 3 more, around 11 am."}
                </p>
              </div>
              <SubmitButton role="switch" aria-checked={team.auto_reminders !== false} aria-label="Remind players who owe" pending="Saving…"
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-60 ${team.auto_reminders !== false ? "bg-pitch" : "bg-line"}`}>
                <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition-all ${team.auto_reminders !== false ? "left-6" : "left-1"}`} />
              </SubmitButton>
            </ActionForm>
          </>
        )}

        {captain && (
          <>
            <SectionTitle>Team name</SectionTitle>
            <ActionForm action={renameTeam} className={`${ui.card} flex gap-2 p-3`} success="Saved.">
              <input type="hidden" name="team" value={id} />
              <input name="name" defaultValue={team.name} className={ui.input} maxLength={LIMITS.teamName} aria-label="Team name" />
              <SubmitButton className={`${ui.buttonSmall} shrink-0 px-4`}>Save</SubmitButton>
            </ActionForm>
            {life && (
              <TeamLifecyclePanel teamId={id} teamName={team.name} closed={!!life.closed_at}
                canDelete={life.finalized === 0 && life.payments === 0 && life.transfers === 0}
                blockers={closeBlockers(life)} />
            )}
          </>
        )}
      </main>
    </>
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
  const types = PLAYER_TYPES.filter((t) => r.player_types?.includes(t.value)).map((t) => t.label);
  const details = [
    r.phone && captain ? maskPhone(r.phone) : null,
    types.length ? types.join(", ") : null,
  ].filter(Boolean).join(" · ");
  const holdsToPass = passOn > 0 && r.role !== "treasurer" && !(r.role === "captain" && noTreasurer);
  const chips = r.role === "captain" || r.role === "treasurer" || r.whatsapp_ok === false || holdsToPass || leaving || notReceived > 0;
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <Avatar name={r.full_name} src={r.avatar_url} size={48} />
        <div className="min-w-0 flex-1">
          <p className="relative flex min-w-0 items-center font-semibold">
            <PlayerName teamId={teamId} playerId={r.player_id} name={r.full_name} />
            {isMe && <span className="shrink-0 pl-1 font-normal text-muted">(you)</span>}
            {r.verified && <VerifiedBadge />}
          </p>
          {details && <p className="mt-0.5 text-xs text-muted numerals">{details}</p>}
          <p className={`mt-0.5 text-xs ${r.pay_grade ? "font-semibold text-pitch" : "text-muted"}`}>
            {r.pay_grade ? `Form ${r.pay_grade}, ${GRADE_LABELS[r.pay_grade]}` : "New, no history yet"}
          </p>
          {lastSeen && <p className="mt-0.5 text-xs text-muted" data-testid="last-seen">{lastSeenText(lastSeen)}</p>}
          {chips && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {r.role === "captain" && <Chip tone="gold">{noTreasurer ? "Captain & Treasurer" : "Captain"}</Chip>}
              {r.role === "treasurer" && <Chip tone="gold">Treasurer</Chip>}
              {r.whatsapp_ok === false && <Chip tone="red">Not on WhatsApp</Chip>}
              {holdsToPass && <Chip tone="gold">Holds {formatRupees(passOn)} team money to pass on</Chip>}
              {leaving && (
                <Chip tone="red">
                  Asked to delete account{leaving.owes_paise > 0 ? `, owes ${formatRupees(leaving.owes_paise)}` : leaving.holds_paise > 0 ? `, holds ${formatRupees(leaving.holds_paise)}` : ""}
                </Chip>
              )}
              {notReceived > 0 && <Chip tone="red">{notReceived} payment{notReceived === 1 ? "" : "s"} not received</Chip>}
            </div>
          )}
        </div>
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
      {captain && !isMe && leaving && leaving.owes_paise > 0 && (
        <ActionForm action={writeOffDues} className="mt-3 space-y-2.5 pl-[60px]" success="Written off. Their account is now deleted.">
          <input type="hidden" name="team" value={teamId} />
          <input type="hidden" name="player" value={r.player_id} />
          <p className="text-xs text-muted">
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
            <select id={`cover-${r.player_id}`} name="cover" required defaultValue="team" className={ui.input}>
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
          <div className="flex gap-2">
            <input name="reason" placeholder="Reason, e.g. left the company" maxLength={200} className={ui.input} aria-label="Reason for writing off" required />
            <ConfirmSubmit label="Write off" confirmLabel="Write off" question="Can't be undone." className={`${ui.buttonSmall} shrink-0 whitespace-nowrap`} />
          </div>
        </ActionForm>
      )}
      {captain && !isMe && invite && (
        <div className="mt-3 pl-[60px]">
          <a href={invite} target="_blank" rel="noopener noreferrer"
            className={`${ui.buttonSmallPrimary} inline-flex items-center gap-1.5 !bg-[#0a7a4d] !text-white`}>
            <WhatsAppIcon size={16} /> Invite on WhatsApp
          </a>
        </div>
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
