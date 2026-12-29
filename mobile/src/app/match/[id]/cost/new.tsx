import { useQuery } from "@tanstack/react-query";
import { HeaderBell } from "@/components/HeaderBell";
import { Redirect, useLocalSearchParams } from "expo-router";
import { CostEditor, editorFor } from "@/components/CostEditor";
import { Body, HeroHeader, Loading, PavilionScreen } from "@/components/pavilion";
import { loadMatch } from "@/lib/data";
import { keys, refreshMatch } from "@/lib/query";

/** Add a cost (src/app/matches/[id]/expenses/new/page.tsx). */
export default function NewCost() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.match(id), queryFn: () => loadMatch(id) });
  if (q.data === null) return <Redirect href="/teams" />;
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const d = q.data;
  const e = editorFor(d, null);
  if (!d.manager || d.match.status !== "draft" || !e) return <Redirect href={`/match/${id}`} />;
  return (
    <PavilionScreen tabBar={false} testID="new-cost-screen">
      <HeroHeader back eyebrow={d.team.name} title="Add a cost" tall={false} bell={<HeaderBell />} />
      <Body>
        <CostEditor matchId={id} roundingTo={e.roundingTo} players={e.players} payers={e.payers} initial={e.initial} onSaved={() => refreshMatch(id, d.team.id)} />
      </Body>
    </PavilionScreen>
  );
}
