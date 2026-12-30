import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { ActivityList } from "@/components/ActivityList";
import { BackSky, GlassTabs, GroundHead, PhotoPill, PhotoTitle } from "@/components/ground";
import { NotificationsList } from "@/components/NotificationsList";
import { EmptyState, ListSkeleton, PavilionScreen, SmallButton } from "@/components/pavilion";
import { markAllRead } from "@/lib/actions";
import { ACTIVITY_PAGE, loadActivity, loadNotifications } from "@/lib/data";
import { keys, queryClient } from "@/lib/query";
import { useScreenTiming } from "@/lib/speed";

type Tab = "notifications" | "activity";

/**
 * "Updates": Notifications and Activity as two tabs of ONE screen (owner, 30 Dec 2026: a tab must only switch, never load the screen
 * again). Both lists load when it opens; a list, once shown, stays as it was. /notifications and /activity only choose the first tab.
 * An unseen announcement counts as seen only once the Notifications tab itself is shown.
 */
export function Updates({ first }: { first: Tab }) {
  const [tab, setTab] = useState<Tab>(first);
  const [shown, setShown] = useState<Record<Tab, boolean>>({ notifications: first === "notifications", activity: first === "activity" });
  const [marking, setMarking] = useState(false);
  const news = useQuery({ queryKey: keys.notifications, queryFn: loadNotifications });
  const activity = useInfiniteQuery({
    queryKey: keys.activity,
    queryFn: ({ pageParam }) => loadActivity(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length === ACTIVITY_PAGE ? last[last.length - 1].at : undefined),
  });
  const refreshNews = () => Promise.all([news.refetch(), queryClient.invalidateQueries({ queryKey: keys.bell })]);
  const unread = !!news.data?.items.some((n) => !n.read_at);

  return (
    <PavilionScreen testID={`${tab}-screen`} onRefresh={() => (tab === "notifications" ? refreshNews() : activity.refetch())} tabBar="none" skyHeight={0}>
      <GroundHead start={<BackSky fallback="/home" />} space={[0, 0]} actions={tab === "notifications" && unread ? (
        <PhotoPill title={marking ? "Marking…" : "Mark all read"} testID="mark-all-read" onPress={async () => {
          if (marking) return;
          setMarking(true);
          await markAllRead();
          await refreshNews();
          setMarking(false);
        }} />
      ) : undefined}>
        <View style={{ paddingTop: 14 }}><PhotoTitle>Updates</PhotoTitle></View>
      </GroundHead>
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <GlassTabs value={tab} style={{ marginBottom: 16 }} onChange={(id) => { setTab(id); setShown((s) => (s[id] ? s : { ...s, [id]: true })); }}
          items={[{ id: "notifications", label: "Notifications", testID: "tab-notifications" }, { id: "activity", label: "Activity", testID: "tab-activity" }]} />
        {shown.notifications ? (
          <View style={tab === "notifications" ? null : { display: "none" }}>
            {news.data ? <NotificationsList data={news.data} refresh={refreshNews} /> : <ListSkeleton error={news.error} onRetry={() => void news.refetch()} rows={6} />}
          </View>
        ) : null}
        {shown.activity ? (
          <View style={tab === "activity" ? null : { display: "none" }}>
            {activity.data ? (
              <ActivityTab rows={activity.data.pages.flat()} more={activity.hasNextPage} loading={activity.isFetchingNextPage} onMore={() => void activity.fetchNextPage()} />
            ) : <ListSkeleton error={activity.error} onRetry={() => void activity.refetch()} rows={6} />}
          </View>
        ) : null}
      </View>
    </PavilionScreen>
  );
}

/** Your shares, payments, approvals, waivers and reductions, newest first, 30 at a time (4p, W4 item 6; website src/app/activity/page.tsx). */
function ActivityTab({ rows, more, loading, onMore }: { rows: React.ComponentProps<typeof ActivityList>["rows"]; more: boolean; loading: boolean; onMore: () => void }) {
  useScreenTiming("/app/activity", true);
  if (rows.length === 0) return <EmptyState title="No activity yet">Your match shares, payments and waivers show up here.</EmptyState>;
  return (
    <>
      <ActivityList rows={rows} />
      {more && (
        <View style={{ alignItems: "center", marginTop: 20 }}>
          <SmallButton title={loading ? "Loading…" : "Show older"} busy={loading} onPress={onMore} testID="activity-older" />
        </View>
      )}
    </>
  );
}
