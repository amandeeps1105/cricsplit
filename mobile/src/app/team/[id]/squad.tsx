import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { maskPhone, shortDate } from "@shared/format";
import { GRADE_LABELS, type Grade } from "@shared/money/payScore";
import { formatRupees } from "@shared/money/split";
import { PLAYER_TYPES } from "@shared/profile";
import { inviteText, waLink } from "@shared/share";
import { closeBlockers } from "@shared/teams";
import { Button, ErrorText, Field, Hint } from "@/components/ui";
import {
  Avatar, Chip, ConfirmButton, EmptyState, Icon, ListCard, Loading, NoteBox, RefreshScreen, Row, SectionTitle, SmallButton, SwitchRow,
  TeamBadge, TopBar,
} from "@/components/kit";
import * as A from "@/lib/actions";
import { CONFIG } from "@/lib/config";
import { loadSquad, type DeletionRequest, type RosterRow } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** The team profile and squad (src/app/teams/[id]/players/page.tsx). Every action is checked again by the database. */
export default function Squad() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.squad(id), queryFn: () => loadSquad(id) });
  const [showFormer, setShowFormer] = useState(false);
  if (q.data === null) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar back title="Team profile" />
        <View style={{ padding: 16 }}><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></View>
      </View>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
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
    <RefreshScreen testID="squad-screen" onRefresh={() => q.refetch()} header={<TopBar back eyebrow="Team profile" title={team.name} />}>
      <View style={{ alignItems: "center", gap: 6 }}>
        <TeamBadge name={team.name} logoUrl={team.logo_url} size={84} />
        <Text style={{ color: c.muted, fontSize: 14 }}>
          {active.length} player{active.length === 1 ? "" : "s"}{unregistered > 0 ? `, ${unregistered} not registered yet` : ""}
        </Text>
      </View>

      {isNew && <NoteBox tone="gold">Your team is ready. Add your squad below, then pick a treasurer if someone else handles the money.</NoteBox>}

      {captain && team.treasurer_id && (
        <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 16, gap: 10, borderWidth: 1, borderColor: c.line }}>
          <Text style={{ color: c.muted, fontSize: 14 }}>{treasurerName ?? "Your treasurer"} collects the money. Prefer to do it yourself as captain & treasurer?</Text>
          <ConfirmButton title="I'll handle the money myself" confirmLabel="Yes, I'll do it" run={() => act(A.setTreasurer(id, null))}
            question={treasurerHolds > 0
              ? `${treasurerName?.split(" ")[0] ?? "They"} holds ${formatRupees(treasurerHolds)}; it stays with them until they hand it to you.`
              : "You'll collect and approve payments."} />
        </View>
      )}

      {captain && !team.closed_at && <AddPlayer teamId={id} />}

      <SectionTitle>Players</SectionTitle>
      <ListCard label="Players">
        {active.map((r, i) => (
          <PlayerRow key={r.player_id} r={r} first={i === 0} teamId={id} me={d.myId} captain={captain} noTreasurer={!team.treasurer_id}
            held={held.get(r.player_id) ?? 0} passOn={toPassOn.get(r.player_id) ?? 0} treasurerHolds={treasurerHolds}
            treasurerName={treasurerName} notReceived={d.notReceived.get(r.player_id) ?? 0} leaving={d.leaving.get(r.player_id) ?? null}
            invite={captain && !r.verified && r.phone
              ? waLink(inviteText(CONFIG.site, { name: r.full_name, teamName: team.name, captainName }), r.phone.replace(/\D/g, "")) : null}
            act={act} />
        ))}
      </ListCard>

      {d.former.length > 0 && (
        <>
          <Pressable onPress={() => setShowFormer((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showFormer }}
            style={{ marginTop: 10, minHeight: 52, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 17 }}>Former players <Text style={{ color: c.muted }}>({d.former.length})</Text></Text>
            <Icon name={showFormer ? "chevron-up" : "chevron-down"} size={18} color={c.muted} />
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
    </RefreshScreen>
  );
}

function AddPlayer({ teamId }: { teamId: string }) {
  const c = useColors();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 16, gap: 12, borderWidth: 1, borderColor: c.line }} testID="add-player">
      <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 18 }}>Add a player</Text>
      <Field label="Name" value={name} onChangeText={(t) => { setName(t); setDone(false); }} maxLength={80} testID="add-name" />
      <Field label="Mobile number" value={phone} onChangeText={(t) => { setPhone(t); setDone(false); }} keyboardType="phone-pad" testID="add-phone" />
      <Hint>New to CricSplit? They show as “Not registered yet” until they log in with this number. Send them the invite from their row below.</Hint>
      <ErrorText>{error}</ErrorText>
      {done && <Text style={{ color: c.pitch, backgroundColor: c.turf, padding: 12, borderRadius: 16, overflow: "hidden", fontFamily: font.medium }}>Player added.</Text>}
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
    </View>
  );
}

function PlayerRow({ r, first, teamId, me, captain, invite, notReceived, noTreasurer, held, passOn, treasurerHolds, treasurerName, leaving, act }: {
  r: RosterRow; first: boolean; teamId: string; me: string | null; captain: boolean; invite: string | null; notReceived: number;
  noTreasurer: boolean; held: number; passOn: number; treasurerHolds: number; treasurerName: string | null;
  leaving: DeletionRequest | null; act: (p: Promise<A.Result>) => Promise<A.Result>;
}) {
  const c = useColors();
  const isMe = r.player_id === me;
  return (
    <Row first={first} chevron={false} testID={`player-${r.player_id}`} left={<Avatar name={r.full_name} src={r.avatar_url} size={40} />}
      title={<Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 16 }}>{r.full_name}{isMe ? <Text style={{ color: c.muted, fontFamily: font.regular }}> (you)</Text> : null}</Text>}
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
          {r.phone && captain ? <Text style={{ color: c.muted, fontSize: 12, alignSelf: "center" }}>{maskPhone(r.phone)}</Text> : null}
        </View>
      }>
      {captain && !isMe && leaving && leaving.owes_paise > 0 && (
        <View style={{ paddingLeft: 52, gap: 6 }}>
          <Text style={{ color: c.muted, fontSize: 13 }}>
            Their account is deleted once they pay. If they won't, you can write off the {formatRupees(leaving.owes_paise)} on the website.
          </Text>
          <SmallButton title="Write off on the website" onPress={() => openSite(`/teams/${teamId}/players`)} />
        </View>
      )}
      {captain && !isMe && (
        <View style={{ paddingLeft: 52, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {invite && <SmallButton primary title="Invite on WhatsApp" onPress={() => Linking.openURL(invite)} testID="invite" />}
          {r.role === "treasurer" ? (
            <ConfirmButton title="Remove as treasurer" confirmLabel="Remove" run={() => act(A.setTreasurer(teamId, null))}
              question={held > 0
                ? `They hold ${formatRupees(held)} of team money. It stays with them until they hand it over or pay players back.`
                : "You'll collect the money yourself."} testID="remove-treasurer" />
          ) : treasurerHolds > 0 ? (
            <ConfirmButton title="Make treasurer" confirmLabel="Make treasurer" primary run={() => act(A.setTreasurer(teamId, r.player_id))}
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
  const c = useColors();
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 14, gap: 10, borderWidth: 1, borderColor: c.line }}>
      <Field label="Team name" value={name} onChangeText={(t) => { setName(t); setMsg(null); }} maxLength={60} testID="rename" />
      <ErrorText>{msg?.error}</ErrorText>
      {msg?.ok && <Text style={{ color: c.pitch, fontFamily: font.medium }}>Saved.</Text>}
      <SmallButton title="Save" busy={busy} disabled={name.trim() === current} onPress={async () => {
        setBusy(true);
        const r = await A.renameTeam(teamId, name);
        setBusy(false);
        setMsg(r);
        if (r.ok) await refreshTeam(teamId);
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
      <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 16, gap: 10, borderWidth: 1, borderColor: c.line }}>
        {closed ? (
          <>
            <Text style={{ color: c.muted, fontSize: 14 }}>{teamName} is closed. Reopen it to add matches and players again.</Text>
            <ConfirmButton title="Reopen team" confirmLabel="Reopen" primary question="You can add matches and players again." run={() => act(A.reopenTeam(teamId))} testID="reopen-team" />
          </>
        ) : canDelete ? (
          <>
            <Text style={{ color: c.muted, fontSize: 14 }}>
              No matches have been finalized and no money has moved, so you can delete {teamName} completely. Players are removed from it and draft
              matches are deleted.
            </Text>
            <ConfirmButton title="Delete team" confirmLabel="Delete for good" danger question="This can't be undone." testID="delete-team"
              run={async () => {
                const r = await act(A.deleteTeam(teamId));
                if (r.ok) router.replace("/teams");
                return r;
              }} />
          </>
        ) : (
          <>
            <Text style={{ color: c.muted, fontSize: 14 }}>
              {teamName} has match and payment history, so it can't be deleted: everyone's Form depends on it. Once everyone is settled you can close it.
              It moves to Closed teams, history stays, and no new matches can be added.
            </Text>
            {blockers.length > 0 ? (
              <View style={{ backgroundColor: c.wash, borderRadius: 16, padding: 12, gap: 4 }}>
                <Text style={{ color: c.ink, fontFamily: font.semibold }}>Before you can close it:</Text>
                {blockers.map((b) => <Text key={b} style={{ color: c.muted, fontSize: 14 }}>• {b}</Text>)}
              </View>
            ) : (
              <ConfirmButton title="Close team" confirmLabel="Close team" question="You can reopen it later."
                run={() => act(A.closeTeam(teamId))} />
            )}
          </>
        )}
      </View>
    </>
  );
}
