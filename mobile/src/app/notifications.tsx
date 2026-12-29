import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import type { ComponentType } from "react";
import { shortDateTime } from "@shared/format";
import {
  AddPersonIcon, AlertIcon, BellIcon, CalendarIcon, CashIcon, CheckIcon, ClockIcon, LockIcon, MegaphoneIcon, PeopleIcon, ReceiptIcon, RefreshIcon, ShieldIcon, UserIcon,
  WalletIcon,
} from "@/components/icons";
import { Card, EmptyState, Loading, SectionTitle, T } from "@/components/pavilion";
import { PhotoPill } from "@/components/ground";
import { UpdatesFrame } from "@/components/Updates";
import { markAllRead, markAnnouncementsSeenEverywhere, openNotification } from "@/lib/actions";
import { bellTarget } from "@/lib/bell-link";
import { loadNotifications, type NewsItem, type NotificationItem } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { useColors, type Palette } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";

/** An icon and colour per kind of item (src/app/notifications/page.tsx). Red for money still due, green for good news. */
type Ico = ComponentType<{ size?: number; color?: string }>;
function look(kind: string, c: Palette): { icon: Ico; bg: string; fg: string } {
  const red = { bg: c.ballSoft, fg: c.owe }, green = { bg: c.turf, fg: c.pitch }, gold = { bg: c.goldSoft, fg: c.goldInk }, plain = { bg: c.wash, fg: c.muted };
  switch (kind) {
    case "payment_not_received": return { icon: AlertIcon, ...red };
    case "payment_reversed": return { icon: RefreshIcon, ...red };
    case "payment_taken_back": return { icon: RefreshIcon, ...plain };
    case "dues_reminder": return { icon: ClockIcon, ...red };
    case "payment_approved": case "payment_restored": return { icon: CheckIcon, ...green };
    case "payment_recorded": case "owed_back": return { icon: CashIcon, ...green };
    case "payment_in_review": case "payment_to_approve": return { icon: WalletIcon, ...gold };
    case "availability_asked": return { icon: CalendarIcon, ...gold };
    case "availability_cancelled": case "match_finalized": case "fee_waived": return { icon: CalendarIcon, ...plain };
    case "amount_changed": case "adjustment_questioned": case "question_answered": return { icon: ReceiptIcon, ...gold };
    case "write_off": return { icon: ReceiptIcon, ...plain };
    case "account_changed": return { icon: ShieldIcon, ...gold };
    case "dispute_raised": return { icon: AlertIcon, ...gold };
    case "report_closed": return { icon: CheckIcon, ...plain };
    case "team_closed": return { icon: LockIcon, ...plain };
    case "role_changed": return { icon: UserIcon, ...plain };
    case "team_request_approved": return { icon: CheckIcon, ...green };
    case "team_request_waitlisted": return { icon: ClockIcon, ...gold };
    case "join_request": case "team_request": return { icon: AddPersonIcon, ...gold };
    default: return { icon: PeopleIcon, ...plain };
  }
}

/**
 * The bell's list (src/app/notifications/page.tsx): announcements not seen yet sit at the very top under From CricSplit;
 * then New (bold, tinted, red dot) and Earlier (faded), where seen announcements join by date. Kept 90 days.
 */
export default function Notifications() {
  const q = useQuery({ queryKey: keys.notifications, queryFn: loadNotifications });
  useScreenTiming("/app/notifications", !!q.data);
  const [marking, setMarking] = useState(false);
  const newest = q.data?.announcements[0]?.created_at ?? null;

  // Opening this screen counts as seeing the announcements: the bell drops its +1, and in the database unseen ones move
  // off the top next time, on every device.
  useEffect(() => {
    if (!q.data) return;
    if (newest) void markAnnouncementsSeenEverywhere(newest).catch(() => {}).then(() => queryClient.invalidateQueries({ queryKey: keys.bell }));
  }, [q.data, newest]);

  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back hero={false} rows={6} />;
  const { items, announcements } = q.data;
  const pinned = announcements.filter((a) => a.seen === false);
  const fresh = items.filter((n) => !n.read_at);
  const earlier: (NotificationItem | NewsItem)[] = [...items.filter((n) => n.read_at), ...announcements.filter((a) => a.seen !== false)]
    .sort((x, y) => y.created_at.localeCompare(x.created_at));

  const refresh = () => Promise.all([q.refetch(), queryClient.invalidateQueries({ queryKey: keys.bell })]);
  const open = async (n: NotificationItem) => {
    const link = await openNotification(n.id);
    void refresh();
    const t = bellTarget(link);
    if ("app" in t) router.push(t.app as never);
    else void openSite(t.web);
  };

  return (
    <UpdatesFrame tab="notifications" testID="notifications-screen" onRefresh={refresh} action={fresh.length > 0 ? (
          <PhotoPill title={marking ? "Marking…" : "Mark all read"} testID="mark-all-read" onPress={async () => {
            if (marking) return;
            setMarking(true);
            await markAllRead();
            await refresh();
            setMarking(false);
          }} />
        ) : undefined}>
      {items.length === 0 && announcements.length === 0 ? (
        <EmptyState title="Nothing yet">Payments, match costs and team news show up here. Kept for 90 days.</EmptyState>
      ) : (
        <>
          {pinned.length > 0 && (
            <>
              <SectionTitle>From CricSplit</SectionTitle>
              <View accessibilityLabel="New from CricSplit"><Card>{pinned.map((a, i) => <News key={a.id} a={a} first={i === 0} />)}</Card></View>
            </>
          )}
          {fresh.length > 0 && (
            <>
              <SectionTitle>New</SectionTitle>
              <View accessibilityLabel="New notifications"><Card>{fresh.map((n, i) => <Item key={n.id} n={n} first={i === 0} onPress={() => open(n)} />)}</Card></View>
            </>
          )}
          {earlier.length > 0 && (
            <>
              <SectionTitle>Earlier</SectionTitle>
              <View accessibilityLabel="Earlier notifications"><Card>
                {earlier.map((n, i) => "kind" in n
                  ? <Item key={n.id} n={n} first={i === 0} onPress={() => open(n)} />
                  : <News key={n.id} a={n} first={i === 0} />)}
              </Card></View>
            </>
          )}
          <Footer />
        </>
      )}
    </UpdatesFrame>
  );
}

function Item({ n, first, onPress }: { n: NotificationItem; first: boolean; onPress: () => void }) {
  const c = useColors();
  const read = !!n.read_at;
  const l = look(n.kind, c);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${read ? "" : "New: "}${n.title}. ${n.body}`} testID="notification"
      style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingHorizontal: 18, paddingVertical: 16, borderTopWidth: first ? 0 : 1, borderTopColor: c.line,
        backgroundColor: pressed ? c.wash : "transparent" })}>
      <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.wash, opacity: read ? 0.6 : 1 }}>
        <l.icon size={20} color={read ? c.faint : l.fg} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <T style={{ flex: 1, color: read ? c.muted : c.ink, fontFamily: read ? font.regular : font.semibold }}>{n.title}</T>
          <T style={{ fontSize: 13, color: c.muted, opacity: read ? 0.6 : 1, fontVariant: ["tabular-nums"] }}>{shortDateTime(n.created_at)}</T>
        </View>
        {n.body ? <T style={{ color: read ? c.muted : c.ink, opacity: read ? 0.7 : 0.8, fontSize: 14, lineHeight: 21 }}>{n.body}</T> : null}
      </View>
      {!read && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#c9392d", marginTop: 6 }} />}
    </Pressable>
  );
}

/** An announcement from CricSplit: tinted while not seen yet, gold megaphone while new or still showing on Home ("Now"). */
function News({ a, first }: { a: NewsItem; first: boolean }) {
  const c = useColors();
  const unseen = a.seen === false;
  const bright = a.showing || unseen;
  return (
    <View testID="announcement" accessibilityLabel={`${unseen ? "New: " : ""}${a.title}. ${a.body}`}
      style={{ flexDirection: "row", gap: 12, paddingHorizontal: 18, paddingVertical: 16, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: bright ? c.goldSoft : c.wash }}>
        <MegaphoneIcon size={19} color={bright ? c.goldInk : c.muted} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <T style={{ flex: 1, fontFamily: unseen ? font.bold : font.semibold, fontSize: 16 }}>{a.title}</T>
          <T style={{ fontSize: 13, color: c.muted, fontVariant: ["tabular-nums"] }}>{a.showing ? "Now" : shortDateTime(a.created_at)}</T>
        </View>
        <T style={{ color: c.muted, fontSize: 14.5, lineHeight: 21 }}>{a.body}</T>
      </View>
    </View>
  );
}

function Footer() {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 18, paddingHorizontal: 8 }}>
      <BellIcon size={14} color={c.muted} />
      <T style={{ color: c.muted, fontSize: 12.5 }}>Kept for 90 days. WhatsApp messages only for the important ones.</T>
    </View>
  );
}
