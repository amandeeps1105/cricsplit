import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, View } from "react-native";
import { ANSWER_LABEL, clockTime, countAnswers, countsText, neededText, type Answer, type AvailabilityPlayer } from "@shared/availability";
import { longDate, shortDateTime, todayIST } from "@shared/format";
import { availabilityText, waLink } from "@shared/share";
import { AnswerButtons } from "@/components/Availability";
import { HeaderBell } from "@/components/HeaderBell";
import { Ground, GroundHead, GroundSheet, PhotoLabel, PhotoLine, PhotoTitle } from "@/components/ground";
import { WhatsAppIcon } from "@/components/icons";
import { Avatar, Button, Card, Hint, Loading, Note, PavilionScreen, SectionTitle, SmallButton, T } from "@/components/pavilion";
import { cancelAvailability } from "@/lib/actions";
import { CONFIG } from "@/lib/config";
import { loadAccess, loadAvailabilityQuestion } from "@/lib/data";
import { calendarLink } from "@/lib/native";
import { queryClient } from "@/lib/query";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const ORDER: (Answer | null)[] = ["in", "maybe", "out", null];

/** Who's playing (website src/app/playing/[id]/page.tsx, W28): the team's players only; anyone else sees the wrong-link page. */
export default function Playing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const q = useQuery({ queryKey: ["playing", id], queryFn: () => loadAvailabilityQuestion(id) });
  const access = useQuery({ queryKey: ["access"], queryFn: loadAccess, staleTime: 60_000 });
  const [editing, setEditing] = useState(false);
  if (!q.data) return <Loading error={q.error} onRetry={() => q.refetch()} back rows={4} />;
  const d = q.data;
  const refresh = () => { void q.refetch(); void queryClient.invalidateQueries({ queryKey: ["home"] }); };
  const line = { color: c.ink, opacity: 0.85 };

  if (!d.found) {
    return (
      <PavilionScreen flush testID="playing-screen" tabBar={false} skyHeight={0}>
        <Ground photo="coin" height={92.31} room={86} top={
          <GroundHead back backTo="/home" space={[85, 178]}>
            <View style={{ paddingTop: 14 }}><PhotoLabel>Who&apos;s playing</PhotoLabel><PhotoTitle>Nothing to see here</PhotoTitle></View>
          </GroundHead>
        }>
          <GroundSheet>
            <Card style={{ padding: 24, alignItems: "center", gap: 8 }}>
              <T style={{ fontFamily: font.semibold, textAlign: "center" }}>This is only for the team&apos;s players, or it&apos;s no longer here.</T>
              <Hint style={{ textAlign: "center" }}>In the team? Check you&apos;re logged in with the number your captain added. If not, ask him to add you.</Hint>
              <View style={{ alignSelf: "stretch", marginTop: 12 }}><Button variant="ghost" title="Go to Home" onPress={() => router.replace("/home")} /></View>
            </Card>
          </GroundSheet>
        </Ground>
      </PavilionScreen>
    );
  }

  const counts = countAnswers(d.players);
  const mine = d.players.find((p) => p.player_id === d.me);
  const open = d.state === "open";
  const past = d.match_date < todayIST();
  const canMakeMatch = open && d.is_manager && !!access.data?.canCreateMatch;
  const canAnswer = open && (d.replies_open || d.is_captain);
  const share = waLink(availabilityText(CONFIG.site, { teamName: d.team_name, opponent: d.opponent, venue: d.venue, matchDate: d.match_date,
    startTime: d.start_time, replyBy: d.reply_by, id: d.id }));
  const edit = editing && open && d.is_captain;
  const rows = ORDER.flatMap((a) => d.players.filter((p) => p.answer === a));

  return (
    <PavilionScreen flush testID="playing-screen" onRefresh={() => q.refetch()} tabBar={false} skyHeight={0}>
      <Ground photo="coin" height={92.31} room={86} top={
        <GroundHead back backTo={`/team/${d.team_id}`} space={[85, 178]} bell={<HeaderBell />}>
          <View style={{ paddingTop: 14 }}>
            <PhotoLine style={line}>{d.team_name} vs {d.opponent}</PhotoLine>
            <PhotoTitle>{canAnswer ? "Are You Playing?" : "Who's Playing?"}</PhotoTitle>
            <PhotoLine style={line}>{longDate(d.match_date)}, {clockTime(d.start_time)}, {d.venue}</PhotoLine>
          </View>
        </GroundHead>
      }>
        <GroundSheet>
          {d.state === "cancelled" ? <Note tone="red" role="status">The captain called this match off.</Note>
            : d.state === "made" ? (
              <Note tone="green" role="status" onPress={d.match_id ? () => router.push(`/match/${d.match_id}`) : undefined}>
                {`The match has been added, so answers are closed.${d.match_id ? " Open the match." : ""}`}
              </Note>
            ) : d.state === "closed" ? <Card style={{ paddingHorizontal: 20, paddingVertical: 16 }}><T style={{ color: c.muted, fontSize: 15 }}>This team is closed.</T></Card>
            : canAnswer ? (
              <>
                <AnswerButtons question={d.id} answer={mine?.answer ?? null} onSaved={refresh} />
                {mine?.by_captain && mine.answer ? <Hint style={{ marginTop: 10, textAlign: "center" }}>Your captain answered {ANSWER_LABEL[mine.answer]} for you. Tap to change it.</Hint> : null}
              </>
            ) : (
              <Card style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
                <T style={{ color: c.muted, fontSize: 15 }}>
                  {mine?.answer ? `You said ${ANSWER_LABEL[mine.answer]}. ` : "You didn't reply. "}Tell your captain if that has changed: only he can change answers now.
                </T>
              </Card>
            )}
          <Hint style={{ marginTop: 12, textAlign: "center", alignSelf: "center", maxWidth: 320 }}>
            {`${d.replies_open ? `Reply by ${shortDateTime(d.reply_by)}.` : `Replies closed ${shortDateTime(d.reply_by)}.`}${open ? " Nobody owes anything from this." : ""}`}
          </Hint>
          {open && !past && (
            <View style={{ alignItems: "center", marginTop: 8 }}>
              <SmallButton title="Add to calendar" testID="playing-calendar" onPress={() => void Linking.openURL(calendarLink({
                title: `${d.team_name} vs ${d.opponent}`, date: d.match_date, time: d.start_time.slice(0, 5), place: d.venue, details: `${CONFIG.site}/playing/${d.id}` }))} />
            </View>
          )}

          {open && (d.is_captain || canMakeMatch) && (
            <View style={{ marginTop: 20, gap: 12 }}>
              {d.is_captain && !past && (
                <Button title="Share in your group" icon={<WhatsAppIcon size={20} color={c.ctaInk} />} onPress={() => void Linking.openURL(share)} testID="share-playing" />
              )}
              {canMakeMatch && (
                <>
                  <Button variant={past ? "primary" : "ghost"} title="Create match" onPress={() => router.push(`/team/${d.team_id}/match/new?from=${d.id}` as never)} testID="playing-create-match" />
                  <Hint style={{ textAlign: "center" }}>Played it? This opens New match with everyone who said In already ticked.</Hint>
                </>
              )}
            </View>
          )}

          <SectionTitle right={open && d.is_captain
            ? <SmallButton title={edit ? "Done" : "Answer for players"} onPress={() => setEditing(!edit)} testID="answer-for-players" /> : undefined}>
            Who&apos;s in
          </SectionTitle>
          <View style={{ marginBottom: 12, paddingHorizontal: 6 }}>
            <T style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }} testID="counts">{countsText(counts)}</T>
            {open ? <T style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{neededText(counts.in, d.needed)}</T> : null}
          </View>
          <Card style={{ paddingHorizontal: 18 }} testID="answers">
            {rows.map((p, i) => <PlayerAnswer key={p.player_id} p={p} me={d.me} first={i === 0} question={d.id} edit={edit} onSaved={refresh} />)}
          </Card>

          {open && d.is_captain && (
            <View style={{ marginTop: 24, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              {!past && <SmallButton title="Change details" onPress={() => router.push(`/playing/${d.id}/edit`)} testID="change-playing" />}
              <SmallButton title="Call off this match" testID="call-off"
                onPress={() => Alert.alert("Call off this match", past ? "It leaves your team page." : "Your team gets a notification. This can't be undone.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Yes, call it off", style: "destructive", onPress: async () => {
                    const r = await cancelAvailability(d.id);
                    if (r.error) return Alert.alert("Couldn't do that", r.error);
                    refresh();
                  } },
                ])} />
            </View>
          )}
        </GroundSheet>
      </Ground>
    </PavilionScreen>
  );
}

const SAYS: Record<Answer, string> = { in: "In", maybe: "Maybe", out: "Out" };

function PlayerAnswer({ p, me, first, question, edit, onSaved }: {
  p: AvailabilityPlayer; me: string; first: boolean; question: string; edit: boolean; onSaved: () => void;
}) {
  const c = useColors();
  const tone = p.answer === "in" ? c.pitch : p.answer === "maybe" ? c.goldInk : c.muted;
  return (
    <View style={{ paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }} testID={`answer-row-${p.player_id}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={p.full_name} src={p.avatar_url} size={44} top />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T style={{ fontFamily: font.medium }}>{p.full_name}{p.player_id === me ? " (You)" : ""}</T>
          {p.by_captain ? <T style={{ color: c.muted, fontSize: 14 }}>Answered by the captain</T> : null}
        </View>
        {p.answer ? <T style={{ color: tone, fontFamily: font.semibold }}>{SAYS[p.answer]}</T> : <T style={{ color: c.muted, fontSize: 14 }}>Hasn&apos;t replied</T>}
      </View>
      {edit && p.player_id !== me && (
        <View style={{ marginTop: 12 }}><AnswerButtons question={question} answer={p.answer} player={{ id: p.player_id, name: p.full_name }} onSaved={onSaved} /></View>
      )}
    </View>
  );
}
