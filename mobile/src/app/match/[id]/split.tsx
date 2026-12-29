import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { matchTitle } from "@shared/format";
import { splitTable } from "@shared/split-explain";
import { GroundHead, PhotoLine, PhotoTitle } from "@/components/ground";
import { EmptyState, Loading, PavilionScreen } from "@/components/pavilion";
import { SplitTableCard } from "@/components/SplitExplain";
import { loadMatch } from "@/lib/data";
import { keys } from "@/lib/query";

/**
 * Every Player's Split (website src/app/matches/[id]/split/page.tsx): the whole match as a table, players down the side, the costs
 * across, then each one's share, what he paid upfront and what he owes or is owed. Finalized matches only.
 */
export default function SplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: keys.match(id), queryFn: () => loadMatch(id) });
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={5} />;
  const d = q.data;
  const names = new Map(d.roster.map((r) => [r.player_id, r.full_name]));
  const table = splitTable({ costs: d.expenses, shares: d.shares, participants: d.participants, name: (pid) => names.get(pid) ?? "Former player", me: d.myId });
  const collector = d.roster.find((r) => r.player_id === (d.team.treasurer_id ?? d.team.captain_id));
  // What the team still owes the reader for this match: gone once he's been paid back.
  const owedBack = d.myId && d.payBacks.has(d.myId) ? d.payBacks.get(d.myId)!.left_paise > 0 : true;
  return (
    <PavilionScreen testID="split-screen" tabBar="none" skyHeight={0}>
      <GroundHead back backTo={`/match/${id}`} space={[0, 0]}>
        <View style={{ paddingTop: 14 }}>
          <PhotoLine>{matchTitle(d.match)}</PhotoLine>
          <PhotoTitle>Every Player&apos;s Split</PhotoTitle>
        </View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
        {d.match.status === "draft" || table.columns.length === 0
          ? <EmptyState title="Not shared yet">The split shows here once the match is finalized.</EmptyState>
          : <SplitTableCard page table={table} collectorFirst={owedBack && collector && collector.player_id !== d.myId ? collector.full_name.split(" ")[0] : null} />}
      </View>
    </PavilionScreen>
  );
}
