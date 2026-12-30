import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { shortDateTime } from "@shared/format";
import { HEARD, playersLimitText, TEAM_REQUEST_LIMITS, type TeamStart } from "@shared/team-requests";
import { HINTS, LIMITS } from "@shared/text-rules";
import { PhotoPage } from "@/components/ground";
import { Button, Card, ErrorText, Field, Hint, Loading, PavilionScreen, Select, T } from "@/components/pavilion";
import { askToStartTeam, createTeam } from "@/lib/actions";
import { loadNewTeam } from "@/lib/data";
import { success } from "@/lib/haptics";
import { keys, queryClient } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/**
 * Start a team (website src/app/teams/new/page.tsx): you'll be the captain. While new teams start by request (W30), where his
 * request stands or the form to send one; "You already run a team" (W29). The database checks everything again.
 */
export default function NewTeam() {
  const q = useQuery({ queryKey: ["newTeam"], queryFn: loadNewTeam });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const { access, start, maxPlayers } = q.data;
  const asks = !access.canCreateTeam && access.canAskForTeam && !!start;
  return (
    <PavilionScreen flush tabBar={false} testID="new-team-screen" skyHeight={0}>
      <PhotoPage photo={asks ? "aerial-short" : "aerial"} back backTo="/teams" title="Start a Team">
        {access.canCreateTeam ? <CreateForm start={start} />
          : asks ? <RequestTeam start={start} maxPlayers={maxPlayers} onSent={() => void q.refetch()} />
          : <Paused blocked={access.teamsBlocked} runsTeam={access.runsTeam} />}
      </PhotoPage>
    </PavilionScreen>
  );
}

function CreateForm({ start }: { start: TeamStart | null }) {
  const [name, setName] = useState(start?.state === "approved" ? start.team_name ?? "" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function create() {
    setBusy(true);
    setError(null);
    const r = await createTeam(name);
    if ("error" in r) {
      setBusy(false);
      return setError(r.error);
    }
    success();
    await Promise.all([queryClient.invalidateQueries({ queryKey: keys.teams }), queryClient.invalidateQueries({ queryKey: keys.home })]);
    router.replace(`/team/${r.teamId}/squad?new=1`);
  }
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 6 }}>
        <Field label="Team name" value={name} onChangeText={setName} placeholder="Office XI" maxLength={LIMITS.teamName} autoFocus testID="team-name" />
        <Hint>{HINTS.teamName}</Hint>
        <Hint style={{ marginTop: 4 }}>{`${start?.state === "approved" ? "Your request was approved. " : ""}You'll be the captain. Next, you'll add your squad by mobile number.`}</Hint>
      </View>
      <ErrorText>{error}</ErrorText>
      <Button title="Create team" busyTitle="Creating…" busy={busy} disabled={!name.trim()} onPress={create} testID="create-team" />
    </View>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <Card style={{ paddingHorizontal: 24, paddingVertical: 34, alignItems: "center", gap: 6 }}>
      <T style={{ fontFamily: font.semibold, fontSize: 18, textAlign: "center" }}>{title}</T>
      <T style={{ color: c.muted, fontSize: 15, textAlign: "center" }}>{children}</T>
    </Card>
  );
}

const Back = () => <View style={{ marginTop: 16 }}><Button variant="ghost" title="Back" onPress={() => router.back()} /></View>;

/** Shown instead of the form (website `PausedNotice`, what="team"). */
function Paused({ blocked, runsTeam }: { blocked: boolean; runsTeam: boolean }) {
  return (
    <View testID="new-team-paused">
      {blocked ? <Notice title="You can't start new teams">The admin has turned this off for your account. Your teams and matches work as before.</Notice>
        : runsTeam ? <Notice title="You already run a team">For now, one person can be captain or treasurer of only one open team. You can still play in as many teams as you like.</Notice>
        : <Notice title="New teams are paused for now">CricSplit is being tested with one team before it opens to everyone. Starting a team opens soon.</Notice>}
      <Back />
    </View>
  );
}

/** New teams start by request for now (owner, W30; website `RequestTeam`): where his request stands, or the form to send one. */
function RequestTeam({ start, maxPlayers, onSent }: { start: TeamStart; maxPlayers: number; onSent: () => void }) {
  const c = useColors();
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [players, setPlayers] = useState("");
  const [heard, setHeard] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bold = (t?: string) => <T style={{ fontFamily: font.semibold, color: c.ink, fontSize: 15 }}>{t}</T>;

  if (start.state === "pending") {
    return (
      <View testID="team-request-pending">
        <Notice title="Request sent">
          We&apos;ve got your request to start {bold(start.team_name)}{start.asked_at ? `, sent ${shortDateTime(start.asked_at)}` : ""}.{"\n"}
          We&apos;ll tell you here and on WhatsApp once we&apos;ve looked at it.
        </Notice>
        <Back />
      </View>
    );
  }
  if (start.state === "waitlisted") {
    return (
      <View testID="team-request-waitlisted">
        <Notice title="You're on our list">We&apos;re letting teams in a few at a time. We&apos;ll message you as soon as you can start {bold(start.team_name)}.</Notice>
        <Back />
      </View>
    );
  }
  async function send() {
    setBusy(true);
    setError(null);
    const r = await askToStartTeam({ name, city, players, heard });
    setBusy(false);
    if (r.error) return setError(r.error);
    success();
    onSent();
  }
  return (
    <View style={{ gap: 16 }} testID="team-request-form">
      {start.state === "declined" && <Notice title="Your last request wasn't approved">{bold(start.team_name)}: {start.reason}</Notice>}
      {start.problem ? (
        <>
          <Notice title="You can't send a request right now">{`${start.problem.replace(/\.$/, "")}.`}</Notice>
          <Back />
        </>
      ) : (
        <>
          <T style={{ color: c.muted, fontSize: 15 }}>We&apos;re letting teams in a few at a time. Tell us about yours, and we&apos;ll message you. You&apos;ll be the captain.</T>
          <View style={{ gap: 6 }}>
            <Field label="Team name" value={name} onChangeText={setName} placeholder="Office XI" maxLength={LIMITS.teamName} testID="request-name" />
            <Hint>{HINTS.teamName}</Hint>
          </View>
          <Field label="City" value={city} onChangeText={setCity} placeholder="New Delhi" maxLength={TEAM_REQUEST_LIMITS.city} textContentType="addressCity" testID="request-city" />
          <View style={{ gap: 6 }}>
            <Field label="Roughly how many players?" value={players} onChangeText={(t) => setPlayers(t.replace(/\D/g, "").slice(0, 3))} placeholder="15"
              keyboardType="number-pad" testID="request-players" />
            <Hint>{`${playersLimitText(maxPlayers)}.`}</Hint>
          </View>
          <View style={{ gap: 6 }}>
            <T style={{ fontFamily: font.semibold, fontSize: 15 }}>How did you hear about CricSplit?</T>
            <Select label="How did you hear about CricSplit?" placeholder="Choose one" value={heard} onChange={setHeard} testID="request-heard"
              options={HEARD.map((h) => ({ value: h.value, label: h.label }))} />
          </View>
          <ErrorText>{error}</ErrorText>
          <View style={{ paddingTop: 8, paddingBottom: 12 }}>
            <Button title="Send request" busyTitle="Sending…" busy={busy} onPress={send} testID="send-team-request" />
          </View>
        </>
      )}
    </View>
  );
}
