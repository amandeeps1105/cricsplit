import { useQuery } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { formatRupees, parseRupees } from "@shared/money/split";
import { startAmount } from "@shared/receipt";
import { collectorOf } from "@shared/teams";
import { isValidUtr } from "@shared/upi";
import { PlainHead } from "@/components/ground";
import { HowPills, UtrField } from "@/components/PayForm";
import { Body, Button, Card, EmptyState, ErrorText, Field, Hint, ListCard, Note, PavilionScreen, SectionTitle, Select, SlideSubmit, SmallButton, T, tickSeen } from "@/components/pavilion";
import { Press } from "@/components/Press";
import { ReadNote, SharedPicture } from "@/components/SharedPicture";
import { claimPayment } from "@/lib/actions";
import { loadPaymentsTab } from "@/lib/data";
import { useBackToSender } from "@/lib/back-to-sender";
import { success, thunk, warning } from "@/lib/haptics";
import { keys, refreshTeam } from "@/lib/query";
import { finishShared, handOver, leftSharedScreen, sendShared, useShared, type Shared } from "@/lib/shared-picture";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

type Picture = Extract<Shared, { status: "picture" }>;
type Who = "mine" | "player";

/**
 * Shared Screenshot (0.7.0, Android): a payment screenshot shared from a UPI app or WhatsApp. A player submits it for review
 * here; a captain or treasurer goes on to Record a Payment with it attached. Someone who can do both is asked first.
 * It never approves anything, and nothing leaves the phone until he submits.
 */
export default function SharedScreen() {
  const shared = useShared();
  const id = shared.status === "none" ? 0 : shared.id;
  // Leaving drops the picture, unless it went on to Record a Payment or another one was shared meanwhile.
  useEffect(() => () => { if (id) leftSharedScreen(id); }, [id]);
  const back = useBackToSender(shared.status !== "none");
  if (shared.status === "none") return <Redirect href="/home" />;
  return (
    <PavilionScreen tabBar={false} testID="shared-screen" skyHeight={0}>
      <PlainHead onBack={back} title="Shared Screenshot" />
      <Body>
        {shared.status === "opening" ? (
          <Card style={{ paddingVertical: 34, alignItems: "center", gap: 12 }}><ActivityIndicator /><Hint>Opening your screenshot…</Hint></Card>
        ) : shared.status === "problem" ? (
          <View style={{ gap: 16 }}>
            <Note role="alert" testID="shared-problem">{shared.text}</Note>
            <Button title="OK" onPress={() => finishShared(shared.id)} testID="shared-ok" />
          </View>
        ) : <ForWhom key={shared.id} shared={shared} />}
      </Body>
    </PavilionScreen>
  );
}

/** My payment, or a player's? Asked only when both are possible. */
function ForWhom({ shared }: { shared: Picture }) {
  // Always asked again, never yesterday's saved amounts: what he owes goes straight into the box.
  const q = useQuery({ queryKey: keys.paymentsTab, queryFn: loadPaymentsTab, refetchOnMount: "always" });
  const [picked, setPicked] = useState<Who | null>(null);
  const d = q.isFetchedAfterMount && !q.error ? q.data : undefined;
  const myId = d?.myId;
  if (!d || !myId) {
    const failed = !!q.error || q.fetchStatus === "paused";
    return (
      <View style={{ gap: 16 }}>
        <SharedPicture shared={shared} />
        {failed ? (
          <>
            <ErrorText>Couldn&apos;t load your teams. Check your internet connection. Your picture stays here.</ErrorText>
            <Button title="Try Again" onPress={() => { void q.refetch(); }} testID="shared-retry" />
          </>
        ) : <ActivityIndicator />}
      </View>
    );
  }
  // Teams he collects for (captain or treasurer), and teams where he pays someone else.
  const collects = d.managed.filter((t) => !t.closed_at);
  const pays = d.teams.filter((t) => collectorOf(t) !== myId);
  const who: Who | null = picked ?? (collects.length === 0 ? "mine" : pays.length === 0 ? "player" : null);
  const inReview = d.mine.filter((p) => p.status === "claimed" && p.direction === "in").reduce((s, p) => s + p.amount_paise, 0);
  return (
    <View style={{ gap: 16 }}>
      <SharedPicture shared={shared} />
      {who === null ? (
        <View style={{ gap: 10 }}>
          <SectionTitle first>Whose payment is it?</SectionTitle>
          <Button title="My Payment" onPress={() => setPicked("mine")} testID="shared-mine" />
          <Button title="A Player's Payment" variant="ghost" onPress={() => setPicked("player")} testID="shared-player" />
        </View>
      ) : who === "player" ? <PickTeam shared={shared} teams={collects} />
        : d.owing.length === 0 ? (
          <View style={{ gap: 16 }} testID="shared-nothing">
            {inReview > 0
              ? <EmptyState title="Already In Review">{`All you owe is already In Review (${formatRupees(inReview)}), so nothing was added.`}</EmptyState>
              : <EmptyState title="Nothing to Pay">You don&apos;t owe anything right now.</EmptyState>}
            <Button title="OK" onPress={() => finishShared(shared.id)} testID="shared-ok" />
          </View>
        ) : <MyPayment shared={shared} owing={d.owing} />}
      {picked ? <View style={{ alignItems: "center" }}><SmallButton title="Back" onPress={() => setPicked(null)} testID="shared-back" /></View> : null}
    </View>
  );
}

/** The captain or treasurer: on to Record a Payment for the team, at once if there's only one. */
function PickTeam({ shared, teams }: { shared: Picture; teams: { id: string; name: string }[] }) {
  const c = useColors();
  const only = teams.length === 1 ? teams[0].id : null;
  const go = (teamId: string) => {
    handOver(shared.id);
    router.replace(`/team/${teamId}/payments?shared=${shared.id}`);
  };
  useEffect(() => {
    if (!only) return;
    handOver(shared.id);
    router.replace(`/team/${only}/payments?shared=${shared.id}`);
  }, [only, shared.id]);
  if (only) return <ActivityIndicator />;
  return (
    <View>
      <SectionTitle first>Which team?</SectionTitle>
      <ListCard label="Teams you collect for">
        {teams.map((t, i) => (
          <Press key={t.id} onPress={() => go(t.id)} accessibilityRole="button" testID={`shared-team-${t.id}`}
            style={{ minHeight: 56, justifyContent: "center", paddingHorizontal: 18, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <T style={{ fontFamily: font.semibold }}>{t.name}</T>
          </Press>
        ))}
      </ListCard>
    </View>
  );
}

type Owing = { team_id: string; team_name: string; owe: number };

/** The player: team, amount and UPI app, then Submit for Review. */
function MyPayment({ shared, owing }: { shared: Picture; owing: Owing[] }) {
  const [teamId, setTeamId] = useState(owing.length === 1 ? owing[0].team_id : "");
  const team = owing.find((o) => o.team_id === teamId);
  return (
    <View style={{ gap: 16 }}>
      {owing.length > 1 ? (
        <Select label="Which team did you pay?" placeholder="Which team did you pay?" value={teamId} onChange={setTeamId} testID="shared-team"
          options={owing.map((o) => ({ value: o.team_id, label: `${o.team_name}, you owe ${formatRupees(o.owe)}` }))} />
      ) : null}
      {team ? <PaymentForm key={team.team_id} shared={shared} team={team} showTeam={owing.length === 1} /> : null}
    </View>
  );
}

function PaymentForm({ shared, team, showTeam }: { shared: Picture; team: Owing; showTeam: boolean }) {
  const first = startAmount(shared.read, team.owe);
  const [amount, setAmount] = useState(String(first.paise / 100));
  const [how, setHow] = useState("");
  const [utr, setUtr] = useState(shared.read?.utr ?? "");
  const [error, setError] = useState<string | null>(null);
  const paise = parseRupees(amount) ?? 0;
  const ready = paise > 0 && how !== "" && (utr === "" || isValidUtr(utr));

  async function submit(): Promise<boolean> {
    thunk();
    setError(null);
    const up = await sendShared(team.team_id);
    const r = "error" in up ? up : await claimPayment({ teamId: team.team_id, amount, how, utr, proof: up.path });
    if (r.error) {
      // The picture stays on the screen, to try again.
      warning();
      setError(r.error);
      return false;
    }
    success();
    void tickSeen().then(() => {
      void refreshTeam(team.team_id, "none");
      router.replace(`/team/${team.team_id}/pay?sent=1`);
      finishShared(shared.id, true);
    });
    return true;
  }

  return (
    <View style={{ gap: 16 }}>
      {showTeam ? <T testID="shared-owe">{`You owe ${team.team_name} ${formatRupees(team.owe)}.`}</T> : null}
      <View style={{ gap: 6 }}>
        <Field label="Amount you paid" prefix="₹" value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9.,]/g, ""))} keyboardType="decimal-pad" testID="shared-amount" />
        {paise > 0 && paise < team.owe ? <Hint>{`You'll still owe ${formatRupees(team.owe - paise)} after this.`}</Hint> : null}
        <ReadNote read={shared.read} seen={first.seen} paise={paise} />
      </View>
      <View>
        <SectionTitle first>How did you pay?</SectionTitle>
        <HowPills how={how} setHow={setHow} noCash />
      </View>
      <UtrField utr={utr} setUtr={setUtr} optional />
      <ErrorText>{error}</ErrorText>
      <SlideSubmit title={ready ? `Submit ${formatRupees(paise)} for review` : paise <= 0 ? "Enter the Amount" : how === "" ? "Choose How You Paid" : "Check the UTR"}
        busyTitle="Sending…" savedTitle="Payment Sent" disabled={!ready} onSubmit={submit} testID="submit-payment" />
      <Hint style={{ textAlign: "center", paddingHorizontal: 8 }}>It shows In Review until your captain or treasurer checks his bank and approves it.</Hint>
    </View>
  );
}
