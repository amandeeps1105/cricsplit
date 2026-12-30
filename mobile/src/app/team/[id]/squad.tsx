import { useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Text, TextInput, View } from "react-native";
import { lastSeenText } from "@shared/admin";
import { maskPhone, shortDate } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { playerTypesLabel } from "@shared/profile";
import { inviteText, joinLinkText, joinLinkUrl, upiReminderText, waLink } from "@shared/share";
import { closeBlockers } from "@shared/teams";
import { HINTS, LIMITS } from "@shared/text-rules";
import { HeaderBell } from "@/components/HeaderBell";
import { AddPersonIcon, EditIcon, PeopleIcon, ShareIcon, WalletIcon, WhatsAppIcon } from "@/components/icons";
import { Fold, GroundHead, PhotoLine, PhotoTitle, useFoldGroup, PlainHead } from "@/components/ground";
import * as Clipboard from "expo-clipboard";
import { PlayerMenu, VerifiedBadge, type MenuItem } from "@/components/PlayerMenu";
import { PlayerName } from "@/components/PlayerCard";
import { Avatar, Body, Button, Card, Chip, ConfirmButton, EmptyState, ErrorText, Field, Hint, ListCard, Loading, Note, PavilionScreen, GradeBadge, Select, SectionTitle, SmallButton, SwitchRow, T, TeamBadge } from "@/components/pavilion";
import { success, tick } from "@/lib/haptics";
import * as A from "@/lib/actions";
import { CONFIG } from "@/lib/config";
import { loadSquad, type AddAllowance, type DeletionRequest, type JoinRequest, type RosterRow } from "@/lib/data";
import { keys, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";
import { Press } from "@/components/Press";

/** The team profile and squad (src/app/teams/[id]/players/page.tsx). Every action is checked again by the database. */
export default function Squad() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.squad(id), queryFn: () => loadSquad(id) });
  useScreenTiming("/app/team/[id]/squad", !!q.data);
  const [showFormer, setShowFormer] = useState(false);
  const folds = useFoldGroup<FoldKey>(isNew ? "add" : null);
  if (q.data === null) {
    return (
      <PavilionScreen tabBar={false}>
        <PlainHead back backTo="/teams" title="Team Profile" />
        <Body><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back eyebrow="Team profile" hero={false} rows={6} />;
  const d = q.data;
  const { team, captain, manager } = d;
  /** Run a change, then refresh this team everywhere; returns the error for the dialog. */
  const act = async (p: Promise<A.Result>) => {
    const r = await p;
    // Wait only for this screen; the rest of the app catches up behind it.
    if (r.ok) await refreshTeam(id, keys.squad(id));
    return r;
  };
  const held = new Map(d.dues.map((x) => [x.player_id, x.held_paise]));
  // Team money someone holds beyond what the team owes them: theirs to pass on.
  const toPassOn = new Map(d.dues.map((x) => [x.player_id, Math.min(x.held_paise, Math.max(0, x.net_paise))]));
  const treasurerName = d.roster.find((r) => r.player_id === team.treasurer_id)?.full_name ?? null;
  const treasurerHolds = team.treasurer_id ? (held.get(team.treasurer_id) ?? 0) : 0;
  const captainName = d.roster.find((r) => r.player_id === team.captain_id)?.full_name ?? null;
  const active = d.roster.filter((r) => r.member_status === "active");
  const unverified = active.filter((r) => !r.verified).length;

  const fold = (k: FoldKey) => ({ open: folds.isOpen(k), onToggle: () => folds.toggle(k) });

  return (
    <PavilionScreen testID="squad-screen" onRefresh={() => q.refetch()} tabBar="teams" skyHeight={0}>
      <GroundHead back backTo={`/team/${id}`} bell={<HeaderBell />} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <PhotoLine>{team.name}</PhotoLine>
              <PhotoTitle>Team Profile</PhotoTitle>
            </View>
            <View style={{ marginBottom: 6 }}><TeamBadge name={team.name} logoUrl={team.logo_url} size={60} /></View>
          </View>
          <View testID="squad-count"><PhotoLine>
            {`${active.length} player${active.length === 1 ? "" : "s"}${unverified > 0 ? `, ${unverified} not verified yet` : ""}`}
          </PhotoLine></View>
        </View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
      {isNew && <View style={{ marginBottom: 16 }}><Note>Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.</Note></View>}

      {d.join && d.join.requests.length > 0 && <JoinRequests teamId={id} requests={d.join.requests} />}

      {captain && (
        <Card testID="team-sections">
          {!team.closed_at && (
            <Fold icon={<AddPersonIcon size={20} color={folds.isOpen("add") ? "#fff" : c.ink} />} title="Add a Player" testID="fold-add" {...fold("add")}
              hint={d.allowance?.paused_until ? `Paused until ${pauseTime(d.allowance.paused_until)}`
                : d.allowance ? `${d.allowance.team_count} of ${d.allowance.team_max} places used` : "By mobile number"}>
              <AddPlayer teamId={id} allowance={d.allowance} />
            </Fold>
          )}
          {d.join && (
            <Fold icon={<ShareIcon size={20} color={folds.isOpen("join") ? "#fff" : c.ink} />} title="Team Join Link" testID="fold-join" {...fold("join")}
              hint={d.join.link ? `Works until ${pauseTime(d.join.link.expires_at)}` : "One link for your WhatsApp group"}>
              <JoinLinkCard teamId={id} teamName={team.name} link={d.join.link} signupsOpen={d.access.signupsOpen !== false} />
            </Fold>
          )}
          <Fold icon={<WalletIcon size={20} color={folds.isOpen("money") ? "#fff" : c.ink} />} title="Who Collects the Money" testID="fold-money" {...fold("money")}
            hint={team.treasurer_id ? `${treasurerName ?? "Your treasurer"}, treasurer` : "You, captain & treasurer"}>
            {team.treasurer_id ? (
              <View style={{ gap: 14 }}>
                <T style={{ color: c.muted, fontSize: 15 }}>{treasurerName ?? "Your treasurer"} collects the money. Prefer to do it yourself as captain & treasurer?</T>
                <ConfirmButton title="I'll handle the money myself" confirmLabel="Yes, I'll do it" run={() => act(A.setTreasurer(id, null))}
                  question={treasurerHolds > 0
                    ? `${treasurerName?.split(" ")[0] ?? "They"} holds ${formatRupees(treasurerHolds)}; it stays with them until they hand it to you.`
                    : "You'll collect and approve payments."} />
              </View>
            ) : (
              <T style={{ color: c.muted, fontSize: 15 }}>You collect and approve payments. Want someone else to? Tap the three dots in their row below, then Make treasurer.</T>
            )}
          </Fold>
          <Fold icon={<EditIcon size={20} color={folds.isOpen("name") ? "#fff" : c.ink} />} title="Team Name and Logo" hint={team.name} testID="fold-name" {...fold("name")}>
            <TeamLogo teamId={id} name={team.name} logoUrl={team.logo_url} canEdit />
            <View style={{ marginTop: 16 }}><Rename teamId={id} current={team.name} /></View>
          </Fold>
        </Card>
      )}

      <SectionTitle right={<T style={{ color: c.muted, fontSize: 18, fontVariant: ["tabular-nums"] }}>{active.length}</T>}>Players</SectionTitle>
      <Card style={{ paddingHorizontal: 18 }} testID="players">
        {active.map((r, i) => (
          <PlayerRow key={r.player_id} r={r} first={i === 0} teamId={id} me={d.myId} captain={captain} noTreasurer={!team.treasurer_id}
            held={held.get(r.player_id) ?? 0} passOn={toPassOn.get(r.player_id) ?? 0} treasurerHolds={treasurerHolds}
            treasurerName={treasurerName} notReceived={stillOwes(d.dues, r.player_id) ? d.notReceived.get(r.player_id) ?? 0 : 0} leaving={d.leaving.get(r.player_id) ?? null}
            cover={d.coverOptions.get(r.player_id) ?? []} giveUpOpen={d.access.giveUpOpen}
            lastSeen={r.player_id === d.myId ? null : d.lastSeen.get(r.player_id) ?? null}
            invite={captain && !r.verified && r.phone
              ? waLink(inviteText(CONFIG.site, { name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null}
            upiReminder={captain && r.verified && !r.upi_id && r.phone
              ? waLink(upiReminderText(CONFIG.site, { name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null}
            act={act} />
        ))}
      </Card>

      {d.former.length > 0 && (
        <Card style={{ marginTop: 12 }}>
          <Fold icon={<PeopleIcon size={20} color={showFormer ? "#fff" : c.ink} />} title={`Former players (${d.former.length})`} hint="Left the team, with their history"
            open={showFormer} onToggle={() => setShowFormer((v) => !v)} testID="fold-former">
            <View accessibilityLabel="Former players">
              {d.former.map((f, i) => (
                <View key={f.player_id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <Avatar name={f.full_name} size={40} top />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T style={{ fontFamily: font.semibold, color: c.muted }}>{f.deleted ? "Former player (account deleted)" : f.full_name}</T>
                    <T style={{ color: c.muted, fontSize: 14 }}>{`${f.left_at ? `Left ${shortDate(f.left_at.slice(0, 10))}. ` : ""}Played ${f.matches} match${f.matches === 1 ? "" : "es"}.`}</T>
                  </View>
                  {f.owes_paise > 0 ? <Chip tone="red">Owes {formatRupees(f.owes_paise)}</Chip>
                    : f.owed_paise > 0 ? <Chip tone="gold">Team owes {formatRupees(f.owed_paise)}</Chip> : <Chip>Settled</Chip>}
                </View>
              ))}
            </View>
          </Fold>
        </Card>
      )}

      {manager && (
        <>
          <SectionTitle>WhatsApp Reminders</SectionTitle>
          <ListCard>
            <SwitchRow title="Remind players who owe" testID="auto-reminders" value={team.auto_reminders !== false}
              hint={team.auto_reminders === false
                ? "Off. Use Remind on a match to remind them yourself."
                : "On. CricSplit sends a WhatsApp reminder 2 and 5 days after a match, then weekly up to 3 more, around 11 am."}
              onChange={async (on) => {
                const r = await act(A.setAutoReminders(id, on));
                if (r.error) Alert.alert("Couldn't change it", r.error);
              }} />
          </ListCard>
        </>
      )}

      {captain && d.life && <Lifecycle teamId={id} teamName={team.name} life={d.life} act={act} />}
      </View>
    </PavilionScreen>
  );
}

type FoldKey = "add" | "join" | "money" | "name";

/** Captain only: who's waiting to be let in, oldest first (website `JoinRequests`). */
function JoinRequests({ teamId, requests }: { teamId: string; requests: JoinRequest[] }) {
  const c = useColors();
  const [busy, setBusy] = useState<string | null>(null);
  async function answer(r: JoinRequest, approve: boolean) {
    setBusy(r.id);
    const res = await A.answerJoinRequest(r.id, approve);
    setBusy(null);
    if (res.error && !res.gone) return Alert.alert("Couldn't do that", res.error);
    if (approve && res.ok) success();
    void refreshTeam(teamId, keys.squad(teamId));
  }
  return (
    <Card style={{ marginBottom: 16, overflow: "hidden" }} testID="join-requests">
      <View style={{ backgroundColor: c.goldSoft, paddingHorizontal: 18, paddingVertical: 12 }}>
        <T style={{ fontFamily: font.semibold, fontSize: 18, color: c.goldInk }} accessibilityRole="header">Wants to Join ({requests.length})</T>
      </View>
      {requests.map((r, i) => (
        <View key={r.id} style={{ paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }} testID={`join-${r.id}`}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar name={r.full_name} src={r.avatar_url} size={44} top />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T style={{ fontFamily: font.semibold }}>{r.full_name}</T>
              <T style={{ color: c.muted, fontSize: 14, marginTop: 2, fontVariant: ["tabular-nums"] }}>{`${r.phone_masked}${r.played_before ? " | Was in this team before" : ""}`}</T>
            </View>
          </View>
          <View style={{ marginTop: 12, paddingLeft: 56, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <SmallButton primary title={busy === r.id ? "Working…" : "Approve"} disabled={!!busy} onPress={() => void answer(r, true)}
              accessibilityLabel={`Approve ${r.full_name}`} testID={`join-approve-${r.id}`} />
            <SmallButton title="Decline" disabled={!!busy} testID={`join-decline-${r.id}`}
              onPress={() => Alert.alert("Decline", "They're told, without a reason.", [
                { text: "Cancel", style: "cancel" }, { text: "Decline", style: "destructive", onPress: () => void answer(r, false) }])} />
          </View>
        </View>
      ))}
    </Card>
  );
}

/** Captain only: the team's join link (W27; website `JoinLinkCard`). */
function JoinLinkCard({ teamId, teamName, link, signupsOpen }: {
  teamId: string; teamName: string; link: { token: string; expires_at: string } | null; signupsOpen: boolean;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = link ? joinLinkUrl(CONFIG.site, link.token) : null;
  async function make() {
    setBusy(true);
    setError(null);
    const r = await A.shareJoinLink(teamId);
    if (r.error) setError(r.error);
    else await refreshTeam(teamId, keys.squad(teamId));
    setBusy(false);
  }
  return (
    <View style={{ gap: 14 }} accessibilityLabel="Team join link" testID="join-link">
      <T style={{ color: c.muted, fontSize: 15 }}>Post one link in your team&apos;s WhatsApp group. Players ask to join, and nobody gets in until you approve.</T>
      {url && link ? (
        <>
          <Button title="Share join link" icon={<WhatsAppIcon size={20} color="#fff" />} testID="share-join-link"
            onPress={() => void Linking.openURL(waLink(joinLinkText(CONFIG.site, { teamName, code: link.token })))} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <SmallButton title={copied ? "Copied" : "Copy link"} testID="copy-join-link"
              onPress={async () => { await Clipboard.setStringAsync(url); tick(); setCopied(true); }} />
            <ConfirmButton title="Switch off" confirmLabel="Switch off" question="The link stops working for everyone." testID="stop-join-link"
              run={async () => {
                const r = await A.stopJoinLink(teamId);
                if (r.ok) await refreshTeam(teamId, keys.squad(teamId));
                return r;
              }} />
          </View>
          <Hint>{`Works until ${pauseTime(link.expires_at)}.`}</Hint>
        </>
      ) : (
        <>
          <Button title="Make a join link" busyTitle="Making…" busy={busy} icon={<ShareIcon size={18} color="#fff" />} onPress={make} testID="make-join-link" />
          <Hint style={{ textAlign: "center" }}>It works for 7 days. You can switch it off sooner.</Hint>
        </>
      )}
      <ErrorText>{error}</ErrorText>
      {!signupsOpen && <Note>New sign-ups are paused, so for now only players already on CricSplit can use the link.</Note>}
    </View>
  );
}

/**
 * The team's logo, with Add / Change / Remove (website TeamLogo.tsx). After cropping it says Saving, then Updated, or Not Saved with
 * Try Again (APP-ROUND 32).
 */
function TeamLogo({ teamId, name, logoUrl, canEdit }: { teamId: string; name: string; logoUrl: string | null; canEdit: boolean }) {
  const c = useColors();
  const [state, setState] = useState<"saving" | "updated" | "removing" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const busy = state === "saving" || state === "removing";
  async function save(uri: string) {
    setLast(uri);
    setState("saving");
    setError(null);
    const r = await A.uploadTeamLogo(teamId, uri, logoUrl);
    if (r.error) {
      setError(r.error);
      return setState("failed");
    }
    success();
    setState("updated");
    void refreshTeam(teamId, keys.squad(teamId));
  }
  async function pick() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (!res.canceled && res.assets[0]) await save(res.assets[0].uri);
  }
  async function remove() {
    setState("removing");
    setError(null);
    const r = await A.removeTeamLogo(teamId, logoUrl);
    setState(null);
    if (r.error) return setError(r.error);
    void refreshTeam(teamId, keys.squad(teamId));
  }
  const status = state === "saving" ? "Saving…" : state === "updated" ? "Updated" : state === "failed" ? "Not Saved" : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View style={{ opacity: busy ? 0.5 : 1 }}><TeamBadge name={name} logoUrl={logoUrl} size={72} /></View>
        {canEdit && (
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 6 }}>
              <SmallButton title={logoUrl ? "Change logo" : "Add team logo"} disabled={busy} onPress={pick} testID="team-logo" />
              {logoUrl && !busy && (
                <Press onPress={() => void remove()} accessibilityRole="button" hitSlop={8} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
                  <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15 }}>Remove</Text>
                </Press>
              )}
            </View>
            {status ? (
              <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 10 }} testID="logo-status">
                <T style={{ fontSize: 14, fontFamily: font.semibold, color: state === "failed" ? c.owe : state === "updated" ? c.pitch : c.muted }}>{status}</T>
                {state === "failed" && last ? <SmallButton title="Try again" onPress={() => void save(last)} testID="logo-retry" /> : null}
              </View>
            ) : (
              <T style={{ color: c.muted, fontSize: 13 }}>Square images look best. Everyone can see the logo.</T>
            )}
            {error ? <T style={{ color: c.owe, fontSize: 13 }}>{error}</T> : null}
          </View>
        )}
      </View>
    </View>
  );
}

function AddPlayer({ teamId, allowance }: { teamId: string; allowance: AddAllowance | null }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <View style={{ gap: 12 }} testID="add-player">
      <Field label="Name" placeholder="Player's name" value={name} onChangeText={(t) => { setName(t); setDone(false); }} maxLength={LIMITS.playerName} testID="add-name" />
      <Hint style={{ marginTop: -6 }}>{HINTS.playerName}</Hint>
      <Field label="Mobile number" placeholder="98765 43210" value={phone} onChangeText={(t) => { setPhone(t); setDone(false); }} keyboardType="phone-pad"
        textContentType="telephoneNumber" maxLength={16} testID="add-phone" />
      <Hint>New to CricSplit? They show as Verified once they log in with this number. Tap Invite in their row to send them the link.</Hint>
      {allowance && <AddLimits a={allowance} />}
      <ErrorText>{error}</ErrorText>
      {done && <Note tone="green" role="status">Player added.</Note>}
      <Button title="Add to team" busyTitle="Adding…" busy={busy} testID="add-submit" onPress={async () => {
        setBusy(true);
        setError(null);
        const r = await A.addPlayer(teamId, name, phone);
        setBusy(false);
        if (r.error) return setError(r.error);
        setName("");
        setPhone("");
        setDone(true);
        success();
        void refreshTeam(teamId, keys.squad(teamId));
      }} />
    </View>
  );
}

/** Indian time, e.g. "27 Nov, 9:40 pm". */
const pauseTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/** How many more players the captain can add (limits from the database; the website's AddLimits). */
function AddLimits({ a }: { a: AddAllowance }) {
  const c = useColors();
  if (a.paused_until) {
    return (
      <T accessibilityRole="alert" testID="add-paused" style={{ color: c.owe, fontSize: 14 }}>
        {`Adding players is paused until ${pauseTime(a.paused_until)}: 3 numbers you added couldn't get WhatsApp messages. Check the numbers with your players.`}
      </T>
    );
  }
  const teamLeft = Math.max(0, a.team_max - a.team_count);
  return (
    <View testID="add-limits"><Hint>
      {teamLeft === 0
        ? `This team has ${a.team_max} players, the most allowed. Remove someone who has left to make room.`
        : `${a.team_count} of ${a.team_max} places used. You can add ${Math.min(a.hour_left, a.day_left, teamLeft)} more right now `
          + "(up to 20 an hour and 30 a day)."}
    </Hint></View>
  );
}

/** Asks first (the website's ConfirmSubmit), then saves; any error in a dialog. */
function confirmThen(title: string, question: string, confirmLabel: string, run: () => Promise<A.Result>, danger?: boolean) {
  Alert.alert(title, question, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: danger ? "destructive" : "default", onPress: async () => {
      const r = await run();
      if (r.error) Alert.alert("Couldn't do that", r.error);
    } },
  ]);
}

function PlayerRow({ r, first, teamId, me, captain, invite, upiReminder, notReceived, noTreasurer, held, passOn, treasurerHolds, treasurerName, leaving, act, cover, lastSeen, giveUpOpen }: {
  r: RosterRow; first: boolean; teamId: string; me: string | null; captain: boolean; invite: string | null; upiReminder: string | null; notReceived: number;
  noTreasurer: boolean; held: number; passOn: number; treasurerHolds: number; treasurerName: string | null;
  leaving: DeletionRequest | null; act: (p: Promise<A.Result>) => Promise<A.Result>;
  /** Who can cover a write-off of this player's dues. */
  cover: { player_id: string; full_name: string }[];
  /** Captain/treasurer only, while the admin's switch is on. */
  lastSeen: string | null;
  /** The admin's switch: may the captain choose Give up, or only Forgive? (W29) */
  giveUpOpen: boolean;
}) {
  const c = useColors();
  const isMe = r.player_id === me;
  const first_ = r.full_name.split(" ")[0];
  const holdsToPass = passOn > 0 && r.role !== "treasurer" && !(r.role === "captain" && noTreasurer);

  // The ⋮ menu (simpler player cards, 28 Nov): the captain's actions and Report; everyone else sees only Report.
  const items: MenuItem[] = [];
  const report: MenuItem = { label: "Report", testID: "report-player", onPress: () => router.push(`/report?player=${r.player_id}` as never) };
  if (captain) {
    if (r.role === "treasurer") {
      items.push({ label: "Remove as treasurer", testID: "remove-treasurer", onPress: () => confirmThen("Remove as treasurer", held > 0
        ? `They hold ${formatRupees(held)} of team money. It stays with them until they hand it over or pay players back.`
        : "You'll collect the money yourself.", "Remove", () => act(A.setTreasurer(teamId, null))) });
    } else if (!r.upi_id) {
      // A treasurer needs a UPI ID: players pay him by it (4 Dec 2026; the database refuses otherwise too).
      items.push({ label: "Make treasurer", testID: "treasurer-needs-upi", disabled: true, onPress: () => {},
        note: r.verified
          ? `${first_} hasn't added a UPI ID yet. He needs one to collect money. Ask him to add it in Profile, then make him treasurer.`
          : `${first_} hasn't logged in yet. Once he logs in and adds a UPI ID, you can make him treasurer.`,
        action: upiReminder ? { label: "Remind on WhatsApp", testID: "upi-reminder", onPress: () => Linking.openURL(upiReminder) } : undefined });
    } else {
      items.push({ label: "Make treasurer", testID: "make-treasurer", onPress: () => treasurerHolds > 0
        ? confirmThen("Make treasurer", `${treasurerName?.split(" ")[0] ?? "The current treasurer"} keeps the ${formatRupees(treasurerHolds)} they hold until they hand it over.`,
          "Make treasurer", () => act(A.setTreasurer(teamId, r.player_id)))
        : void act(A.setTreasurer(teamId, r.player_id)).then((res) => { if (res.error) Alert.alert("Couldn't do that", res.error); }) });
    }
    if (r.verified) {
      items.push({ label: "Make captain", testID: "make-captain", onPress: () => confirmThen("Make captain", "You'll stop being captain.", "Hand over", async () => {
        const res = await act(A.transferCaptaincy(teamId, r.player_id));
        if (res.ok) router.replace(`/team/${teamId}`);
        return res;
      }) });
    }
    items.push(report);
    items.push({ label: "Remove from team", danger: true, testID: "remove-player", onPress: () => confirmThen("Remove from team",
      `Remove ${first_} from the team? Their history and dues stay.`, "Remove", () => act(A.removePlayer(teamId, r.player_id)), true) });
  } else {
    items.push(report);
  }

  const role = r.role === "captain" ? (noTreasurer ? "Captain & Treasurer" : "Captain") : r.role === "treasurer" ? "Treasurer" : null;
  // As the website (owner, 24 Dec 2026): "Captain | number", "Not verified yet | number", Last seen below; Form on the right.
  const what = [role, r.verified ? playerTypesLabel(r.player_types) : "Not verified yet"].filter(Boolean).join(", ") || "Player";
  const number = r.phone && captain ? maskPhone(r.phone) : null;
  const chips = r.whatsapp_ok === false || holdsToPass || !!leaving || notReceived > 0;

  return (
    <View testID={`player-${r.player_id}`} style={{ paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={r.full_name} src={r.avatar_url} size={44} top />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 4, minWidth: 0 }}>
            {/* Tap the name for his Form card (4p, W3 item 7); it looks like a plain name. */}
            <View style={{ flexShrink: 1 }}>
              <PlayerName teamId={teamId} playerId={r.player_id} name={r.full_name} style={{ fontFamily: font.semibold, fontSize: 16.5 }} testID={`name-${r.player_id}`} />
            </View>
            {r.verified && <VerifiedBadge />}
            {isMe ? <T style={{ color: c.muted }}>(You)</T> : null}
          </View>
          <T style={{ color: c.muted, fontSize: 14, marginTop: 2 }} testID="player-what">
            <T style={{ color: c.ink, fontFamily: font.medium, fontSize: 14 }}>{what}</T>
            {number ? <T style={{ color: c.muted, fontSize: 14, fontVariant: ["tabular-nums"] }}>{`  |  ${number}`}</T> : null}
          </T>
          {lastSeen ? <T testID="last-seen" style={{ color: c.muted, fontSize: 14 }}>{lastSeenText(lastSeen)}</T> : null}
          {chips && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {r.whatsapp_ok === false && <Chip tone="red">Not on WhatsApp</Chip>}
              {holdsToPass && <Chip tone="gold">Holds {formatRupees(passOn)} team money to pass on</Chip>}
              {leaving && (
                <Chip tone="red">
                  Asked to delete account{leaving.owes_paise > 0 ? `, owes ${formatRupees(leaving.owes_paise)}` : leaving.holds_paise > 0 ? `, holds ${formatRupees(leaving.holds_paise)}` : ""}
                </Chip>
              )}
              {notReceived > 0 && <Chip tone="red">{notReceived} payment{notReceived === 1 ? "" : "s"} not received</Chip>}
            </View>
          )}
          {captain && !isMe && invite && (
            <View style={{ flexDirection: "row", marginTop: 8 }}>
              <SmallButton title="Invite" icon={<WhatsAppIcon size={16} color={c.ink} />} onPress={() => Linking.openURL(invite)} testID="invite"
                accessibilityLabel={`Invite on WhatsApp: ${r.full_name}`} />
            </View>
          )}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {r.pay_grade ? <GradeBadge grade={r.pay_grade} size={34} />
            : <T style={{ color: c.muted, fontSize: 14 }} accessibilityLabel="New, no history yet">New</T>}
          {!isMe && <PlayerMenu name={r.full_name} items={items} />}
        </View>
      </View>
      {captain && !isMe && leaving && leaving.owes_paise > 0 && (
        <WriteOff teamId={teamId} player={r} owes={leaving.owes_paise} cover={cover} me={me} act={act} giveUpOpen={giveUpOpen} />
      )}
    </View>
  );
}

/**
 * A player who asked to delete his account but still owes: the captain writes it off (Forgive or
 * Give up) and chooses who covers it (the website's write-off form on the team profile).
 */
function WriteOff({ teamId, player, owes, cover, me, act, giveUpOpen }: {
  teamId: string; player: RosterRow; owes: number; cover: { player_id: string; full_name: string }[]; me: string | null; giveUpOpen: boolean;
  act: (p: Promise<A.Result>) => Promise<A.Result>;
}) {
  const c = useColors();
  // With "Captains can give up on dues" off (W29), only Forgive: no choice to make.
  const [kind, setKind] = useState<"forgive" | "give_up" | "">(giveUpOpen ? "" : "forgive");
  const [who, setWho] = useState("team");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const option = (k: "forgive" | "give_up", title: string, hint: string) => (
    <Press key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: kind === k }} testID={`writeoff-${k}`}
      style={{ flexDirection: "row", gap: 10, borderRadius: 16, borderWidth: 1, borderColor: kind === k ? c.pitch : c.line, backgroundColor: kind === k ? c.turf : c.card, padding: 12 }}>
      <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: kind === k ? c.pitch : c.line, alignItems: "center", justifyContent: "center" }}>
        {kind === k ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.pitch }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: font.bold, fontSize: 14 }}>{title}</T>
        <T style={{ color: c.muted, fontSize: 12 }}>{hint}</T>
      </View>
    </Press>
  );
  const submit = () => Alert.alert("Write off", "Can't be undone.", [
    { text: "Cancel", style: "cancel" },
    { text: "Write off", style: "destructive", onPress: async () => {
      setError(null);
      const r = await act(A.writeOffDues({ teamId, playerId: player.player_id, kind, reason, cover: who }));
      if (r.error) return setError(r.error);
      Alert.alert("Written off. Their account is now deleted.");
    } },
  ]);
  return (
    <View style={{ paddingLeft: 56, gap: 10 }} testID="write-off">
      <T style={{ color: c.muted, fontSize: 12 }}>
        Their account is deleted once they pay. If they won't, you can write off the {formatRupees(owes)}, and choose who covers it.
      </T>
      {!giveUpOpen ? (
        <T style={{ color: c.muted, fontSize: 12 }} testID="writeoff-forgive-only">The team lets them off (Forgive). It doesn&apos;t count against their Form.</T>
      ) : (
      <View accessibilityRole="radiogroup" accessibilityLabel="Forgive or give up?" style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <T style={{ fontFamily: font.semibold, fontSize: 12 }}>Forgive or give up?</T>
          <InfoTip id="writeOff" label="Forgive and Give up" />
        </View>
        {option("forgive", "Forgive", "The team lets them off. Doesn't count against their Form.")}
        {option("give_up", "Give up", "They won't pay. Counts as unpaid on their Form, and their number can't rejoin CricSplit for 6 months unless they settle it.")}
      </View>
      )}
      <View style={{ gap: 6 }}>
        <T style={{ fontFamily: font.semibold, fontSize: 12 }}>Who covers the {formatRupees(owes)}?</T>
        <Select label={`Who covers the ${formatRupees(owes)}?`} value={who} onChange={setWho} testID="writeoff-cover"
          options={[{ value: "team", label: "Share with the team" }, ...cover.map((o) => ({ value: `player:${o.player_id}`, label: o.player_id === me ? `${o.full_name} (me)` : o.full_name }))]} />
        <T style={{ color: c.muted, fontSize: 12 }}>
          "Share with the team" splits it equally among everyone else who played. It's added to their dues as a separate cost on the match, and doesn't affect anyone's Form.
        </T>
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <TextInput value={reason} onChangeText={setReason} maxLength={200} placeholder="Reason, e.g. left the company" placeholderTextColor={c.muted}
          accessibilityLabel="Reason for writing off" testID="writeoff-reason"
          style={{ flex: 1, minHeight: 48, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 16, paddingHorizontal: 14, fontSize: 15, fontFamily: font.medium, color: c.ink }} />
        <SmallButton title="Write off" onPress={submit} testID="writeoff-send" />
      </View>
      {error ? <T style={{ color: c.owe, fontSize: 12 }}>{error}</T> : null}
    </View>
  );
}

function Rename({ teamId, current }: { teamId: string; current: string }) {
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  return (
    <View style={{ gap: 12 }}>
      <Field label="Team name" value={name} onChangeText={(t) => { setName(t); setMsg(null); }} maxLength={LIMITS.teamName} testID="rename" />
      <ErrorText>{msg?.error}</ErrorText>
      {msg?.ok && <Note tone="green" role="status">Saved.</Note>}
      <Button title="Save" busyTitle="Saving…" busy={busy} disabled={name.trim() === current} testID="rename-save" onPress={async () => {
        setBusy(true);
        const r = await A.renameTeam(teamId, name);
        setBusy(false);
        setMsg(r);
        if (r.ok) void refreshTeam(teamId, keys.squad(teamId));
      }} />
    </View>
  );
}

/** Close, reopen or delete the team (TeamLifecyclePanel on the website). */
function Lifecycle({ teamId, teamName, life, act }: {
  teamId: string; teamName: string;
  life: { finalized: number; drafts: number; payments: number; transfers: number; unsettled: number; in_review: number; closed_at: string | null };
  act: (p: Promise<A.Result>) => Promise<A.Result>;
}) {
  const c = useColors();
  const closed = !!life.closed_at;
  const canDelete = life.finalized === 0 && life.payments === 0 && life.transfers === 0;
  const blockers = closeBlockers(life);
  return (
    <>
      <SectionTitle>{closed ? "Closed team" : canDelete ? "Delete team" : "Close team"}</SectionTitle>
      <Card style={{ padding: 16, gap: 12 }}>
        {closed ? (
          <>
            <T style={{ color: c.muted, fontSize: 15 }}>{teamName} is closed. Reopen it to add matches and players again.</T>
            <ConfirmButton title="Reopen team" confirmLabel="Reopen" primary question="You can add matches and players again." run={() => act(A.reopenTeam(teamId))} testID="reopen-team" />
          </>
        ) : canDelete ? (
          <>
            <T style={{ color: c.muted, fontSize: 15 }}>
              No matches have been finalized and no money has moved, so you can delete {teamName} completely. Players are removed from it and draft
              matches are deleted.
            </T>
            <ConfirmButton title="Delete team" confirmLabel="Delete for good" danger question="This can't be undone." testID="delete-team"
              run={async () => {
                const r = await act(A.deleteTeam(teamId));
                if (r.ok) router.replace("/teams");
                return r;
              }} />
          </>
        ) : (
          <>
            <T style={{ color: c.muted, fontSize: 15 }}>
              {teamName} has match and payment history, so it can't be deleted: everyone's Form depends on it. Once everyone is settled you can close it.
              It moves to Closed teams, history stays, and no new matches can be added.
            </T>
            {blockers.length > 0 ? (
              <View style={{ backgroundColor: c.wash, borderRadius: 16, padding: 12, gap: 4 }}>
                <T style={{ color: c.ink, fontFamily: font.semibold }}>Before you can close it:</T>
                {blockers.map((b) => <T key={b} style={{ color: c.muted, fontSize: 15 }}>• {b}</T>)}
              </View>
            ) : (
              <ConfirmButton title="Close team" confirmLabel="Close team" question="You can reopen it later."
                run={() => act(A.closeTeam(teamId))} />
            )}
          </>
        )}
      </Card>
    </>
  );
}

/** "N payments not received" shows only while the player still owes the team (owner, 17 Dec 2026, option B; website too). */
function stillOwes(dues: { player_id: string; net_paise: number }[] | null | undefined, id: string) {
  return (dues ?? []).some((x) => x.player_id === id && x.net_paise > 0);
}
