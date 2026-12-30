import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { AvailabilityForm } from "@/components/AvailabilityForm";
import { PhotoPage } from "@/components/ground";
import { Loading, PavilionScreen } from "@/components/pavilion";
import { loadTeam } from "@/lib/data";
import { keys } from "@/lib/query";

/** Ask who's playing (website src/app/teams/[id]/playing/new): the captain, up to 3 matches at a time (the database checks). */
export default function AskWhosPlaying() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.team(id), queryFn: () => loadTeam(id) });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={3} />;
  return (
    <PavilionScreen flush tabBar={false} testID="ask-playing-screen" skyHeight={0}>
      <PhotoPage photo="coin" back backTo={`/team/${id}`} line={q.data.team.name} title="Who's Playing?">
        <AvailabilityForm teamId={id} />
      </PhotoPage>
    </PavilionScreen>
  );
}
