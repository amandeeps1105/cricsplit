import { useQuery } from "@tanstack/react-query";
import { HeaderBell } from "@/components/HeaderBell";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { HINTS, LIMITS } from "@shared/text-rules";
import { todayIST } from "@shared/format";
import { DateField, MatchesPaused, PlayerPicker } from "@/components/match-kit";
import { Body, Button, Card, EmptyState, ErrorText, Field, HeroHeader, Hint, Loading, PavilionScreen } from "@/components/pavilion";
import { createMatch } from "@/lib/actions";
import { loadNewMatch } from "@/lib/data";
import { keys, refreshTeam } from "@/lib/query";

/** New match (src/app/teams/[id]/matches/new/page.tsx): who played and where; costs come next. */
export default function NewMatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.newMatch(id), queryFn: () => loadNewMatch(id) });
  if (q.data === null) {
    return (
      <PavilionScreen tabBar={false}>
        <HeroHeader back title="New match" tall={false} bell={<HeaderBell />} />
        <Body><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></Body>
      </PavilionScreen>
    );
  }
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  return <Form teamId={id} data={q.data} />;
}

function Form({ teamId, data }: { teamId: string; data: NonNullable<Awaited<ReturnType<typeof loadNewMatch>>> }) {
  const { team, access, players, lastPlayers, lastLabel } = data;
  const [opponent, setOpponent] = useState("");
  const [date, setDate] = useState(todayIST());
  const [venue, setVenue] = useState("");
  const [picked, setPicked] = useState(new Set(lastPlayers.length ? lastPlayers : players.map((p) => p.player_id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!access.canCreateMatch) {
    return (
      <PavilionScreen tabBar={false}>
        <HeroHeader back eyebrow={team.name} title="New match" tall={false} bell={<HeaderBell />} />
        <Body><MatchesPaused onBack={() => router.back()} /></Body>
      </PavilionScreen>
    );
  }

  async function create() {
    setBusy(true);
    setError(null);
    const r = await createMatch({ teamId, date, opponent, venue, players: [...picked] });
    if ("error" in r) {
      setBusy(false);
      return setError(r.error);
    }
    void refreshTeam(teamId, "none");
    router.replace(`/match/${r.matchId}`);
  }

  return (
    <PavilionScreen tabBar={false} testID="new-match-screen">
      <HeroHeader back eyebrow={`New match | ${team.name}`} title="Who played, and where?" tall={false} bell={<HeaderBell />} />
      <Body style={{ gap: 18 }}>
        <Card style={{ padding: 16, gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Field label="Opponent" value={opponent} onChangeText={setOpponent} placeholder="Home XI" maxLength={LIMITS.opponent} testID="opponent" />
            <Hint>{HINTS.teamName}</Hint>
          </View>
          <DateField label="Date" value={date} onChange={setDate} testID="match-date" />
          <View style={{ gap: 6 }}>
            <Field label="Ground" value={venue} onChangeText={setVenue} placeholder="Sector 21 ground" maxLength={LIMITS.ground} testID="venue" />
            <Hint>{HINTS.ground}</Hint>
          </View>
        </Card>
        <Card style={{ padding: 16 }}>
          <PlayerPicker players={players.map((p) => ({ id: p.player_id, name: p.full_name, avatar: p.avatar_url }))} picked={picked} onChange={setPicked}
            last={lastPlayers.length ? { ids: lastPlayers, label: lastLabel } : undefined} />
        </Card>
        <ErrorText>{error}</ErrorText>
        <Button title="Create match" busyTitle="Creating…" busy={busy} onPress={create} testID="create-match" />
        <Hint style={{ textAlign: "center" }}>Next you'll add the ground fee, balls, food and any other costs.</Hint>
      </Body>
    </PavilionScreen>
  );
}
