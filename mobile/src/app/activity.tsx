import { useInfiniteQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { ActivityList } from "@/components/ActivityList";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, CompactHeader, EmptyState, Loading, PavilionScreen, SmallButton } from "@/components/pavilion";
import { ACTIVITY_PAGE, loadActivity } from "@/lib/data";
import { keys } from "@/lib/query";
import { useScreenTiming } from "@/lib/speed";

/**
 * The full Activity history (4p, W4 item 6; website src/app/activity/page.tsx): Home's "See all". Your shares,
 * payments, approvals, waivers and reductions, newest first, 30 at a time; "Show older" loads the next 30.
 */
export default function ActivityScreen() {
  const q = useInfiniteQuery({
    queryKey: keys.activity,
    queryFn: ({ pageParam }) => loadActivity(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length === ACTIVITY_PAGE ? last[last.length - 1].at : undefined),
  });
  useScreenTiming("/app/activity", !!q.data);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back title="Activity" />;
  const rows = q.data.pages.flat();
  return (
    <PavilionScreen testID="activity-screen" onRefresh={() => q.refetch()} tabBar="none" skyHeight={200}
      bar={<CompactHeader title="Activity" right={<HeaderBell />} />}>
      <Body>
        {rows.length === 0 ? (
          <EmptyState title="No activity yet">Your match shares, payments and waivers show up here.</EmptyState>
        ) : (
          <>
            <ActivityList rows={rows} />
            {q.hasNextPage && (
              <View style={{ alignItems: "center", marginTop: 20 }}>
                <SmallButton title={q.isFetchingNextPage ? "Loading…" : "Show older"} busy={q.isFetchingNextPage}
                  onPress={() => void q.fetchNextPage()} testID="activity-older" />
              </View>
            )}
          </>
        )}
      </Body>
    </PavilionScreen>
  );
}
