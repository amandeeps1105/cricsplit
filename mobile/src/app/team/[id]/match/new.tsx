import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { TextInput, View } from "react-native";
import { todayIST } from "@shared/format";
import { formatRupees, parseRupees } from "@shared/money/split";
import { PhotoPage, PhotoPill } from "@/components/ground";
import { CATEGORY_META, CheckIcon } from "@/components/icons";
import { MatchFields, MatchesPaused, PlayerPicker } from "@/components/match-kit";
import { Button, Card, EmptyState, ErrorText, Hint, Loading, Note, PavilionScreen, Select, T } from "@/components/pavilion";
import { createMatch } from "@/lib/actions";
import { loadNewMatch } from "@/lib/data";
import { success } from "@/lib/haptics";
import { keys, refreshTeam } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "@/components/Press";

type Data = NonNullable<Awaited<ReturnType<typeof loadNewMatch>>>;

/**
 * New match (website src/app/teams/[id]/matches/new/page.tsx): who played and where; costs come next. `?repeat=1` repeats the last
 * match with its Everyone costs (APP-ROUND 15); `?from=<question>` starts from "Who's playing" with the In players ticked (W28).
 */
export default function NewMatch() {
  const { id, repeat, from } = useLocalSearchParams<{ id: string; repeat?: string; from?: string }>();
  const how = from ? `from-${from}` : repeat === "1" ? "repeat" : undefined;
  const q = useQuery({ queryKey: keys.newMatch(id, how), queryFn: () => loadNewMatch(id, { repeat: repeat === "1", from: from ?? null }) });
  if (q.data === null) {
    return (
      <PavilionScreen flush tabBar={false} skyHeight={0}>
        <PhotoPage photo="coin" back title="New Match"><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></PhotoPage>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  return <Form key={how ?? "new"} teamId={id} data={q.data} />;
}

function Form({ teamId, data }: { teamId: string; data: Data }) {
  const { team, access, players, lastPlayers, lastLabel, from, repeat, lastCosts } = data;
  const [opponent, setOpponent] = useState(from?.opponent ?? "");
  const [date, setDate] = useState(from?.match_date ?? todayIST());
  const [venue, setVenue] = useState(from ? from.venue : repeat ? data.lastVenue : "");
  const [picked, setPicked] = useState(new Set(from ? from.players.filter((p) => p.answer === "in").map((p) => p.player_id)
    : lastPlayers.length ? lastPlayers : players.map((p) => p.player_id)));
  const [costs, setCosts] = useState(lastCosts.map((k) => ({ ...k, on: true, amount: String(k.amount_paise / 100) })));
  const [payer, setPayer] = useState(data.myId ?? team.captain_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const withCosts = repeat && costs.length > 0;

  if (!access.canCreateMatch) {
    return (
      <PavilionScreen flush tabBar={false} skyHeight={0}>
        <PhotoPage photo="coin" back backTo={`/team/${teamId}`} line={team.name} title="New Match"><MatchesPaused onBack={() => router.back()} /></PhotoPage>
      </PavilionScreen>
    );
  }

  // The chosen payer was unticked: ask again, never quietly credit someone else.
  const chosen = picked.has(payer) ? payer : "";
  const kept = costs.filter((k) => k.on);
  async function create() {
    setBusy(true);
    setError(null);
    const r = await createMatch({ teamId, date, opponent, venue, players: [...picked], question: from?.id ?? null,
      costs: withCosts ? kept.map((k) => ({ category: k.category, description: k.description, amount: k.amount })) : undefined, paidBy: chosen });
    if ("error" in r) {
      setBusy(false);
      return setError(r.error);
    }
    success();
    void refreshTeam(teamId, "none");
    router.replace(`/match/${r.matchId}`);
  }

  return (
    <PavilionScreen flush tabBar={false} testID="new-match-screen" skyHeight={0}>
      <PhotoPage photo="coin" back backTo={from ? `/playing/${from.id}` : `/team/${teamId}`} line={team.name} title={repeat ? "Repeat Last Match" : "New Match"}
        actions={data.hasLast && !repeat && !from
          ? <PhotoPill title="Repeat last match" onPress={() => router.setParams({ repeat: "1" })} testID="repeat-last" /> : undefined}>
        <View style={{ gap: 18 }}>
          {from && <Note tone="green">Everyone who said In is ticked. Untick anyone who didn&apos;t turn up, and tick anyone who did.</Note>}
          <MatchFields teamName={team.name} opponent={opponent} setOpponent={setOpponent} date={date} setDate={setDate} venue={venue} setVenue={setVenue} played={picked.size} />
          <View style={{ marginTop: 10 }}>
            <PlayerPicker players={players.map((p) => ({ id: p.player_id, name: p.full_name, avatar: p.avatar_url }))} picked={picked} onChange={setPicked}
              last={lastPlayers.length ? { ids: lastPlayers, label: lastLabel } : undefined} />
          </View>
          {withCosts && (
            <RepeatCosts costs={costs} setCosts={setCosts} payer={chosen} setPayer={setPayer}
              players={players.filter((p) => picked.has(p.player_id)).map((p) => ({ id: p.player_id, name: p.full_name }))} kept={kept.length} />
          )}
          <ErrorText>{error}</ErrorText>
          <Button title="Create match" busyTitle="Creating…" busy={busy} onPress={create} testID="create-match" />
          <Hint style={{ textAlign: "center" }}>
            {withCosts ? "Next you can add food or other costs. Nobody owes anything until you finalize." : "Next you'll add the ground fee, balls, food and any other costs."}
          </Hint>
        </View>
      </PhotoPage>
    </PavilionScreen>
  );
}

type Cost = Data["lastCosts"][number] & { on: boolean; amount: string };

/** The costs Everyone shared last time, to keep, change or untick before the match is created (website `RepeatCosts`). */
function RepeatCosts({ costs, setCosts, payer, setPayer, players, kept }: {
  costs: Cost[]; setCosts: (f: (k: Cost[]) => Cost[]) => void; payer: string; setPayer: (v: string) => void; players: { id: string; name: string }[]; kept: number;
}) {
  const c = useColors();
  const change = (id: string, to: Partial<Cost>) => setCosts((rs) => rs.map((r) => (r.id === id ? { ...r, ...to } : r)));
  const total = costs.filter((k) => k.on).reduce((sum, k) => sum + (parseRupees(k.amount) ?? 0), 0);
  return (
    <View accessibilityLabel="Costs from last match" testID="repeat-costs">
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 12, paddingHorizontal: 6 }}>
        <T style={{ fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4 }}>Costs from Last Match</T>
        <T style={{ fontFamily: font.semibold, fontSize: 18, fontVariant: ["tabular-nums"] }} testID="repeat-total">{formatRupees(total)}</T>
      </View>
      <Card style={{ paddingHorizontal: 18 }}>
        {costs.map((r, i) => {
          const label = r.description || CATEGORY_META[r.category].label;
          return (
            <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <Press onPress={() => change(r.id, { on: !r.on })} accessibilityRole="checkbox" accessibilityState={{ checked: r.on }} accessibilityLabel={`Include ${label}`}
                style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: r.on ? c.cta : "transparent", borderWidth: r.on ? 0 : 1.5, borderColor: c.muted }}>
                  {r.on ? <CheckIcon size={14} strokeWidth={3} color={c.ctaInk} /> : null}
                </View>
                <T style={{ flex: 1, fontFamily: font.semibold, color: r.on ? c.ink : c.muted }}>{label}</T>
              </Press>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <T style={{ color: c.muted }}>₹</T>
                <TextInput value={r.amount} onChangeText={(t) => change(r.id, { amount: t.replace(/[^0-9.]/g, "") })} editable={r.on} keyboardType="decimal-pad"
                  accessibilityLabel={`Amount for ${label}`} style={{ width: 96, minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.field,
                    paddingHorizontal: 12, textAlign: "right", fontSize: 17, color: c.ink, opacity: r.on ? 1 : 0.5, fontVariant: ["tabular-nums"] }} />
              </View>
            </View>
          );
        })}
      </Card>
      {kept > 0 && (
        <View style={{ marginTop: 16, gap: 6 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 15 }}>Who Paid for These?</T>
          <Select label="Who paid for these?" placeholder="Choose who paid" value={payer} onChange={setPayer} testID="repeat-paid-by"
            options={players.map((p) => ({ value: p.id, label: p.name }))} />
          <Hint>If different people paid, change it on each cost after you create the match.</Hint>
        </View>
      )}
      <Hint style={{ marginTop: 12 }}>Split between everyone who played. Waivers and reduced fees aren&apos;t copied.</Hint>
    </View>
  );
}
