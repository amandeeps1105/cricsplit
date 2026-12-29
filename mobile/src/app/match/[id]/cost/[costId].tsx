import { useQuery } from "@tanstack/react-query";
import { HeaderBell } from "@/components/HeaderBell";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, Text } from "react-native";
import { CostEditor, editorFor } from "@/components/CostEditor";
import { Body, HeroHeader, Loading, PavilionScreen } from "@/components/pavilion";
import { deleteExpense } from "@/lib/actions";
import { loadMatch } from "@/lib/data";
import { keys, refreshMatch } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Change or delete a cost (src/app/matches/[id]/expenses/[expenseId]/page.tsx). */
export default function EditCost() {
  const { id, costId } = useLocalSearchParams<{ id: string; costId: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: keys.match(id), queryFn: () => loadMatch(id) });
  if (q.data === null) return <Redirect href="/teams" />;
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={3} />;
  const d = q.data;
  const e = editorFor(d, costId);
  if (!d.manager || d.match.status !== "draft" || !e) return <Redirect href={`/match/${id}`} />;
  const remove = () => Alert.alert("Delete this cost", "Shares are removed too.", [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: async () => {
      const r = await deleteExpense(costId);
      if (r.error) return Alert.alert("Couldn't do that", r.error);
      await refreshMatch(id, d.team.id);
      router.back();
    } },
  ]);
  return (
    <PavilionScreen tabBar={false} testID="edit-cost-screen">
      <HeroHeader back eyebrow={d.team.name} title="Edit cost" tall={false} bell={<HeaderBell />} />
      <Body>
        <CostEditor key={costId} matchId={id} roundingTo={e.roundingTo} players={e.players} payers={e.payers} initial={e.initial} onSaved={() => refreshMatch(id, d.team.id)} />
        <Pressable onPress={remove} accessibilityRole="button" testID="delete-cost" style={{ alignSelf: "center", marginTop: 24, minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: c.owe, fontFamily: font.semibold, fontSize: 14, textTransform: "capitalize" }}>Delete this cost</Text>
        </Pressable>
      </Body>
    </PavilionScreen>
  );
}
