import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { longDate, todayIST } from "@shared/format";
import { formatRupees } from "@shared/money/split";
import { GRADE_LABELS, type Grade } from "@shared/money/payScore";
import { homeSummary } from "@shared/teams";
import { paymentMethodLabel } from "@shared/upi";
import { HeaderBell } from "@/components/HeaderBell";
import { TeamAmount } from "@/components/TeamAmount";
import {
  AlertIcon, ArrowDownLeftIcon, ArrowIcon, CATEGORY_META, CheckIcon, ChevronIcon, ClockIcon, CloseIcon, EyeIcon, EyeOffIcon, HistoryIcon,
  MegaphoneIcon, PeopleIcon, PlusIcon, WalletIcon,
} from "@/components/icons";
import {
  Amount, Avatar, Body, Card, Chip, EmptyState, GradeBadge, HeroAmount, IconWell, LabelMono, ListCard, Loading, ObsCard, ObsRule, PavilionScreen,
  Ring, Row, SectionTitle, Shortcut, SmallButton, T, TeamBadge, useCountUp,
} from "@/components/pavilion";
import { loadHome, type ActivityRow } from "@/lib/data";
import { keys } from "@/lib/query";
import { closeAnnouncement, closedAnnouncement } from "@/lib/seen";
import { obs, useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { useScreenTiming } from "@/lib/speed";

/** Colours for each team's slice of what you owe, on the dark card (as on the website). */
const SPLIT_COLOURS = ["#ff8fb8", "#7febc4", "#ffc978", "#8faeff", "#c79bff"];
const HIDE_KEY = "cs-hide-amounts";
const HALVES = ["M347.1 134.9A150 150 0 0 0 134.9 347.1Z", "M164.9 377.1A150 150 0 0 0 377.1 164.9Z"];
const BallIcon = CATEGORY_META.balls.icon;

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const todayLabel = () => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date());

/** Home (src/app/dashboard/page.tsx): the morning sky, what you owe on the dark card, shortcuts, your matches and teams. */
export default function Home() {
  const c = useColors();
  const q = useQuery({ queryKey: keys.home, queryFn: loadHome });
  useScreenTiming("/app/home", !!q.data, true);
  const [closedId, setClosedId] = useState<string | null | undefined>(undefined);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    closedAnnouncement().then(setClosedId);
    AsyncStorage.getItem(HIDE_KEY).then((v) => setHidden(v === "1")).catch(() => {});
  }, []);
  const owe = q.data ? homeSummary(q.data.dues, q.data.teams, q.data.myId).owe : 0;
  const shownOwe = useCountUp(owe);

  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const fullName = d.profile?.full_name ?? "";
  const s = homeSummary(d.dues, d.teams, d.myId);
  const payPath = s.owing.length === 1 ? `/team/${s.owing[0].team_id}/pay` : "/payments";
  const inReviewTotal = [...d.inReview.values()].reduce((a, b) => a + b, 0);
  const reviewPath = d.inReview.size === 1 ? `/team/${[...d.inReview.keys()][0]}/payments` : "/payments";
  const next = d.next;
  const nextTeam = next ? d.teams.find((t) => t.id === next.team_id) : undefined;
  const daysAway = next && d.nextIsUpcoming ? Math.round((Date.parse(next.match_date) - Date.parse(todayIST())) / 86400000) : null;
  const grade = d.profile?.pay_grade ?? null;
  const toggleHidden = () => {
    const v = !hidden;
    setHidden(v);
    void (v ? AsyncStorage.setItem(HIDE_KEY, "1") : AsyncStorage.removeItem(HIDE_KEY)).catch(() => {});
  };
  const money = (p: number) => (hidden ? "••••" : formatRupees(p));
  // Shortcuts under the card: only the ones that do something for this person (max 4, as on the website).
  const shortcuts = [
    s.owe > 0 && { label: "Pay", icon: <WalletIcon size={22} />, go: () => router.push(payPath as never) },
    { label: "History", icon: <HistoryIcon size={22} />, go: () => router.push("/payments") },
    inReviewTotal > 0 && { label: "Approve", icon: <CheckIcon size={22} />, badge: inReviewTotal, go: () => router.push(reviewPath as never) },
    d.managed.length > 0 && { label: "New match", icon: <PlusIcon size={22} />, go: () => router.push("/new") },
    { label: "Teams", icon: <PeopleIcon size={22} />, go: () => router.push("/teams") },
  ].filter(Boolean).slice(0, 4) as { label: string; icon: React.ReactNode; badge?: number; go: () => void }[];

  return (
    <PavilionScreen testID="home-screen" onRefresh={() => q.refetch()} skyHeight={340}>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 96 }}>
        <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Svg width={24} height={24} viewBox="0 0 512 512">{HALVES.map((p) => <Path key={p} d={p} fill={c.ink} />)}</Svg>
            <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 19, letterSpacing: -0.4 }}>CricSplit</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <HeaderBell />
            <Pressable onPress={() => router.push("/profile")} accessibilityRole="button" testID="home-avatar"
              accessibilityLabel={`Your profile. Form: ${grade ? GRADE_LABELS[grade as Grade] : "new, no history yet"}. ${s.settledPct}% settled`}>
              <Ring pct={s.settledPct} size={48} width={3} color={c.pitch} track={c.line}>
                <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.chalk, alignItems: "center", justifyContent: "center" }}>
                  <Avatar name={fullName || "?"} src={d.profile?.avatar_url} size={36} />
                </View>
              </Ring>
              <View style={{ position: "absolute", right: -4, bottom: -4, borderRadius: 12, borderWidth: 2, borderColor: c.chalk }}>
                <GradeBadge grade={grade} size={20} />
              </View>
            </Pressable>
          </View>
        </View>
        <LabelMono color={c.dark ? "rgba(242,244,247,0.7)" : "rgba(11,15,20,0.7)"} style={{ marginTop: 16 }}>{todayLabel()}</LabelMono>
        <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 31, lineHeight: 34, letterSpacing: -0.9, marginTop: 4 }}>
          {greeting()},{"\n"}<Text style={{ fontFamily: font.light }}>{fullName.split(" ")[0] || "there"}</Text>
        </Text>
      </View>

      <Body>
        <ObsCard testID="home-card">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <LabelMono color={obs.muted}>{s.owe > 0 ? "You owe" : "You owe nothing"}{s.owing.length > 1 ? ` · ${s.owing.length} teams` : ""}</LabelMono>
            <Pressable onPress={toggleHidden} accessibilityRole="button" accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"} hitSlop={10}>
              {hidden ? <EyeOffIcon size={19} color={obs.muted} /> : <EyeIcon size={19} color={obs.muted} />}
            </Pressable>
          </View>
          <View style={{ marginTop: 10 }}>
            <HeroAmount paise={shownOwe} size={50} color={s.owe > 0 ? obs.ink : obs.pitch} hidden={hidden} testID="home-owe" />
          </View>
          {s.owing.length > 1 && (
            <>
              <View style={{ flexDirection: "row", height: 6, gap: 4, marginTop: 16 }} accessibilityElementsHidden>
                {s.owing.map((t, i) => <View key={t.team_id} style={{ flex: t.owe, borderRadius: 3, backgroundColor: SPLIT_COLOURS[i % SPLIT_COLOURS.length] }} />)}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4, marginTop: 10 }}>
                {s.owing.slice(0, 3).map((t, i) => (
                  <View key={t.team_id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: SPLIT_COLOURS[i % SPLIT_COLOURS.length] }} />
                    <T style={{ color: obs.muted, fontSize: 13 }}>{t.team_name} </T>
                    <Amount text={money(t.owe)} color={obs.ink} size={13} />
                  </View>
                ))}
                {s.owing.length > 3 && <T style={{ color: obs.muted, fontSize: 13 }}>and {s.owing.length - 3} more</T>}
              </View>
            </>
          )}
          {s.owedAll > 0 && (
            <View style={{ marginTop: 16 }}>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.15)", overflow: "hidden" }}
                accessibilityRole="progressbar" accessibilityLabel="Settled" accessibilityValue={{ min: 0, max: 100, now: s.settledPct }}>
                <View style={{ width: `${s.settledPct}%`, height: "100%", borderRadius: 2, backgroundColor: "#fff" }} />
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                <T style={{ color: obs.muted, fontSize: 12, fontFamily: font.medium, textTransform: "capitalize" }}>{money(s.paidAll)} paid so far</T>
                <T style={{ color: obs.muted, fontSize: 12, fontFamily: font.medium, textTransform: "capitalize" }}>{s.settledPct}% settled</T>
              </View>
            </View>
          )}
          {s.myInReview > 0 && (
            <View style={{ marginTop: 12, flexDirection: "row", gap: 8, backgroundColor: obs.goldSoft, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 }}>
              <ClockIcon size={16} color={obs.goldInk} />
              <T style={{ flex: 1, color: obs.goldInk, fontSize: 14, fontFamily: font.medium }}>{`${money(s.myInReview)} you've paid is In Review. Your payment time is locked.`}</T>
            </View>
          )}
          {(s.holding > 0 || s.owedToMe > 0) && (
            <View style={{ marginTop: 12, backgroundColor: obs.turf, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 }}>
              <T style={{ color: obs.pitch, fontSize: 14, fontFamily: font.medium }}>
                {`${s.holding > 0 ? `You're holding ${money(s.holding)} of team money. ` : ""}${s.owedToMe > 0 ? `Your teams owe you ${money(s.owedToMe)}.` : ""}${payBackLine(d.payBack)}`.trim()}
              </T>
            </View>
          )}
          <ObsRule />
          {s.owe > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <T numberOfLines={1} style={{ flex: 1, color: obs.muted, fontSize: 13 }}>{s.owing.length === 1 ? `To ${s.owing[0].team_name}` : "All teams in one go"}</T>
              <Pressable onPress={() => router.push(payPath as never)} accessibilityRole="button" testID="home-pay"
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#ffffff", borderRadius: 999, paddingHorizontal: 20, minHeight: 46,
                  transform: [{ scale: pressed ? 0.97 : 1 }], shadowColor: "#000", shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 6 })}>
                <T style={{ color: "#0b0f14", fontFamily: font.semibold, fontSize: 15 }}>{hidden ? "Pay now" : `Pay ${formatRupees(s.owe)} now`}</T>
                <ArrowIcon size={16} color="#0b0f14" strokeWidth={2.2} />
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <CheckIcon size={16} color={obs.pitch} strokeWidth={2.4} />
              <T style={{ color: obs.pitch, fontFamily: font.semibold, fontSize: 14 }}>All square. Nothing to pay.</T>
            </View>
          )}
        </ObsCard>

        {shortcuts.length > 1 && (
          <View accessibilityLabel="Shortcuts" style={{ flexDirection: "row", justifyContent: "space-around", marginTop: 22 }}>
            {shortcuts.map((x) => <Shortcut key={x.label} icon={x.icon} label={x.label} badge={x.badge} onPress={x.go} testID={`shortcut-${x.label}`} />)}
          </View>
        )}

        {d.announcement && closedId !== undefined && closedId !== d.announcement.id && (
          <Card style={{ marginTop: 20, padding: 16, borderColor: c.goldLine, backgroundColor: c.goldSoft }} testID="announcement">
            <View style={{ flexDirection: "row", gap: 12 }}>
              <IconWell bg={c.card} size={40} radius={14}><MegaphoneIcon size={19} color={c.goldInk} /></IconWell>
              <View style={{ flex: 1, gap: 3 }}>
                <T style={{ color: c.goldInk, fontFamily: font.semibold }}>{d.announcement.title}</T>
                <T style={{ color: c.goldInk, fontSize: 14, lineHeight: 20 }}>{d.announcement.body}</T>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close announcement" hitSlop={12}
                onPress={() => { const id = d.announcement!.id; setClosedId(id); void closeAnnouncement(id); }}>
                <CloseIcon size={18} color={c.goldInk} />
              </Pressable>
            </View>
          </Card>
        )}

        {inReviewTotal > 0 && (
          <GoldCard count={inReviewTotal} title="Payments In Review" text="Check your account and approve, or mark not received."
            onPress={() => router.push(reviewPath as never)} testID="in-review-card" />
        )}
        {d.questioned.length > 0 && (
          <GoldCard count={d.questioned.length} title="Extra cost questioned"
            text={`${d.questioned[0].team_name}: ${d.questioned[0].reason}. Answer, correct or cancel it.`}
            onPress={() => router.push(`/match/${d.questioned[0].match_id}`)} />
        )}

        {next && nextTeam && (
          <>
            <SectionTitle right={<Pressable onPress={() => router.push(`/team/${next.team_id}`)} hitSlop={8}><Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>All matches</Text></Pressable>}>
              {d.nextIsUpcoming ? "Next match" : "Last match"}
            </SectionTitle>
            <Card>
              <Pressable onPress={() => router.push(`/match/${next.id}`)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14 }}>
                <DateTile iso={next.match_date} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 17 }}>{nextTeam.name} vs {next.opponent ?? "Opponent"}</T>
                  <T numberOfLines={1} style={{ color: c.muted, fontSize: 13.5 }}>{longDate(next.match_date)}{next.venue ? `, ${next.venue}` : ""}</T>
                  <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
                    {next.status === "draft" && <Chip tone="gold">{d.nextIsUpcoming ? "Draft" : "Costs not finalized yet"}</Chip>}
                    {daysAway !== null && <Chip>{daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : `In ${daysAway} days`}</Chip>}
                  </View>
                </View>
                <ChevronIcon size={18} color={c.muted} />
              </Pressable>
            </Card>
          </>
        )}

        {d.activity.length > 0 && <Activity rows={d.activity} money={money} />}

        <SectionTitle right={d.access.canCreateTeam ? <SmallButton title="New team" icon={<PlusIcon size={16} />} onPress={() => router.push("/team/new")} testID="home-new-team" /> : undefined}>
          My teams
        </SectionTitle>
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
                subtitle={(t.role !== "player" || t.pending > 0) ? (
                  <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
                    {t.role !== "player" && <Chip tone="gold">{t.role === "captain" ? "Captain" : "Treasurer"}</Chip>}
                    {t.pending > 0 && <Chip>{formatRupees(t.pending)} awaiting confirmation</Chip>}
                  </View>
                ) : undefined}
                right={hidden ? <Amount text="••••" /> : <TeamAmount owe={t.owe} owedToMe={t.owedToMe} holding={t.holding} />} />
            ))}
          </ListCard>
        )}
      </Body>
    </PavilionScreen>
  );
}

/** The gold attention cards (Payments In Review, Extra cost questioned). */
function GoldCard({ count, title, text, onPress, testID }: { count: number; title: string; text: string; onPress: () => void; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={({ pressed }) => ({ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, borderWidth: 1, borderColor: c.goldLine,
        backgroundColor: c.goldSoft, paddingHorizontal: 16, paddingVertical: 14, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      <View style={{ minWidth: 36, height: 36, paddingHorizontal: 8, borderRadius: 18, backgroundColor: c.ball, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontFamily: font.bold, fontSize: 16 }}>{count}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ color: c.goldInk, fontFamily: font.semibold, textTransform: "capitalize" }}>{title}</T>
        <T numberOfLines={2} style={{ color: c.goldInk, fontSize: 14 }}>{text}</T>
      </View>
      <ChevronIcon size={18} color={c.goldInk} />
    </Pressable>
  );
}

/** A match date as a small calendar tile: SAT / 22 / NOV. */
function DateTile({ iso }: { iso: string }) {
  const c = useColors();
  const d = new Date(iso + "T00:00:00");
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", o).format(d);
  return (
    <View style={{ width: 64, height: 68, borderRadius: 16, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }} accessibilityElementsHidden>
      <LabelMono color={c.ctaInk} style={{ fontSize: 10, opacity: 0.7 }}>{part({ weekday: "short" })}</LabelMono>
      <Text style={{ color: c.ctaInk, fontSize: 30, lineHeight: 33, fontFamily: font.regular, letterSpacing: -0.6 }}>{part({ day: "numeric" })}</Text>
      <LabelMono color={c.ctaInk} style={{ fontSize: 10, opacity: 0.7 }}>{part({ month: "short" })}</LabelMono>
    </View>
  );
}

const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
function dayLabel(key: string, today: string, yesterday: string) {
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(key + "T00:00:00Z"));
}

/** Home's Activity (src/app/dashboard/Activity.tsx): your latest money events, grouped by day (India time). */
function Activity({ rows, money }: { rows: ActivityRow[]; money: (p: number) => string }) {
  const c = useColors();
  const [now] = useState(() => Date.now());
  const today = dayKey(new Date(now).toISOString());
  const yesterday = dayKey(new Date(now - 86400000).toISOString());
  const groups: { key: string; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const key = dayKey(r.at);
    const g = groups[groups.length - 1];
    if (g && g.key === key) g.rows.push(r);
    else groups.push({ key, rows: [r] });
  }
  return (
    <>
      <SectionTitle right={<Pressable onPress={() => router.push("/payments")} hitSlop={8}><Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 14 }}>See all</Text></Pressable>}>Activity</SectionTitle>
      <Card style={{ paddingHorizontal: 16 }}>
        {groups.map((g, gi) => (
          <View key={g.key} style={gi ? { borderTopWidth: 1, borderTopColor: c.line } : undefined}>
            <LabelMono style={{ paddingTop: 14, paddingBottom: 4 }}>{dayLabel(g.key, today, yesterday)}</LabelMono>
            {g.rows.map((r, i) => <ActivityItem key={`${r.kind}-${r.at}-${i}`} r={r} first={i === 0} money={money} />)}
          </View>
        ))}
      </Card>
    </>
  );
}

function ActivityItem({ r, first, money }: { r: ActivityRow; first: boolean; money: (p: number) => string }) {
  const c = useColors();
  const how = r.method ? paymentMethodLabel({ method: r.method, pay_app: r.pay_app }) : "";
  const v = {
    due: { icon: <BallIcon size={20} />, title: r.title ?? "Match", sub: `${r.team_name} · your share`, chip: null, color: c.owe,
      go: () => router.push(r.match_id ? `/match/${r.match_id}` : `/team/${r.team_id}`) },
    in_review: { icon: <ClockIcon size={20} />, title: "You paid", sub: `${r.team_name}${how ? ` · ${how}` : ""}`, chip: <Chip tone="gold">In Review</Chip>,
      color: c.ink, go: () => router.push(`/team/${r.team_id}/pay`) },
    paid: { icon: <CheckIcon size={20} />, title: "Payment approved", sub: `${r.team_name}${how ? ` · ${how}` : ""}`, chip: <Chip tone="green">Paid</Chip>,
      color: c.pitch, go: () => router.push(`/team/${r.team_id}/pay`) },
    not_received: { icon: <AlertIcon size={20} />, title: "Marked not received", sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="red">Not received</Chip>, color: c.ink, go: () => router.push(`/team/${r.team_id}/pay`) },
    paid_back: { icon: <ArrowDownLeftIcon size={20} />, title: "Paid back to you", sub: r.team_name, chip: <Chip tone="green">Received</Chip>,
      color: c.pitch, go: () => router.push(`/team/${r.team_id}/pay`) },
    to_approve: { icon: <WalletIcon size={20} />, title: `${r.who ?? "A player"} paid`, sub: `${r.team_name}${how ? ` · ${how}` : ""}`,
      chip: <Chip tone="gold">To approve</Chip>, color: c.ink, go: () => router.push(`/team/${r.team_id}/payments`) },
  }[r.kind];
  return (
    <Pressable onPress={v.go} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 12,
      borderTopWidth: first ? 0 : 1, borderTopColor: c.line, opacity: pressed ? 0.7 : 1 })}>
      <IconWell>{v.icon}</IconWell>
      <View style={{ flex: 1 }}>
        <T numberOfLines={1} style={{ fontFamily: font.semibold }}>{v.title}</T>
        <T numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>{v.sub}</T>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Amount text={money(r.amount_paise)} color={v.color} size={16} />
        {v.chip}
      </View>
    </Pressable>
  );
}

/** Who pays him back (W9): "Rahul will pay you back once the others have paid.", or each team's collector. */
function payBackLine(rows: { team_name: string; collector: string }[]) {
  if (rows.length === 1) return ` ${rows[0].collector} will pay you back once the others have paid.`;
  if (rows.length > 1) return ` Each team's collector pays you back: ${rows.map((r) => `${r.collector} (${r.team_name})`).join(", ")}.`;
  return "";
}
