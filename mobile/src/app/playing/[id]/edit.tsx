import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { AvailabilityForm } from "@/components/AvailabilityForm";
import { PhotoPage } from "@/components/ground";
import { EmptyState, Loading, PavilionScreen } from "@/components/pavilion";
import { loadAvailabilityQuestion } from "@/lib/data";

/** Change what was asked (website src/app/playing/[id]/edit): the captain, while the question is open. */
export default function ChangeWhosPlaying() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["playing", id], queryFn: () => loadAvailabilityQuestion(id) });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={3} />;
  const d = q.data;
  return (
    <PavilionScreen flush tabBar={false} testID="edit-playing-screen" skyHeight={0}>
      <PhotoPage photo="coin" back backTo={`/playing/${id}`} line={d.found ? d.team_name : undefined} title="Change Details">
        {d.found && d.is_captain && d.state === "open" ? <AvailabilityForm teamId={d.team_id} saved={d} />
          : <EmptyState title="Can't change this">Only the captain can, while it's still open.</EmptyState>}
      </PhotoPage>
    </PavilionScreen>
  );
}
