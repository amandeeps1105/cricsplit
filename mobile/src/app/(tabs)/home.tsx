import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { dayAndWeekday, homeGreeting, shortDate, todayIST } from "@shared/format";
import { paidCount, type MatchLite } from "@shared/matches";
import { formatRupees } from "@shared/money/split";
import { GRADE_LABELS, type Grade } from "@shared/money/payScore";
import { collectorOf, homeSummary, ROLE_LABEL } from "@shared/teams";
import { ActivityList } from "@/components/ActivityList";
import { HeaderBell } from "@/components/HeaderBell";
import { Board, dateParts, Ground, GroundHead, GroundSheet, PhotoAmount, PhotoButton, TeamMark, Ticket, TicketStub, useU, type BoardFact } from "@/components/ground";
import { CheckIcon, ChevronIcon, ClockIcon, CloseIcon, EyeIcon, EyeOffIcon, MegaphoneIcon } from "@/components/icons";
import { Avatar, Button, Card, Chip, EmptyState, GradeBadge, IconWell, Loading, PavilionScreen, SectionTitle, T, TeamBadge, teamInitials } from "@/components/pavilion";
import { Sheet } from "@/components/Sheet";
import { WelcomeTour } from "@/components/WelcomeTour";
import { loadHome } from "@/lib/data";
import { tap } from "@/lib/haptics";
import { keys } from "@/lib/query";
import { closeAnnouncement, closedAnnouncement } from "@/lib/seen";
import { useScreenTiming } from "@/lib/speed";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const HIDE_KEY = "cs-hide-amounts";
const HALVES = ["M347.1 134.9A150 150 0 0 0 134.9 347.1Z", "M164.9 377.1A150 150 0 0 0 377.1 164.9Z"];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "Today", "Tomorrow", "In 5 days". */
const whenText = (days: number) => (days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`);

/**
 * Home (website src/app/dashboard/page.tsx, Under Lights): the stadium with the greeting and the one amount that matters (what
 * your players owe, or what you owe), the scoreboard strip and one main button; then what's waiting, the next match as a ticket,
 * money team by team, activity and your teams.
 */
export default function Home() {
  const c = useColors();
  const u = useU();
  const q = useQuery({ queryKey: keys.home, queryFn: loadHome });
  useScreenTiming("/app/home", !!q.data, true);
  const [closedId, setClosedId] = useState<string | null | undefined>(undefined);
  const [hidden, setHidden] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  useEffect(() => {
    closedAnnouncement().then(setClosedId);
    AsyncStorage.getItem(HIDE_KEY).then((v) => setHidden(v === "1")).catch(() => {});
  }, []);

  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const today = todayIST();
  const greeting = homeGreeting();
  const firstName = (d.profile?.full_name ?? "").split(" ")[0] || "there";
  const grade = d.profile?.pay_grade ?? null;
  const toggleHidden = () => {
    tap();
    const v = !hidden;
    setHidden(v);
    void (v ? AsyncStorage.setItem(HIDE_KEY, "1") : AsyncStorage.removeItem(HIDE_KEY)).catch(() => {});
  };
  const money = (p: number) => (hidden ? "••••" : formatRupees(p));

  const inReviewTotal = [...d.inReview.values()].reduce((a, b) => a + b, 0);
  const reviewPath = d.inReview.size === 1 ? `/team/${[...d.inReview.keys()][0]}/payments` : "/payments";
  const { rows, owe, myInReview, owing, owedAll, settledAll, settledPct, holding, active } = homeSummary(d.dues, d.teams, d.myId);
  const teamById = new Map(d.teams.map((t) => [t.id, t]));
  // Two teams with the same name say whose they are (W31).
  const named = (id: string, name: string) => `${name}${d.sameName.has(id) ? ` (${d.sameName.get(id)!.text})` : ""}`;
  const squadOf = (id: string) => (d.rosters.get(id) ?? []).filter((r) => r.member_status === "active").length;
  const collectorName = (id: string) => {
    const t = teamById.get(id);
    return t ? d.rosters.get(id)?.find((r) => r.player_id === collectorOf(t))?.full_name.split(" ")[0] ?? null : null;
  };
  const owedRows = rows.filter((r) => r.owedToMe > 0 && !r.collects);
  const holdingRows = rows.filter((r) => r.holding > 0);
  const collectorOwed = rows.filter((r) => r.owedToMe > 0 && r.collects);
  const payPath = owing.length === 1 ? `/team/${owing[0].team_id}/pay` : "/payments";
  // What's In Review is already sent, so Pay asks only for the rest (owner, 16 Dec 2026).
  const leftToPay = owe - myInReview;
  const allInReview = owe > 0 && leftToPay <= 0;

  // What the players of the teams he runs still owe.
  const toRemind = d.collecting.filter((x) => x.toCollect > 0);
  const toCollect = toRemind.reduce((s, x) => s + x.toCollect, 0);
  const yetToPay = toRemind.reduce((s, x) => s + x.owing.length, 0);
  /** Something to collect: Home opens on what his players owe. Otherwise on his own position. */
  const captainView = toCollect > 0;

  const next = d.next;
  const last = d.last;
  const daysTo = (m: MatchLite) => Math.round((Date.parse(m.match_date) - Date.parse(today)) / 86400000);

  // Which match(es) the debt is for, when it's one team: "Office XI, for the Infosys match".
  const unpaidIn = (teamId: string) => [...(d.owingProgress.get(teamId) ?? [])].filter(([, p]) => (p.my_left_paise ?? 0) > 0).map(([id]) => id);
  const matchOf = (id: string) => d.recentMatches.find((m) => m.id === id);
  const owedMatches = owing.length === 1 ? unpaidIn(owing[0].team_id) : [];
  const owedMatch = owedMatches.length === 1 ? matchOf(owedMatches[0]) : undefined;
  const owedFor = (teamId: string) => {
    const ids = unpaidIn(teamId);
    const m = ids.length === 1 ? matchOf(ids[0]) : undefined;
    return m ? `${m.opponent ? `vs ${m.opponent}, ` : ""}${shortDate(m.match_date)}` : ids.length > 1 ? `${ids.length} matches` : "Tap to pay";
  };
  const whyPath = owing.length > 1 ? "/payments" : owedMatches.length === 1 ? `/match/${owedMatches[0]}` : owing.length === 1 ? `/team/${owing[0].team_id}` : "/payments";

  const hero = captainView
    ? { label: "Your players owe", amount: toCollect,
        sub: `${toRemind.length === 1 ? named(toRemind[0].team.id, toRemind[0].team.name) : plural(toRemind.length, "team")}, ${plural(yetToPay, "player")} yet to pay` }
    : allInReview
      ? { label: "Your payment is In Review", amount: owe, sub: "Your payment time is locked." }
      : owe > 0
        ? { label: "You owe", amount: owe,
            sub: owing.length > 1 ? `${owing.length} teams`
              : `${named(owing[0].team_id, owing[0].team_name)}${owedMatch?.opponent ? `, for the ${owedMatch.opponent} match` : owedMatches.length > 1 ? `, for ${owedMatches.length} matches` : ""}` }
        : { label: "You owe nothing", amount: 0, sub: null };

  // The scoreboard strip: up to three facts. Nothing scheduled: no match there (owner, 24 Dec 2026).
  const form: BoardFact = { label: "Your Form", value: grade ?? "New", onPress: () => router.push("/profile?open=form" as never), testID: "board-form" };
  const nextFact: BoardFact | null = next ? { label: "Next Match", value: whenText(daysTo(next)), onPress: () => router.push(`/match/${next.id}`), testID: "board-next" } : null;
  const facts = (captainView
    ? [
        { label: "To Approve", value: inReviewTotal > 0 ? plural(inReviewTotal, "payment") : "None", onPress: () => router.push(reviewPath as never), testID: "board-approve" },
        nextFact,
        owe > 0 ? { label: "You Owe", value: money(owe), onPress: () => router.push(payPath as never), testID: "board-owe" }
          : holding > 0 ? { label: "You Hold", value: money(holding), onPress: () => router.push((holdingRows.length === 1 ? `/team/${holdingRows[0].team_id}/payments` : "/payments") as never) }
          : form,
      ]
    : [
        nextFact,
        form,
        last && d.lastProgress && d.lastProgress.players_due > 0
          ? { label: last.opponent ? `vs ${last.opponent}` : "Last Match", value: paidCount(d.lastProgress), onPress: () => router.push(`/match/${last.id}`) } : null,
      ]).filter(Boolean) as BoardFact[];

  // One clear main button, and one quieter one beside it.
  const remindTeams = toRemind.map((x) => ({ id: x.team.id, name: x.team.name, logo_url: x.team.logo_url, owing: x.owing.length, label: d.sameName.get(x.team.id)?.text }));
  const remind = (glass: boolean) => (
    <PhotoButton key="remind" title="Remind" glass={glass} testID="home-remind"
      onPress={() => (remindTeams.length === 1 ? router.push(`/team/${remindTeams[0].id}?tab=dues` as never) : setRemindOpen(true))} />
  );
  const approve = inReviewTotal > 0 ? <PhotoButton key="approve" title={`Approve ${plural(inReviewTotal, "payment")}`} onPress={() => router.push(reviewPath as never)} testID="home-approve" /> : null;
  const pay = leftToPay > 0 ? <PhotoButton key="pay" title={hidden ? "Pay" : `Pay ${formatRupees(leftToPay)}`} onPress={() => router.push(payPath as never)} testID="home-pay" /> : null;
  const buttons = captainView
    ? (approve || pay ? [approve ?? pay, remind(true)] : [remind(false)])
    : owe > 0
      ? [pay ?? <InReviewButton key="in-review" />, <PhotoButton key="why" title="See why" glass onPress={() => router.push(whyPath as never)} testID="home-why" />]
      // Nothing to pay or approve: a captain has the + in the bottom bar for a new match (owner, 24 Dec 2026).
      : approve ? [approve]
      : d.managed.length === 0 && active.length > 0 ? [<View key="yours" style={{ flex: 1, flexDirection: "row" }}><PhotoButton title="Your payments" glass onPress={() => router.push("/payments")} /></View>]
      : [];

  // Money between him and his teams, team by team. One team he owes is already the big amount above.
  const showOwing = owing.length > 0 && (captainView || owing.length > 1);
  const moneyRows = [
    ...owedRows.map((r) => ({ id: `back-${r.team_id}`, team: r, path: `/team/${r.team_id}`, amount: r.owedToMe, title: "owes you",
      sub: `${collectorName(r.team_id) ?? "The collector"} will pay you back once the others have paid.` })),
    ...collectorOwed.map((r) => ({ id: `self-${r.team_id}`, team: r, path: `/team/${r.team_id}`, amount: r.owedToMe, title: "owes you",
      sub: "You collect this team's money. It's covered as players pay." })),
    ...(showOwing ? owing.map((r) => ({ id: `owe-${r.team_id}`, team: r, path: `/team/${r.team_id}/pay`, amount: r.owe, title: "you owe",
      sub: `${owedFor(r.team_id)}${r.pending > 0 ? `. ${money(r.pending)} In Review` : ""}` })) : []),
    ...holdingRows.map((r) => ({ id: `hold-${r.team_id}`, team: r, path: `/team/${r.team_id}/payments`, amount: r.holding, title: "you hold",
      sub: "You're holding this team's money." })),
  ];
  const moneyTitle = owedRows.length + collectorOwed.length > 0 ? "Money Back to You" : showOwing ? "What You Owe" : "Team Money";

  const matchTicket = (m: MatchLite & { players: number }, isNext: boolean) => {
    const p = isNext ? undefined : d.lastProgress;
    const runs = d.managed.some((t) => t.id === m.team_id);
    const team = teamById.get(m.team_id);
    const collects = !!team && collectorOf(team) === d.myId;
    const share = p?.my_share_paise ?? 0;
    const status = m.status === "draft" ? (isNext ? (runs ? "Draft, not shared yet" : "Costs come later.") : "Costs not finalized yet") : null;
    const paid = (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <T style={{ color: "rgba(255,255,255,0.85)", fontSize: 13 }}>Paid</T>
        <View style={{ width: 15, height: 15, borderRadius: 8, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><CheckIcon size={11} strokeWidth={3.2} color={c.accent2} /></View>
      </View>
    );
    const line = (text: string) => <T style={{ color: c.ink, opacity: 0.82, fontSize: 14, lineHeight: 20 }}>{text}</T>;
    return (
      <Ticket look={isNext ? "team" : "bat"} testID={isNext ? "next-match" : "last-match"} onPress={() => router.push(`/match/${m.id}`)}
        accessibilityLabel={`${team?.name ?? "Your team"} vs ${m.opponent ?? "Opponent"}, ${dayAndWeekday(m.match_date)}`}
        mark={isNext ? <TeamMark initials={teamInitials(team?.name ?? "Your team")} logoUrl={team?.logo_url} /> : undefined}
        title={<>{team?.name ?? "Your team"} <Text style={{ fontSize: 16, color: c.muted }}>vs</Text> {m.opponent ?? "Opponent"}</>}
        stub={!isNext && share > 0 && p
          ? <TicketStub amount top="Your share" main={money(share)}
              bottom={collects ? paidCount(p) : (p.my_left_paise ?? 0) <= 0 ? paid : p.my_in_review ? "In Review" : "Not paid"} />
          : <TicketStub {...dateParts(m.match_date)} />}>
        {m.venue ? line(m.venue) : null}
        {line(dayAndWeekday(m.match_date))}
        {isNext ? line(`${whenText(daysTo(m))}${status ? `. ${status}` : ""}`) : null}
        {!isNext && m.players > 0 ? line(`Players : ${m.players}`) : null}
        {!isNext && status ? line(status) : null}
      </Ticket>
    );
  };
  const allMatches = (m: MatchLite) => (
    <Pressable onPress={() => router.push(`/team/${m.team_id}`)} hitSlop={8} accessibilityRole="link">
      <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15 }}>All Matches</Text>
    </Pressable>
  );
  // The captain's Home keeps to what's next; his last match shows when nothing is coming up.
  const showLast = !!last && (!captainView || !next);
  const canStart = d.access.canCreateTeam || d.access.canAskForTeam;

  return (
    <PavilionScreen testID="home-screen" onRefresh={() => q.refetch()} skyHeight={0}>
      {/* A new player's three quick slides, once on this phone (website WelcomeTour; joined in the last 14 days). */}
      <WelcomeTour joinedAt={d.profile?.history_consent_at ?? null} />
      {/* Without buttons the top is shorter: a smaller `room` keeps the floodlight off the amount on narrow phones. */}
      <Ground photo="stadium" height={141.54} room={buttons.length ? 132 : 114} soft testID="home-ground" top={<>
        <GroundHead space={[0, 0]}
          start={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 }}>
              <Svg width={26} height={26} viewBox="0 0 512 512">{HALVES.map((p) => <Path key={p} d={p} fill={c.ink} />)}</Svg>
              <View style={{ flexShrink: 1 }}>
                <Text numberOfLines={1} style={{ color: c.ink, fontFamily: font.bold, fontSize: 18, letterSpacing: -0.4, lineHeight: 22 }}>CricSplit</Text>
                <T numberOfLines={1} testID="home-date" style={{ fontSize: 13, fontFamily: font.medium, opacity: 0.8 }}>{greeting.date}</T>
              </View>
            </View>
          }
          bell={<HeaderBell />}
          actions={
            <Pressable onPress={() => { tap(); router.push("/profile"); }} accessibilityRole="button" testID="home-avatar"
              accessibilityLabel={`Your profile. Form: ${grade ? GRADE_LABELS[grade as Grade] : "new, no history yet"}. ${settledPct}% settled`}
              style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }],
                backgroundColor: c.dark ? "rgba(16,24,34,0.55)" : "rgba(255,255,255,0.55)", borderWidth: 1, borderColor: c.dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)" })}>
              {d.profile?.avatar_url
                ? <Avatar name={d.profile.full_name} src={d.profile.avatar_url} size={40} />
                : <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 14 }}>{initials(d.profile?.full_name ?? "")}</Text>}
              {grade ? <View style={{ position: "absolute", right: -2, top: -2 }}><GradeBadge grade={grade} size={20} /></View> : null}
            </Pressable>
          }>
          <View style={{ paddingTop: 6 }}>
            <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.light, fontSize: 18, letterSpacing: -0.4 }}>
              {greeting.hello},{"\n"}<Text style={{ fontFamily: font.bold, fontSize: 29, lineHeight: 33, letterSpacing: -1 }}>{firstName}</Text>
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 2, marginBottom: -6, zIndex: 1 }}>
              <T testID="home-label" style={{ fontSize: 15, fontFamily: font.medium, opacity: 0.8, flexShrink: 1 }}>{hero.label}</T>
              <Pressable onPress={toggleHidden} accessibilityRole="button" accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"} hitSlop={10}
                style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }} testID="hide-amounts">
                {hidden ? <EyeOffIcon size={19} color={c.muted} /> : <EyeIcon size={19} color={c.muted} />}
              </Pressable>
            </View>
            <PhotoAmount paise={hero.amount} max={62} hidden={hidden} testID="home-amount" />
            {/* Owing nothing says it all, and a line here would sit on the floodlight (owner, 28 Dec 2026). */}
            {hero.sub ? <T style={{ marginTop: 2, fontSize: 16, fontFamily: font.medium, opacity: 0.85 }}>{hero.sub}</T> : null}
          </View>
        </GroundHead>
        <View style={{ height: Math.max(0, u * 90 - 200) }} />
        <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
          {facts.length ? <Board facts={facts} /> : null}
          {buttons.length ? <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }} testID="home-actions">{buttons}</View> : null}
        </View>
      </>}>
        <GroundSheet grass>
          {d.announcement && closedId !== undefined && closedId !== d.announcement.id && (
            <Card style={{ marginBottom: 12, padding: 16, borderColor: c.goldLine, backgroundColor: c.goldSoft }} testID="announcement">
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

          {myInReview > 0 && !allInReview && (
            <Card style={{ marginBottom: 12, paddingHorizontal: 16, paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 12 }} testID="home-my-review">
              <IconWell size={40} radius={14}><ClockIcon size={20} /></IconWell>
              <T style={{ flex: 1, fontSize: 15 }}><T style={{ fontFamily: font.semibold, fontSize: 15 }}>{money(myInReview)}</T> you&apos;ve paid is In Review. Your payment time is locked.</T>
            </Card>
          )}

          {inReviewTotal > 0 && (
            <Notice count={inReviewTotal} title={inReviewTotal === 1 ? "Payment In Review" : "Payments In Review"} testID="in-review-card"
              onPress={() => router.push(reviewPath as never)}>Check your account and approve, or mark not received.</Notice>
          )}
          {d.questioned.length > 0 && (
            <Notice count={d.questioned.length} title="Extra cost questioned" onPress={() => router.push(`/match/${d.questioned[0].match_id}`)}>
              {`${d.questioned[0].team_name}: ${d.questioned[0].reason}. Answer, correct or cancel it.`}
            </Notice>
          )}

          {next ? <><SectionTitle first right={allMatches(next)}>Next Match</SectionTitle>{matchTicket(next, true)}</> : null}
          {showLast && last ? <><SectionTitle first={!next} right={!next ? allMatches(last) : undefined}>Last Match</SectionTitle>{matchTicket(last, false)}</> : null}

          {moneyRows.length > 0 && (
            <>
              <SectionTitle>{moneyTitle}</SectionTitle>
              <Card style={{ paddingHorizontal: 18 }} testID="home-money">
                {moneyRows.map((r, i) => (
                  <Pressable key={r.id} onPress={() => { tap(); router.push(r.path as never); }} accessibilityRole="button"
                    style={({ pressed }) => ({ minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.7 : 1,
                      borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
                    <TeamBadge name={r.team.team_name} size={46} logoUrl={teamById.get(r.team.team_id)?.logo_url} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T style={{ fontFamily: font.semibold }}>
                        {r.title === "you owe" ? "You owe " : r.title === "you hold" ? "You hold money for " : ""}{named(r.team.team_id, r.team.team_name)}{r.title === "owes you" ? " owes you" : ""}
                      </T>
                      <T style={{ color: c.muted, fontSize: 14 }}>{r.sub}</T>
                    </View>
                    <T style={{ fontSize: 19, fontFamily: font.medium, letterSpacing: -0.4, fontVariant: ["tabular-nums"] }}>{money(r.amount)}</T>
                  </Pressable>
                ))}
              </Card>
            </>
          )}

          {d.activity.length > 0 && (
            <>
              <SectionTitle right={<Pressable onPress={() => router.push("/activity")} hitSlop={8} accessibilityRole="link" testID="activity-all">
                <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15 }}>See All</Text></Pressable>}>Activity</SectionTitle>
              <ActivityList rows={d.activity} money={money} />
            </>
          )}
          {owedAll > 0 && (
            <View style={{ marginTop: 12, paddingHorizontal: 6 }} testID="settled">
              <View style={{ height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: c.stub }}
                accessibilityRole="progressbar" accessibilityLabel="Settled" accessibilityValue={{ min: 0, max: 100, now: settledPct }}>
                <View style={{ width: `${settledPct}%`, height: "100%", borderRadius: 3, backgroundColor: c.ink }} />
              </View>
              <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                <T style={{ color: c.muted, fontSize: 14 }}>{money(settledAll)} of {money(owedAll)} settled</T>
                <T style={{ color: c.muted, fontSize: 14 }}>{settledPct}%</T>
              </View>
            </View>
          )}

          <SectionTitle right={(active.length > 0 || d.joinRequests.length > 0) && canStart ? (
            <Pressable onPress={() => router.push("/team/new")} hitSlop={8} accessibilityRole="link" testID="home-new-team">
              <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 15 }}>{d.access.canAskForTeam ? "Start a Team" : "New Team"}</Text>
            </Pressable>
          ) : undefined}>My Teams</SectionTitle>
          {d.joinRequests.length > 0 && (
            <Card style={{ marginBottom: 12, paddingHorizontal: 18 }} testID="home-join-requests">
              {d.joinRequests.map((a, i) => (
                <View key={i} style={{ minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <TeamBadge name={a.team_name} size={46} logoUrl={a.logo_url} />
                  <View style={{ flex: 1 }}>
                    <T style={{ fontFamily: font.semibold }}>{a.team_name}</T>
                    <T style={{ color: c.muted, fontSize: 14 }}>Waiting for the captain to let you in</T>
                  </View>
                </View>
              ))}
            </Card>
          )}
          {active.length === 0 && d.joinRequests.length > 0 ? null : active.length === 0 ? (
            <NoTeams create={d.access.canCreateTeam} ask={d.access.canAskForTeam} />
          ) : (
            <Card style={{ paddingHorizontal: 18 }}>
              {active.map((t, i) => {
                const squad = squadOf(t.team_id);
                const collector = t.role === "player" ? collectorName(t.team_id) : null;
                const line = t.role === "player" && collector
                  ? `${squad ? `${plural(squad, "player")}. ` : ""}${collector} collects.`
                  : [ROLE_LABEL[t.role], squad ? plural(squad, "player") : null].filter(Boolean).join(", ");
                return (
                  <Pressable key={t.team_id} onPress={() => { tap(); router.push(`/team/${t.team_id}`); }} accessibilityRole="button" testID={`home-team-${i}`}
                    style={({ pressed }) => ({ minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, opacity: pressed ? 0.7 : 1,
                      borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
                    <TeamBadge name={t.team_name} size={46} logoUrl={teamById.get(t.team_id)?.logo_url} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T style={{ fontFamily: font.semibold }}>{t.team_name}</T>
                      {d.sameName.get(t.team_id) ? <T testID="same-name" style={{ color: c.muted, fontSize: 13, fontFamily: font.medium }}>{d.sameName.get(t.team_id)!.text}</T> : null}
                      <T style={{ color: c.muted, fontSize: 14 }}>{line}</T>
                      {t.pending > 0 ? <View style={{ marginTop: 4 }}><Chip>{`${money(t.pending)} awaiting confirmation`}</Chip></View> : null}
                    </View>
                    <HomeTeamAmount owe={t.owe} owedToMe={t.owedToMe} holding={t.holding} money={money} />
                    <ChevronIcon size={18} color={c.muted} />
                  </Pressable>
                );
              })}
            </Card>
          )}
        </GroundSheet>
      </Ground>

      <Sheet open={remindOpen} onClose={() => setRemindOpen(false)} title="Remind Which Team?" testID="remind-sheet">
        {remindTeams.map((t, i) => (
          <Pressable key={t.id} onPress={() => { setRemindOpen(false); router.push(`/team/${t.id}?tab=dues` as never); }} accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 6, paddingVertical: 10, opacity: pressed ? 0.7 : 1,
              borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
            <TeamBadge name={t.name} logoUrl={t.logo_url} size={42} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: font.semibold }}>{t.name}</T>
              <T style={{ color: c.muted, fontSize: 14 }}>{[t.label, `${plural(t.owing, "player")} yet to pay`].filter(Boolean).join(" | ")}</T>
            </View>
            <ChevronIcon size={18} color={c.muted} />
          </Pressable>
        ))}
      </Sheet>
    </PavilionScreen>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Pay's place when everything is already sent: resting, with a clock. */
function InReviewButton() {
  const c = useColors();
  return (
    <View testID="home-in-review" accessibilityState={{ disabled: true }}
      style={{ flex: 1, minHeight: 56, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
        backgroundColor: c.dark ? "rgba(14,22,32,0.46)" : "rgba(255,255,255,0.64)", borderWidth: 1, borderColor: c.dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.85)" }}>
      <ClockIcon size={18} />
      <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 17 }}>In Review</Text>
    </View>
  );
}

/** Something waiting for this person: how many, what, and where to deal with it (website `Notice`). */
export function Notice({ count, title, children, onPress, testID }: { count: number; title: string; children: string; onPress: () => void; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ marginBottom: 12, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
        <View style={{ minWidth: 40, height: 40, paddingHorizontal: 8, borderRadius: 14, backgroundColor: c.cta, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.ctaInk, fontFamily: font.bold, fontSize: 16 }}>{count}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontFamily: font.semibold, textTransform: "capitalize" }}>{title}</T>
          <T style={{ color: c.muted, fontSize: 14 }}>{children}</T>
        </View>
        <ChevronIcon size={18} color={c.muted} />
      </Card>
    </Pressable>
  );
}

/** Home and Teams before the first team (owner, 28 Dec 2026): the one button a new captain needs, and what a player waits for. */
export function NoTeams({ create, ask }: { create: boolean; ask: boolean }) {
  return (
    <EmptyState title="No teams yet">
      {"Playing for a team? It shows up here once your captain adds your number, or lets you in from a join link."}
      {create || ask ? <View style={{ marginTop: 20, alignSelf: "stretch" }}><Button title={ask ? "Start a Team" : "Start a New Team"} onPress={() => router.push("/team/new")} testID="no-teams-start" /></View> : null}
    </EmptyState>
  );
}

function HomeTeamAmount({ owe, owedToMe, holding, money }: { owe: number; owedToMe: number; holding: number; money: (p: number) => string }) {
  const c = useColors();
  if (owe > 0) return <T style={{ color: c.owe, fontFamily: font.semibold, fontSize: 17, fontVariant: ["tabular-nums"] }}>{money(owe)}</T>;
  if (owedToMe > 0) return <T style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 17, fontVariant: ["tabular-nums"] }}>+{money(owedToMe)}</T>;
  if (holding > 0) return <T style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12, textAlign: "right" }}>{`Holding\n${money(holding)}`}</T>;
  return <Chip tone="green">Settled</Chip>;
}
