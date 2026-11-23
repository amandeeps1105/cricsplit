import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { longDate, todayIST } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { GRADE_LABELS, type Grade } from "@shared/money/payScore";
import { homeSummary } from "@shared/teams";
import { paymentMethodLabel } from "@shared/upi";
import { HeaderBell } from "@/components/HeaderBell";
import { TeamAmount } from "@/components/TeamAmount";
import {
  Avatar, Chip, DarkCard, EmptyState, Icon, IconButton, Label, ListCard, Loading, NoteBox, RefreshScreen, Row, SectionTitle, TeamBadge, dark,
} from "@/components/kit";
import { GradeBadge } from "@/components/ui";
import { loadHome, type ActivityRow } from "@/lib/data";
import { openSite } from "@/lib/links";
import { keys } from "@/lib/query";
import { closeAnnouncement, closedAnnouncement } from "@/lib/seen";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Colours for each team's slice of what you owe, on the dark card (as on the website). */
const SPLIT_COLOURS = ["#ff8fb8", "#7febc4", "#ffc978", "#8faeff", "#c79bff"];

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Home: what you owe, your teams and what's happening (src/app/dashboard/page.tsx). */
export default function Home() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.home, queryFn: loadHome });
  const [closedId, setClosedId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    closedAnnouncement().then(setClosedId);
  }, []);

  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const name = (d.profile?.full_name ?? "").split(" ")[0] || "there";
  const s = homeSummary(d.dues, d.teams, d.myId);
  const payPath = s.owing.length === 1 ? `/teams/${s.owing[0].team_id}/pay` : "/payments";
  const inReviewTotal = [...d.inReview.values()].reduce((a, b) => a + b, 0);
  const reviewPath = d.inReview.size === 1 ? `/teams/${[...d.inReview.keys()][0]}/payments` : "/payments";
  const next = d.next;
  const nextTeam = next ? d.teams.find((t) => t.id === next.team_id) : undefined;
  const daysAway = next && d.nextIsUpcoming
    ? Math.round((Date.parse(next.match_date) - Date.parse(todayIST())) / 86400000) : null;
  const grade = d.profile?.pay_grade ?? null;

  return (
    <RefreshScreen testID="home-screen" onRefresh={() => q.refetch()} header={
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>
        <Text style={{ flex: 1, color: c.ink, fontFamily: font.bold, fontSize: 19 }}>CricSplit</Text>
        <HeaderBell />
        <Pressable onPress={() => router.push("/profile")} accessibilityRole="button"
          accessibilityLabel={`Your profile. Form: ${grade ? GRADE_LABELS[grade as Grade] : "new, no history yet"}. ${s.settledPct}% settled`}>
          <Avatar name={d.profile?.full_name ?? "?"} src={d.profile?.avatar_url} size={44} />
          <View style={{ position: "absolute", right: -4, bottom: -4 }}><GradeBadge grade={grade} size={20} /></View>
        </Pressable>
      </View>
    }>
      <View style={{ marginTop: 4, marginBottom: 4 }}>
        <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 28, lineHeight: 33 }}>
          {greeting()},{"\n"}<Text style={{ fontFamily: font.regular }}>{name}</Text>
        </Text>
      </View>

      <DarkCard>
        <Label color={dark.muted}>{s.owe > 0 ? "You owe" : "You owe nothing"}{s.owing.length > 1 ? ` · ${s.owing.length} teams` : ""}</Label>
        <Text testID="home-owe" style={{ color: s.owe > 0 ? dark.text : dark.green, fontFamily: font.heavy, fontSize: 46 }}>{formatRupees(s.owe)}</Text>
        {s.owing.length > 1 && (
          <>
            <View style={{ flexDirection: "row", height: 6, gap: 4 }} accessibilityElementsHidden>
              {s.owing.map((t, i) => <View key={t.team_id} style={{ flex: t.owe, borderRadius: 3, backgroundColor: SPLIT_COLOURS[i % SPLIT_COLOURS.length] }} />)}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 }}>
              {s.owing.slice(0, 3).map((t, i) => (
                <Text key={t.team_id} style={{ color: dark.muted, fontFamily: font.regular, fontSize: 13 }}>
                  <Text style={{ color: SPLIT_COLOURS[i % SPLIT_COLOURS.length] }}>● </Text>{t.team_name}{" "}
                  <Text style={{ color: dark.text, fontFamily: font.bold }}>{formatRupees(t.owe)}</Text>
                </Text>
              ))}
              {s.owing.length > 3 && <Text style={{ color: dark.muted, fontSize: 13 }}>and {s.owing.length - 3} more</Text>}
            </View>
          </>
        )}
        {s.owedAll > 0 && (
          <View style={{ gap: 6 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.15)", overflow: "hidden" }}
              accessibilityRole="progressbar" accessibilityLabel="Settled" accessibilityValue={{ min: 0, max: 100, now: s.settledPct }}>
              <View style={{ width: `${s.settledPct}%`, height: "100%", backgroundColor: "#fff" }} />
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: dark.muted, fontSize: 12, fontFamily: font.medium }}>{formatRupees(s.paidAll)} paid so far</Text>
              <Text style={{ color: dark.muted, fontSize: 12, fontFamily: font.medium }}>{s.settledPct}% settled</Text>
            </View>
          </View>
        )}
        {s.myInReview > 0 && (
          <NoteBox tone="gold">{`${formatRupees(s.myInReview)} you've paid is In Review. Your payment time is locked.`}</NoteBox>
        )}
        {(s.holding > 0 || s.owedToMe > 0) && (
          <NoteBox tone="green">
            {`${s.holding > 0 ? `You're holding ${formatRupees(s.holding)} of team money. ` : ""}${s.owedToMe > 0 ? `Your teams owe you ${formatRupees(s.owedToMe)}.` : ""}`.trim()}
          </NoteBox>
        )}
        <View style={{ height: 1, backgroundColor: dark.line, marginVertical: 4 }} />
        {s.owe > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: dark.muted, fontSize: 13 }}>{s.owing.length === 1 ? `To ${s.owing[0].team_name}` : "All teams in one go"}</Text>
            <Pressable onPress={() => openSite(payPath)} accessibilityRole="button" testID="home-pay"
              style={({ pressed }) => ({ backgroundColor: "#f2f4f7", borderRadius: 999, paddingHorizontal: 18, minHeight: 46, justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ color: "#0b0f14", fontFamily: font.bold, fontSize: 15 }}>Pay {formatRupees(s.owe)} now</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={{ color: dark.green, fontFamily: font.semibold, fontSize: 14 }}>✓ All square. Nothing to pay.</Text>
        )}
      </DarkCard>

      <View style={{ flexDirection: "row", justifyContent: "space-around", marginTop: 6 }}>
        {inReviewTotal > 0 && <Shortcut icon="checkmark" label="Approve" count={inReviewTotal} onPress={() => openSite(reviewPath)} />}
        <Shortcut icon="time-outline" label="History" onPress={() => openSite("/payments")} />
        <Shortcut icon="people-outline" label="Teams" onPress={() => router.push("/teams")} />
      </View>

      {d.announcement && closedId !== undefined && closedId !== d.announcement.id && (
        <View testID="announcement" style={{ backgroundColor: c.goldSoft, borderRadius: 20, padding: 14, gap: 4 }}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            <Text style={{ flex: 1, color: c.goldInk, fontFamily: font.bold, fontSize: 16 }}>{d.announcement.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close announcement" hitSlop={12}
              onPress={() => { const id = d.announcement!.id; setClosedId(id); void closeAnnouncement(id); }}>
              <Icon name="close" size={20} color={c.goldInk} />
            </Pressable>
          </View>
          <Text style={{ color: c.goldInk, fontFamily: font.regular, fontSize: 15, lineHeight: 21 }}>{d.announcement.body}</Text>
        </View>
      )}

      {inReviewTotal > 0 && (
        <NoteBox tone="gold" onPress={() => openSite(reviewPath)} testID="in-review-card">
          <Text style={{ color: c.goldInk, fontFamily: font.bold, fontSize: 16 }}>{inReviewTotal} Payment{inReviewTotal === 1 ? "" : "s"} In Review</Text>
          <Text style={{ color: c.goldInk, fontSize: 14 }}>Check your account and approve, or mark not received.</Text>
        </NoteBox>
      )}

      {d.questioned.length > 0 && (
        <NoteBox tone="gold" onPress={() => openSite(`/matches/${d.questioned[0].match_id}`)}>
          <Text style={{ color: c.goldInk, fontFamily: font.bold, fontSize: 16 }}>Extra cost questioned ({d.questioned.length})</Text>
          <Text numberOfLines={2} style={{ color: c.goldInk, fontSize: 14 }}>{d.questioned[0].team_name}: {d.questioned[0].reason}. Answer, correct or cancel it.</Text>
        </NoteBox>
      )}

      {next && nextTeam && (
        <>
          <SectionTitle>{d.nextIsUpcoming ? "Next match" : "Last match"}</SectionTitle>
          <ListCard>
            <Row first onPress={() => openSite(`/matches/${next.id}`)}
              left={<DateTile iso={next.match_date} />}
              title={`${nextTeam.name} vs ${next.opponent ?? "Opponent"}`}
              subtitle={
                <View style={{ gap: 6 }}>
                  <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>{longDate(next.match_date)}{next.venue ? `, ${next.venue}` : ""}</Text>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {next.status === "draft" && <Chip tone="gold">{d.nextIsUpcoming ? "Draft" : "Costs not finalized yet"}</Chip>}
                    {daysAway !== null && <Chip>{daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : `In ${daysAway} days`}</Chip>}
                  </View>
                </View>
              } />
          </ListCard>
        </>
      )}

      {d.activity.length > 0 && (
        <>
          <SectionTitle>Activity</SectionTitle>
          <ListCard label="Activity">
            {d.activity.map((r, i) => <ActivityItem key={`${r.kind}-${r.at}-${i}`} r={r} first={i === 0} />)}
          </ListCard>
        </>
      )}

      <SectionTitle right={d.access.canCreateTeam ? (
        <Pressable onPress={() => router.push("/team/new")} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 14 }}>+ New team</Text>
        </Pressable>
      ) : undefined}>My teams</SectionTitle>
      {s.active.length === 0 ? (
        <EmptyState title="No teams yet">
          {d.access.canCreateTeam
            ? "Captains: create your team and add your squad. Players: your team appears here once your captain adds your number."
            : "Your team appears here once your captain adds your number."}
        </EmptyState>
      ) : (
        <ListCard label="My teams">
          {s.active.map((t, i) => (
            <Row key={t.team_id} first={i === 0} testID={`home-team-${i}`} onPress={() => router.push(`/team/${t.team_id}`)}
              left={<TeamBadge name={t.team_name} size={42} logoUrl={d.teams.find((x) => x.id === t.team_id)?.logo_url} />}
              title={t.team_name}
              subtitle={
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
                  {t.pending > 0 && <Chip>{formatRupees(t.pending)} awaiting confirmation</Chip>}
                </View>
              }
              right={<TeamAmount owe={t.owe} owedToMe={t.owedToMe} holding={t.holding} />} />
          ))}
        </ListCard>
      )}
    </RefreshScreen>
  );
}

function Shortcut({ icon, label, onPress, count }: { icon: React.ComponentProps<typeof IconButton>["icon"]; label: string; onPress: () => void; count?: number }) {
  const c = useColors();
  return (
    <View style={{ alignItems: "center", gap: 6, width: 76 }}>
      <IconButton icon={icon} label={label} onPress={onPress} count={count ? String(count) : null} />
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12.5 }}>{label}</Text>
    </View>
  );
}

/** A match date as a small calendar tile: SAT / 22 / NOV. */
function DateTile({ iso }: { iso: string }) {
  const c = useColors();
  const d = new Date(iso + "T00:00:00");
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", o).format(d);
  return (
    <View style={{ width: 58, height: 66, borderRadius: 16, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }} accessibilityElementsHidden>
      <Text style={{ color: c.ctaInk, opacity: 0.7, fontSize: 10, fontFamily: font.semibold }}>{part({ weekday: "short" }).toUpperCase()}</Text>
      <Text style={{ color: c.ctaInk, fontSize: 26, fontFamily: font.regular }}>{part({ day: "numeric" })}</Text>
      <Text style={{ color: c.ctaInk, opacity: 0.7, fontSize: 10, fontFamily: font.semibold }}>{part({ month: "short" }).toUpperCase()}</Text>
    </View>
  );
}


/** One money event (src/app/dashboard/Activity.tsx). */
function ActivityItem({ r, first }: { r: ActivityRow; first: boolean }) {
  const c = useColors();
  const how = r.method ? paymentMethodLabel({ method: r.method, pay_app: r.pay_app }) : "";
  const v = {
    due: { icon: "baseball-outline", title: r.title ?? "Match", sub: `${r.team_name} · your share`, chip: null, color: c.owe,
      go: () => (r.match_id ? openSite(`/matches/${r.match_id}`) : router.push(`/team/${r.team_id}`)) },
    in_review: { icon: "time-outline", title: "You paid", sub: `${r.team_name}${how ? ` · ${how}` : ""}`, chip: <Chip tone="gold">In Review</Chip>,
      color: c.ink, go: () => openSite(`/teams/${r.team_id}/pay`) },
    paid: { icon: "checkmark", title: "Payment approved", sub: `${r.team_name}${how ? ` · ${how}` : ""}`, chip: <Chip tone="green">Paid</Chip>,
      color: c.pitch, go: () => openSite(`/teams/${r.team_id}/pay`) },
    not_received: { icon: "alert-circle-outline", title: "Marked not received", sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="red">Not received</Chip>, color: c.ink, go: () => openSite(`/teams/${r.team_id}/pay`) },
    paid_back: { icon: "arrow-down-outline", title: "Paid back to you", sub: r.team_name, chip: <Chip tone="green">Received</Chip>,
      color: c.pitch, go: () => openSite(`/teams/${r.team_id}/pay`) },
    to_approve: { icon: "wallet-outline", title: `${r.who ?? "A player"} paid`, sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="gold">To approve</Chip>, color: c.ink, go: () => openSite(`/teams/${r.team_id}/payments`) },
  }[r.kind];
  return (
    <Row first={first} onPress={v.go} chevron={false}
      left={<View style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: c.wash, alignItems: "center", justifyContent: "center" }}><Icon name={v.icon as never} /></View>}
      title={v.title} subtitle={v.sub}
      right={<View style={{ alignItems: "flex-end", gap: 4 }}><Text style={{ color: v.color, fontFamily: font.bold, fontSize: 16 }}>{formatRupees(r.amount_paise)}</Text>{v.chip}</View>} />
  );
}
