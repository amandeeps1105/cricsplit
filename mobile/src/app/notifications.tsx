import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ComponentType } from "react";
import { shortDateTime } from "@shared/format";
import {
  AlertIcon, BellIcon, CalendarIcon, CashIcon, CheckIcon, ClockIcon, LockIcon, MegaphoneIcon, PeopleIcon, ReceiptIcon, RefreshIcon, ShieldIcon, UserIcon,
  WalletIcon,
} from "@/components/icons";
import { BackButton, Body, EmptyState, LabelMono, ListCard, Loading, PavilionScreen, SectionTitle, SkyPill, T } from "@/components/pavilion";
import { markAllRead, markAnnouncementsSeenEverywhere, openNotification } from "@/lib/actions";
import { bellTarget } from "@/lib/bell-link";
import { loadNotifications, type NewsItem, type NotificationItem } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { markAnnouncementsSeen } from "@/lib/seen";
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
    case "dues_reminder": return { icon: ClockIcon, ...red };
    case "payment_approved": case "payment_restored": return { icon: CheckIcon, ...green };
    case "payment_recorded": case "owed_back": return { icon: CashIcon, ...green };
    case "payment_in_review": case "payment_to_approve": return { icon: WalletIcon, ...gold };
    case "match_finalized": case "fee_waived": return { icon: CalendarIcon, ...plain };
    case "amount_changed": case "adjustment_questioned": case "question_answered": return { icon: ReceiptIcon, ...gold };
    case "write_off": return { icon: ReceiptIcon, ...plain };
    case "account_changed": return { icon: ShieldIcon, ...gold };
    case "dispute_raised": return { icon: AlertIcon, ...gold };
    case "report_closed": return { icon: CheckIcon, ...plain };
    case "team_closed": return { icon: LockIcon, ...plain };
    case "role_changed": return { icon: UserIcon, ...plain };
    default: return { icon: PeopleIcon, ...plain };
  }
}

/**
 * The bell's list (src/app/notifications/page.tsx): announcements not seen yet sit at the very top under From CricSplit;
 * then New (bold, tinted, red dot) and Earlier (faded), where seen announcements join by date. Kept 90 days.
 */
export default function Notifications() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.notifications, queryFn: loadNotifications });
  useScreenTiming("/app/notifications", !!q.data);
  const [marking, setMarking] = useState(false);
  const newest = q.data?.announcements[0]?.created_at ?? null;

  // Opening this screen counts as seeing the announcements: the bell drops its +1, and in the database unseen ones move
  // off the top next time, on every device.
  useEffect(() => {
    if (!q.data) return;
    void markAnnouncementsSeen(newest).then(() => queryClient.invalidateQueries({ queryKey: keys.bell }));
    if (newest) void markAnnouncementsSeenEverywhere(newest).catch(() => {});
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
    <PavilionScreen testID="notifications-screen" onRefresh={refresh} skyHeight={260} tabBar="none">
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <BackButton />
        <Text accessibilityRole="header" style={{ flex: 1, color: c.ink, fontFamily: font.semibold, fontSize: 20, letterSpacing: -0.4 }}>Notifications</Text>
        {fresh.length > 0 && (
          <SkyPill title={marking ? "Marking…" : "Mark all read"} testID="mark-all-read" onPress={async () => {
            if (marking) return;
            setMarking(true);
            await markAllRead();
            await refresh();
            setMarking(false);
          }} />
        )}
      </View>
      <Body>
      {items.length === 0 && announcements.length === 0 ? (
        <EmptyState title="Nothing yet">Payments, match costs and team news show up here. Kept for 90 days.</EmptyState>
      ) : (
        <>
          {pinned.length > 0 && (
            <>
              <SectionTitle>From CricSplit</SectionTitle>
              <ListCard label="New from CricSplit">{pinned.map((a, i) => <News key={a.id} a={a} first={i === 0} />)}</ListCard>
            </>
          )}
          {fresh.length > 0 && (
            <>
              <SectionTitle>New</SectionTitle>
              <ListCard label="New notifications">{fresh.map((n, i) => <Item key={n.id} n={n} first={i === 0} onPress={() => open(n)} />)}</ListCard>
            </>
          )}
          {earlier.length > 0 && (
            <>
              <SectionTitle>Earlier</SectionTitle>
              <ListCard label="Earlier notifications">
                {earlier.map((n, i) => "kind" in n
                  ? <Item key={n.id} n={n} first={i === 0} onPress={() => open(n)} />
                  : <News key={n.id} a={n} first={i === 0} />)}
              </ListCard>
            </>
          )}
          <Footer />
        </>
      )}
      </Body>
    </PavilionScreen>
  );
}

function Item({ n, first, onPress }: { n: NotificationItem; first: boolean; onPress: () => void }) {
  const c = useColors();
  const read = !!n.read_at;
  const l = look(n.kind, c);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${read ? "" : "New: "}${n.title}. ${n.body}`} testID="notification"
      style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line,
        backgroundColor: read ? "transparent" : c.goldSoft, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 44, height: 44, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: read ? c.wash : c.dark ? "rgba(255,255,255,0.06)" : c.wash }}>
        <l.icon size={20} color={read ? c.faint : l.fg} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <T style={{ flex: 1, color: read ? c.muted : c.ink, fontFamily: read ? font.regular : font.bold, fontSize: 16 }}>{n.title}</T>
          <LabelMono style={{ fontSize: 10.5, marginTop: 3 }}>{shortDateTime(n.created_at)}</LabelMono>
        </View>
        {n.body ? <T style={{ color: read ? c.faint : c.ink, fontSize: 14.5, lineHeight: 21 }}>{n.body}</T> : null}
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
      style={{ flexDirection: "row", gap: 12, padding: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line, backgroundColor: unseen ? c.goldSoft : "transparent" }}>
      <View style={{ width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: bright ? c.goldSoft : c.wash }}>
        <MegaphoneIcon size={19} color={bright ? c.goldInk : c.muted} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <T style={{ flex: 1, fontFamily: unseen ? font.bold : font.semibold, fontSize: 16 }}>{a.title}</T>
          <LabelMono style={{ fontSize: 10.5, marginTop: 3 }}>{a.showing ? "Now" : shortDateTime(a.created_at)}</LabelMono>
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
