import { useQuery } from "@tanstack/react-query";
import { HeaderBell } from "@/components/HeaderBell";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { HINTS, LIMITS } from "@shared/text-rules";
import { DateField, PlayerPicker } from "@/components/match-kit";
import { Body, Button, Card, ErrorText, Field, HeroHeader, Hint, Loading, PavilionScreen } from "@/components/pavilion";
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
    <PavilionScreen tabBar={false} testID="edit-match-screen">
      <HeroHeader back eyebrow="Edit match" title={match.opponent ? `vs ${match.opponent}` : "Match"} tall={false} bell={<HeaderBell />} />
      <Body style={{ gap: 18 }}>
        <Card style={{ padding: 16, gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Field label="Opponent" value={opponent} onChangeText={setOpponent} maxLength={LIMITS.opponent} testID="opponent" />
            <Hint>{HINTS.teamName}</Hint>
          </View>
          <DateField label="Date" value={date} onChange={setDate} testID="match-date" />
          <View style={{ gap: 6 }}>
            <Field label="Ground" value={venue} onChangeText={setVenue} maxLength={LIMITS.ground} testID="venue" />
            <Hint>{HINTS.ground}</Hint>
          </View>
        </Card>
        <Card style={{ padding: 16, gap: 12 }}>
          <PlayerPicker players={players} picked={picked} onChange={setPicked} />
          <Hint>Expenses split among everyone update automatically when you change who played.</Hint>
        </Card>
        <ErrorText>{error}</ErrorText>
        <Button title="Save changes" busyTitle="Saving…" busy={busy} onPress={save} testID="save-match" />
      </Body>
    </PavilionScreen>
  );
}
