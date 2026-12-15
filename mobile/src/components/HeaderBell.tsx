import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { badgeText } from "@/lib/bell-link";
import { loadBell } from "@/lib/data";
import { keys } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { BellIcon } from "./icons";
import { Badge, SkyButton } from "./pavilion";

/** While the app is open, check for new items this often. */
const REFRESH_MS = 60_000;

/**
 * Unread items plus 1 for an announcement this player hasn't seen yet (4z). The database keeps "seen" for the
 * player (my_bell_status), so the website and the app agree; nothing is kept on the phone. Always a number.
 */
export async function bellCount() {
  const status = await loadBell();
  if (!status) return 0;
  return status.unread + (status.unseenAnnouncement ? 1 : 0);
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
