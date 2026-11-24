import { useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, Text, TextInput, View } from "react-native";
import { maskPhone, shortDate } from "@shared/format";
import { GRADE_LABELS, type Grade } from "@shared/money/payScore";
import { formatRupees } from "@shared/money/split";
import { PLAYER_TYPES } from "@shared/profile";
import { inviteText, waLink } from "@shared/share";
import { closeBlockers } from "@shared/teams";
import { HeaderBell } from "@/components/HeaderBell";
import { ChevronDownIcon, WhatsAppIcon } from "@/components/icons";
import {
  Avatar, Body, Button, Card, Chip, ConfirmButton, EmptyState, ErrorText, Field, Hint, ListCard, Loading, Note, PavilionScreen, HeroHeader, Row,
  Select, SectionTitle, SmallButton, SwitchRow, T, TeamBadge,
} from "@/components/pavilion";
import * as A from "@/lib/actions";
import { CONFIG } from "@/lib/config";
import { loadSquad, type DeletionRequest, type RosterRow } from "@/lib/data";
import { keys, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";
import { InfoTip } from "@/components/InfoTip";

/** The team profile and squad (src/app/teams/[id]/players/page.tsx). Every action is checked again by the database. */
export default function Squad() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.squad(id), queryFn: () => loadSquad(id) });
  useScreenTiming("/app/team/[id]/squad", !!q.data);
  const [showFormer, setShowFormer] = useState(false);
  if (q.data === null) {
    return (
      <PavilionScreen tabBar={false}>
        <HeroHeader back title="Team profile" tall={false} />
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
    if (r.ok) await refreshTeam(id);
    return r;
  };
  const held = new Map(d.dues.map((x) => [x.player_id, x.held_paise]));
  // Team money someone holds beyond what the team owes them: theirs to pass on.
  const toPassOn = new Map(d.dues.map((x) => [x.player_id, Math.min(x.held_paise, Math.max(0, x.net_paise))]));
  const treasurerName = d.roster.find((r) => r.player_id === team.treasurer_id)?.full_name ?? null;
  const treasurerHolds = team.treasurer_id ? (held.get(team.treasurer_id) ?? 0) : 0;
  const captainName = d.roster.find((r) => r.player_id === team.captain_id)?.full_name ?? null;
  const active = d.roster.filter((r) => r.member_status === "active");
  const unregistered = active.filter((r) => !r.verified).length;

  return (
    <PavilionScreen testID="squad-screen" onRefresh={() => q.refetch()} tabBar="teams">
      <HeroHeader back eyebrow="Team profile" title={team.name} tall={false} bell={<HeaderBell />} />
      <Body>
      <View style={{ gap: 14 }}>
      <View style={{ alignItems: "center", gap: 10 }}>
        <TeamLogo teamId={id} name={team.name} logoUrl={team.logo_url} canEdit={captain} />
        <T style={{ color: c.muted, fontSize: 14 }}>
          {active.length} player{active.length === 1 ? "" : "s"}{unregistered > 0 ? `, ${unregistered} not registered yet` : ""}
        </T>
      </View>

      {isNew && <Note>Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.</Note>}

      {captain && team.treasurer_id && (
        <Card style={{ padding: 16, gap: 12 }}>
          <T style={{ color: c.muted, fontSize: 14 }}>{treasurerName ?? "Your treasurer"} collects the money. Prefer to do it yourself as captain & treasurer?</T>
          <ConfirmButton title="I'll handle the money myself" confirmLabel="Yes, I'll do it" run={() => act(A.setTreasurer(id, null))}
            question={treasurerHolds > 0
              ? `${treasurerName?.split(" ")[0] ?? "They"} holds ${formatRupees(treasurerHolds)}; it stays with them until they hand it to you.`
              : "You'll collect and approve payments."} />
        </Card>
      )}

      {captain && !team.closed_at && <AddPlayer teamId={id} />}
      </View>

      <SectionTitle>Players</SectionTitle>
      <ListCard label="Players">
        {active.map((r, i) => (
          <PlayerRow key={r.player_id} r={r} first={i === 0} teamId={id} me={d.myId} captain={captain} noTreasurer={!team.treasurer_id}
            held={held.get(r.player_id) ?? 0} passOn={toPassOn.get(r.player_id) ?? 0} treasurerHolds={treasurerHolds}
            treasurerName={treasurerName} notReceived={d.notReceived.get(r.player_id) ?? 0} leaving={d.leaving.get(r.player_id) ?? null}
            cover={d.coverOptions.get(r.player_id) ?? []}
            invite={captain && !r.verified && r.phone
              ? waLink(inviteText(CONFIG.site, { name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null}
            act={act} />
        ))}
      </ListCard>

      {d.former.length > 0 && (
        <>
          <Pressable onPress={() => setShowFormer((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showFormer }}
            style={{ marginTop: 12, marginBottom: showFormer ? 10 : 0, minHeight: 56, borderRadius: 24, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 17 }}>Former players <Text style={{ color: c.muted, fontFamily: font.regular }}>({d.former.length})</Text></Text>
            <View style={{ transform: [{ rotate: showFormer ? "180deg" : "0deg" }] }}><ChevronDownIcon size={18} color={c.muted} /></View>
          </Pressable>
          {showFormer && (
            <ListCard label="Former players">
              {d.former.map((f, i) => (
                <Row key={f.player_id} first={i === 0} left={<Avatar name={f.full_name} size={34} />}
                  title={f.deleted ? "Former player (account deleted)" : f.full_name}
                  subtitle={`${f.left_at ? `Left ${shortDate(f.left_at.slice(0, 10))}. ` : ""}Played ${f.matches} match${f.matches === 1 ? "" : "es"}.`}
                  right={f.owes_paise > 0 ? <Chip tone="red">Owes {formatRupees(f.owes_paise)}</Chip>
                    : f.owed_paise > 0 ? <Chip tone="gold">Team owes {formatRupees(f.owed_paise)}</Chip> : <Chip>Settled</Chip>} />
              ))}
            </ListCard>
          )}
        </>
      )}

      {manager && (
        <>
          <SectionTitle>WhatsApp reminders</SectionTitle>
          <ListCard>
            <SwitchRow title="Remind players who owe" testID="auto-reminders" value={team.auto_reminders !== false}
              hint={team.auto_reminders === false
                ? "Off. Use Remind unpaid on a match to remind them yourself."
                : "On. CricSplit sends a WhatsApp reminder 2 and 5 days after a match, then weekly up to 3 more, around 11 am."}
              onChange={async (on) => {
                const r = await act(A.setAutoReminders(id, on));
                if (r.error) Alert.alert("Couldn't change it", r.error);
              }} />
          </ListCard>
        </>
      )}

      {captain && (
        <>
          <SectionTitle>Team name</SectionTitle>
          <Rename teamId={id} current={team.name} />
          {d.life && <Lifecycle teamId={id} teamName={team.name} life={d.life} act={act} />}
        </>
      )}
      </Body>
    </PavilionScreen>
  );
}

/** The team's logo, with Add / Change / Remove for the captain (TeamLogo.tsx on the website). */
function TeamLogo({ teamId, name, logoUrl, canEdit }: { teamId: string; name: string; logoUrl: string | null; canEdit: boolean }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(p: Promise<A.Result>) {
    setBusy(true);
    setError(null);
    const r = await p;
    setBusy(false);
    if (r.error) setError(r.error);
    else await refreshTeam(teamId);
  }
  async function pick() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (!res.canceled && res.assets[0]) await run(A.uploadTeamLogo(teamId, res.assets[0].uri, logoUrl));
  }
  return (
    <View style={{ alignItems: "center", gap: 12 }}>
      <View style={{ opacity: busy ? 0.5 : 1 }}><TeamBadge name={name} logoUrl={logoUrl} size={96} /></View>
      {canEdit && (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <SmallButton primary title={busy ? "Uploading…" : logoUrl ? "Change logo" : "Add team logo"} disabled={busy} onPress={pick} testID="team-logo" />
            {logoUrl && !busy && (
              <Pressable onPress={() => void run(A.removeTeamLogo(teamId, logoUrl))} accessibilityRole="button" hitSlop={8}>
                <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>Remove</Text>
              </Pressable>
            )}
          </View>
          <T style={{ color: c.muted, fontSize: 12 }}>Square images look best. Everyone can see the logo.</T>
          {error ? <T style={{ color: c.owe, fontSize: 12 }}>{error}</T> : null}
        </>
      )}
    </View>
  );
}

function AddPlayer({ teamId }: { teamId: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <Card style={{ padding: 18, gap: 12 }} testID="add-player">
      <T style={{ fontFamily: font.semibold, fontSize: 19, textTransform: "capitalize" }}>Add a player</T>
      <Field label="Name" placeholderOnly value={name} onChangeText={(t) => { setName(t); setDone(false); }} maxLength={80} testID="add-name" />
      <Field label="Mobile number" placeholderOnly value={phone} onChangeText={(t) => { setPhone(t); setDone(false); }} keyboardType="phone-pad" testID="add-phone" />
      <Hint>New to CricSplit? They show as “Not registered yet” until they log in with this number. Send them the invite from their row below.</Hint>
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
        await refreshTeam(teamId);
      }} />
    </Card>
  );
}

function PlayerRow({ r, first, teamId, me, captain, invite, notReceived, noTreasurer, held, passOn, treasurerHolds, treasurerName, leaving, act, cover }: {
  r: RosterRow; first: boolean; teamId: string; me: string | null; captain: boolean; invite: string | null; notReceived: number;
  noTreasurer: boolean; held: number; passOn: number; treasurerHolds: number; treasurerName: string | null;
  leaving: DeletionRequest | null; act: (p: Promise<A.Result>) => Promise<A.Result>;
  /** Who can cover a write-off of this player's dues. */
  cover: { player_id: string; full_name: string }[];
}) {
  const c = useColors();
  const isMe = r.player_id === me;
  return (
    <Row first={first} chevron={false} testID={`player-${r.player_id}`} left={<Avatar name={r.full_name} src={r.avatar_url} size={40} />}
      title={<T style={{ fontFamily: font.semibold, fontSize: 16.5 }}>{r.full_name}{isMe ? <T style={{ color: c.muted, fontFamily: font.regular }}> (you)</T> : null}</T>}
      subtitle={
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
          {r.role === "captain" && <Chip tone="gold">{noTreasurer ? "Captain & Treasurer" : "Captain"}</Chip>}
          {r.role === "treasurer" && <Chip tone="gold">Treasurer</Chip>}
          {r.verified ? <Chip tone="green">Registered</Chip> : <Chip tone="red">Not registered yet</Chip>}
          {PLAYER_TYPES.filter((t) => r.player_types?.includes(t.value)).map((t) => <Chip key={t.value}>{t.label}</Chip>)}
          {r.pay_grade ? <Chip tone="green">Form {r.pay_grade}, {GRADE_LABELS[r.pay_grade as Grade]}</Chip> : <Chip>New, no history yet</Chip>}
          {passOn > 0 && r.role !== "treasurer" && !(r.role === "captain" && noTreasurer) && (
            <Chip tone="gold">Holds {formatRupees(passOn)} team money to pass on</Chip>
          )}
          {leaving && (
            <Chip tone="red">
              Asked to delete account{leaving.owes_paise > 0 ? `, owes ${formatRupees(leaving.owes_paise)}` : leaving.holds_paise > 0 ? `, holds ${formatRupees(leaving.holds_paise)}` : ""}
            </Chip>
          )}
          {notReceived > 0 && <Chip tone="red">{notReceived} payment{notReceived === 1 ? "" : "s"} not received</Chip>}
          {r.phone && captain ? <T style={{ color: c.muted, fontSize: 12, alignSelf: "center" }}>{maskPhone(r.phone)}</T> : null}
        </View>
      }>
      {captain && !isMe && leaving && leaving.owes_paise > 0 && (
        <WriteOff teamId={teamId} player={r} owes={leaving.owes_paise} cover={cover} me={me} act={act} />
      )}
      {captain && !isMe && (
        <View style={{ paddingLeft: 52, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {invite && <SmallButton whatsapp title="Invite on WhatsApp" icon={<WhatsAppIcon size={16} color="#fff" />} onPress={() => Linking.openURL(invite)} testID="invite" />}
          {r.role === "treasurer" ? (
            <ConfirmButton title="Remove as treasurer" confirmLabel="Remove" run={() => act(A.setTreasurer(teamId, null))}
              question={held > 0
                ? `They hold ${formatRupees(held)} of team money. It stays with them until they hand it over or pay players back.`
                : "You'll collect the money yourself."} testID="remove-treasurer" />
          ) : treasurerHolds > 0 ? (
            <ConfirmButton title="Make treasurer" confirmLabel="Make treasurer" run={() => act(A.setTreasurer(teamId, r.player_id))}
              question={`${treasurerName?.split(" ")[0] ?? "The current treasurer"} keeps the ${formatRupees(treasurerHolds)} they hold until they hand it over.`}
              testID="make-treasurer" />
          ) : (
            <MakeTreasurer onPress={() => act(A.setTreasurer(teamId, r.player_id))} />
          )}
          {r.verified && (
            <ConfirmButton title="Make captain" confirmLabel="Hand over" question="You'll stop being captain."
              run={async () => {
                const res = await act(A.transferCaptaincy(teamId, r.player_id));
                if (res.ok) router.replace(`/team/${teamId}`);
                return res;
              }} />
          )}
          <ConfirmButton title="Remove from team" confirmLabel="Remove" danger question="Their history and dues stay."
            run={() => act(A.removePlayer(teamId, r.player_id))} />
        </View>
      )}
    </Row>
  );
}

/**
 * A player who asked to delete his account but still owes: the captain writes it off (Forgive or
 * Give up) and chooses who covers it (the website's write-off form on the team profile).
 */
function WriteOff({ teamId, player, owes, cover, me, act }: {
  teamId: string; player: RosterRow; owes: number; cover: { player_id: string; full_name: string }[]; me: string | null;
  act: (p: Promise<A.Result>) => Promise<A.Result>;
}) {
  const c = useColors();
  const [kind, setKind] = useState<"forgive" | "give_up" | "">("");
  const [who, setWho] = useState("team");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const option = (k: "forgive" | "give_up", title: string, hint: string) => (
    <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: kind === k }} testID={`writeoff-${k}`}
      style={{ flexDirection: "row", gap: 10, borderRadius: 16, borderWidth: 1, borderColor: kind === k ? c.pitch : c.line, backgroundColor: kind === k ? c.turf : c.card, padding: 12 }}>
      <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: kind === k ? c.pitch : c.line, alignItems: "center", justifyContent: "center" }}>
        {kind === k ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.pitch }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: font.bold, fontSize: 14 }}>{title}</T>
        <T style={{ color: c.muted, fontSize: 12 }}>{hint}</T>
      </View>
    </Pressable>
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
    <View style={{ paddingLeft: 52, gap: 10 }} testID="write-off">
      <T style={{ color: c.muted, fontSize: 12 }}>
        Their account is deleted once they pay. If they won't, you can write off the {formatRupees(owes)}, and choose who covers it.
      </T>
      <View accessibilityRole="radiogroup" accessibilityLabel="Forgive or give up?" style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <T style={{ fontFamily: font.semibold, fontSize: 12 }}>Forgive or give up?</T>
          <InfoTip id="writeOff" label="Forgive and Give up" />
        </View>
        {option("forgive", "Forgive", "The team lets them off. Doesn't count against their Form.")}
        {option("give_up", "Give up", "They won't pay. Counts as unpaid on their Form, and their number can't rejoin CricSplit for 6 months unless they settle it.")}
      </View>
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

function MakeTreasurer({ onPress }: { onPress: () => Promise<A.Result> }) {
  const [busy, setBusy] = useState(false);
  return (
    <SmallButton title="Make treasurer" busy={busy} testID="make-treasurer" onPress={async () => {
      setBusy(true);
      const r = await onPress();
      setBusy(false);
      if (r.error) Alert.alert("Couldn't do that", r.error);
    }} />
  );
}

function Rename({ teamId, current }: { teamId: string; current: string }) {
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <Field label="Team name" value={name} onChangeText={(t) => { setName(t); setMsg(null); }} maxLength={60} testID="rename" />
      <ErrorText>{msg?.error}</ErrorText>
      {msg?.ok && <Note tone="green" role="status">Saved.</Note>}
      <SmallButton title="Save" busy={busy} disabled={name.trim() === current} onPress={async () => {
        setBusy(true);
        const r = await A.renameTeam(teamId, name);
        setBusy(false);
        setMsg(r);
        if (r.ok) await refreshTeam(teamId);
      }} />
    </Card>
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
            <T style={{ color: c.muted, fontSize: 14 }}>{teamName} is closed. Reopen it to add matches and players again.</T>
            <ConfirmButton title="Reopen team" confirmLabel="Reopen" primary question="You can add matches and players again." run={() => act(A.reopenTeam(teamId))} testID="reopen-team" />
          </>
        ) : canDelete ? (
          <>
            <T style={{ color: c.muted, fontSize: 14 }}>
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
            <T style={{ color: c.muted, fontSize: 14 }}>
              {teamName} has match and payment history, so it can't be deleted: everyone's Form depends on it. Once everyone is settled you can close it.
              It moves to Closed teams, history stays, and no new matches can be added.
            </T>
            {blockers.length > 0 ? (
              <View style={{ backgroundColor: c.wash, borderRadius: 16, padding: 12, gap: 4 }}>
                <T style={{ color: c.ink, fontFamily: font.semibold }}>Before you can close it:</T>
                {blockers.map((b) => <T key={b} style={{ color: c.muted, fontSize: 14 }}>• {b}</T>)}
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
