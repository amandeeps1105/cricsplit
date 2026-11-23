import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { badgeText } from "@/lib/bell-link";
import { loadBell } from "@/lib/data";
import { keys } from "@/lib/query";
import { announcementSeenAt } from "@/lib/seen";
import { useColors } from "@/theme/colors";
import { BellIcon } from "./icons";
import { Badge, SkyButton } from "./pavilion";

/** While the app is open, check for new items this often. */
const REFRESH_MS = 60_000;

/** Unread items plus 1 for an announcement this phone hasn't seen yet (as on the website). Always a number. */
export async function bellCount() {
  const [status, seen] = await Promise.all([loadBell(), announcementSeenAt()]);
  if (!status) return 0;
  const newest = status.newestAnnouncement;
  const announcement = !!newest && (!seen || Date.parse(newest) > Date.parse(seen));
  return status.unread + (announcement ? 1 : 0);
}

/** The frosted bell on the sky: opens Notifications; refreshed when the app comes to the front and once a minute. */
export function HeaderBell() {
  const c = useColors();
  const { data: count } = useQuery({ queryKey: keys.bell, queryFn: bellCount, refetchInterval: REFRESH_MS });
  const n = count ?? 0;
  return (
    <SkyButton label={n > 0 ? `Notifications, ${n} new` : "Notifications"} testID="bell" onPress={() => router.push("/notifications")}>
      <BellIcon size={21} />
      {n > 0 ? <Badge testID="bell-count" text={badgeText(n)} ring={c.card} style={{ position: "absolute", right: -2, top: -2 }} /> : null}
    </SkyButton>
  );
}
