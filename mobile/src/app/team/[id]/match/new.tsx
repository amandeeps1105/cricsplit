import { PhotoPage } from "@/components/ground";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { todayIST } from "@shared/format";
import { MatchFields, MatchesPaused, PlayerPicker } from "@/components/match-kit";
import { Button, EmptyState, ErrorText, Hint, Loading, PavilionScreen } from "@/components/pavilion";
import { createMatch } from "@/lib/actions";
import { loadNewMatch } from "@/lib/data";
import { keys, refreshTeam } from "@/lib/query";

/** New match (src/app/teams/[id]/matches/new/page.tsx): who played and where; costs come next. */
export default function NewMatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.newMatch(id), queryFn: () => loadNewMatch(id) });
  if (q.data === null) {
    return (
      <PavilionScreen tabBar={false} skyHeight={0}>
        <PhotoPage photo="coin" back title="New Match"><EmptyState title="Team not found">It may have been deleted, or you're no longer in it.</EmptyState></PhotoPage>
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
      <PavilionScreen tabBar={false} skyHeight={0}>
        <PhotoPage photo="coin" back backTo={`/team/${teamId}`} line={team.name} title="New Match"><MatchesPaused onBack={() => router.back()} /></PhotoPage>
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
    <PavilionScreen tabBar={false} testID="new-match-screen" skyHeight={0}>
      <PhotoPage photo="coin" back backTo={`/team/${teamId}`} line={team.name} title="New Match">
        <View style={{ gap: 18 }}>
        <MatchFields teamName={team.name} opponent={opponent} setOpponent={setOpponent} date={date} setDate={setDate} venue={venue} setVenue={setVenue} played={picked.size} />
        <View style={{ marginTop: 10 }}>
          <PlayerPicker players={players.map((p) => ({ id: p.player_id, name: p.full_name, avatar: p.avatar_url }))} picked={picked} onChange={setPicked}
            last={lastPlayers.length ? { ids: lastPlayers, label: lastLabel } : undefined} />
        </View>
        <ErrorText>{error}</ErrorText>
        <Button title="Create match" busyTitle="Creating…" busy={busy} onPress={create} testID="create-match" />
        <Hint style={{ textAlign: "center" }}>Next you'll add the ground fee, balls, food and any other costs.</Hint>
        </View>
      </PhotoPage>
    </PavilionScreen>
  );
}
