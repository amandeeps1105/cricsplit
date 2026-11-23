import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { shortDateTime } from "@shared/format";
import { EmptyState, Icon, ListCard, Loading, RefreshScreen, SectionTitle, SmallButton, TopBar, type IconName } from "@/components/kit";
import { markAllRead, openNotification } from "@/lib/actions";
import { bellTarget } from "@/lib/bell-link";
import { loadNotifications, type NotificationItem } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys, queryClient } from "@/lib/query";
import { markAnnouncementsSeen } from "@/lib/seen";
import { useColors, type Palette } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** An icon and colour per kind of item (src/app/notifications/page.tsx). Red for money still due, green for good news. */
function look(kind: string, c: Palette): { icon: IconName; bg: string; fg: string } {
  const red = { bg: c.ballSoft, fg: c.owe }, green = { bg: c.turf, fg: c.pitch }, gold = { bg: c.goldSoft, fg: c.goldInk }, plain = { bg: c.wash, fg: c.muted };
  switch (kind) {
    case "payment_not_received": return { icon: "alert-circle-outline", ...red };
    case "payment_reversed": return { icon: "refresh", ...red };
    case "dues_reminder": return { icon: "time-outline", ...red };
    case "payment_approved": case "payment_restored": return { icon: "checkmark", ...green };
    case "payment_recorded": return { icon: "cash-outline", ...green };
    case "payment_in_review": case "payment_to_approve": return { icon: "wallet-outline", ...gold };
    case "match_finalized": case "fee_waived": return { icon: "calendar-outline", ...plain };
    case "amount_changed": case "adjustment_questioned": case "question_answered": return { icon: "receipt-outline", ...gold };
    case "write_off": return { icon: "receipt-outline", ...plain };
    case "account_changed": return { icon: "shield-checkmark-outline", ...gold };
    case "team_closed": return { icon: "lock-closed-outline", ...plain };
    case "role_changed": return { icon: "person-outline", ...plain };
    default: return { icon: "people-outline", ...plain };
  }
}

/** The bell's list: New (bold, tinted, red dot), Earlier (faded) and From CricSplit. Kept 90 days. */
export default function Notifications() {
  const q = useQuery({ queryKey: keys.notifications, queryFn: loadNotifications });
  const [marking, setMarking] = useState(false);
  const newest = q.data?.announcements[0]?.created_at ?? null;

  // Opening this screen counts as seeing the announcements (the bell drops its +1).
  useEffect(() => {
    if (!q.data) return;
    void markAnnouncementsSeen(newest).then(() => queryClient.invalidateQueries({ queryKey: keys.bell }));
  }, [q.data, newest]);

  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const { items, announcements } = q.data;
  const fresh = items.filter((n) => !n.read_at);
  const earlier = items.filter((n) => n.read_at);

  const refresh = () => Promise.all([q.refetch(), queryClient.invalidateQueries({ queryKey: keys.bell })]);
  const open = async (n: NotificationItem) => {
    const link = await openNotification(n.id);
    void refresh();
    const t = bellTarget(link);
    if ("app" in t) router.push(t.app as never);
    else void openSite(t.web);
  };

  return (
    <RefreshScreen testID="notifications-screen" onRefresh={refresh} header={
      <TopBar back title="Notifications" right={fresh.length > 0 ? (
        <SmallButton title="Mark all read" busy={marking} testID="mark-all-read" onPress={async () => {
          setMarking(true);
          await markAllRead();
          await refresh();
          setMarking(false);
        }} />
      ) : undefined} />
    }>
      {items.length === 0 && announcements.length === 0 ? (
        <EmptyState title="Nothing yet">Payments, match costs and team news show up here. Kept for 90 days.</EmptyState>
      ) : (
        <>
          {fresh.length > 0 && (
            <>
              <SectionTitle>New</SectionTitle>
              <ListCard label="New notifications">{fresh.map((n, i) => <Item key={n.id} n={n} first={i === 0} onPress={() => open(n)} />)}</ListCard>
            </>
          )}
          {earlier.length > 0 && (
            <>
              <SectionTitle>Earlier</SectionTitle>
              <ListCard label="Earlier notifications">{earlier.map((n, i) => <Item key={n.id} n={n} first={i === 0} onPress={() => open(n)} />)}</ListCard>
            </>
          )}
          {announcements.length > 0 && (
            <>
              <SectionTitle>From CricSplit</SectionTitle>
              <ListCard>
                {announcements.map((a, i) => <News key={a.id} a={a} first={i === 0} />)}
              </ListCard>
            </>
          )}
          <Footer />
        </>
      )}
    </RefreshScreen>
  );
}

function Item({ n, first, onPress }: { n: NotificationItem; first: boolean; onPress: () => void }) {
  const c = useColors();
  const read = !!n.read_at;
  const l = look(n.kind, c);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${read ? "" : "New: "}${n.title}. ${n.body}`} testID="notification"
      style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line,
        backgroundColor: read ? "transparent" : c.goldSoft + "80", opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: read ? c.wash : l.bg }}>
        <Icon name={l.icon} size={19} color={read ? c.faint : l.fg} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ flex: 1, color: read ? c.muted : c.ink, fontFamily: read ? font.regular : font.bold, fontSize: 15 }}>{n.title}</Text>
          <Text style={{ color: c.muted, fontSize: 11, fontFamily: font.medium }}>{shortDateTime(n.created_at)}</Text>
        </View>
        {n.body ? <Text style={{ color: read ? c.faint : c.ink, fontSize: 14, lineHeight: 20 }}>{n.body}</Text> : null}
      </View>
      {!read && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#c9392d", marginTop: 6 }} />}
    </Pressable>
  );
}

function News({ a, first }: { a: { title: string; body: string; created_at: string; showing: boolean }; first: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 12, padding: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: a.showing ? c.goldSoft : c.wash }}>
        <Icon name="megaphone-outline" size={19} color={a.showing ? c.goldInk : c.muted} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ flex: 1, color: c.ink, fontFamily: font.semibold, fontSize: 15 }}>{a.title}</Text>
          <Text style={{ color: c.muted, fontSize: 11 }}>{a.showing ? "Now" : shortDateTime(a.created_at)}</Text>
        </View>
        <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20 }}>{a.body}</Text>
      </View>
    </View>
  );
}

function Footer() {
  const c = useColors();
  return (
    <Text style={{ color: c.muted, fontSize: 12, textAlign: "center", marginTop: 12 }}>
      Kept for 90 days. WhatsApp messages only for the important ones.
    </Text>
  );
}
