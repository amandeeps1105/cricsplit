import { PhotoPage } from "@/components/ground";
import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { MatchFields, PlayerPicker } from "@/components/match-kit";
import { Button, ErrorText, Hint, Loading, PavilionScreen } from "@/components/pavilion";
import { updateMatch } from "@/lib/actions";
import { loadMatch, type MatchData } from "@/lib/data";
import { keys, refreshMatch } from "@/lib/query";

/** Edit a draft match (src/app/matches/[id]/edit/page.tsx): opponent, date, ground and who played. */
export default function EditMatch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.match(id), queryFn: () => loadMatch(id) });
  if (q.data === null) return <Redirect href="/teams" />;
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  if (q.data.match.status !== "draft" || !q.data.manager) return <Redirect href={`/match/${id}`} />;
  return <Form d={q.data} />;
}

function Form({ d }: { d: MatchData }) {
  const { match } = d;
  const playing = new Set(d.participants.map((p) => p.player_id));
  // Active members, plus anyone already in this match even if they've since left.
  const players = d.roster.filter((r) => r.member_status === "active" || playing.has(r.player_id))
    .map((r) => ({ id: r.player_id, name: r.full_name, avatar: r.avatar_url }));
  const [opponent, setOpponent] = useState(match.opponent ?? "");
  const [date, setDate] = useState(match.match_date);
  const [venue, setVenue] = useState(match.venue ?? "");
  const [picked, setPicked] = useState(playing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const r = await updateMatch({ matchId: match.id, date, opponent, venue, players: [...picked] });
    setBusy(false);
    if (r.error) return setError(r.error);
    await refreshMatch(match.id, match.team_id);
    router.back();
  }

  return (
    <PavilionScreen flush tabBar={false} testID="edit-match-screen" skyHeight={0}>
      <PhotoPage photo="coin" back backTo={`/match/${match.id}`} line={match.opponent ? `vs ${match.opponent}` : undefined} title="Edit Match">
        <View style={{ gap: 18 }}>
        <MatchFields teamName={d.team.name} opponent={opponent} setOpponent={setOpponent} date={date} setDate={setDate} venue={venue} setVenue={setVenue} played={picked.size} />
        <View style={{ marginTop: 10, gap: 12 }}>
          <PlayerPicker players={players} picked={picked} onChange={setPicked} />
          <Hint>Expenses split among everyone update automatically when you change who played.</Hint>
        </View>
        <ErrorText>{error}</ErrorText>
        <Button title="Save changes" busyTitle="Saving…" busy={busy} onPress={save} testID="save-match" />
      </View>
      </PhotoPage>
    </PavilionScreen>
  );
}
