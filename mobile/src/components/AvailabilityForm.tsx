import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { fromIstInput, istInput, suggestedReplyBy } from "@shared/availability";
import { todayIST } from "@shared/format";
import { HINTS, LIMITS } from "@shared/text-rules";
import { DateField, TimeField } from "@/components/match-kit";
import { Button, ErrorText, Field, Hint } from "@/components/pavilion";
import { saveAvailability } from "@/lib/actions";
import { success } from "@/lib/haptics";
import { queryClient } from "@/lib/query";

export interface AvailabilityValues {
  id: string; opponent: string; venue: string; match_date: string; start_time: string; needed: number; reply_by: string;
}

/** Ask who's playing, or change what was asked (`saved`) (website `AvailabilityForm`). All times are Indian time. */
export function AvailabilityForm({ teamId, saved }: { teamId: string; saved?: AvailabilityValues }) {
  const savedReply = saved ? istInput(new Date(saved.reply_by)) : "";
  const [opponent, setOpponent] = useState(saved?.opponent ?? "");
  const [venue, setVenue] = useState(saved?.venue ?? "");
  const [date, setDate] = useState(saved?.match_date ?? todayIST());
  const [time, setTime] = useState(saved?.start_time.slice(0, 5) ?? "07:00");
  // Follows the date and time until the captain picks his own.
  const [reply, setReply] = useState<string | null>(saved ? savedReply : null);
  const replyBy = reply ?? suggestedReplyBy(date, time);
  const [needed, setNeeded] = useState(String(saved?.needed ?? 11));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setError(null);
    // Not touched: the saved moment goes back exactly, so a reply-by time that has passed can stay.
    const at = saved && replyBy === savedReply ? saved.reply_by : fromIstInput(replyBy) ?? "";
    setBusy(true);
    const r = await saveAvailability({ teamId, question: saved?.id, opponent, venue, date, time, needed, replyBy: at });
    setBusy(false);
    if ("error" in r) return setError(r.error);
    success();
    void queryClient.invalidateQueries();
    router.replace(`/playing/${r.id}`);
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 6 }}>
        <Field label="Opponent" value={opponent} onChangeText={setOpponent} placeholder="Home XI" maxLength={LIMITS.opponent} testID="opponent" />
        <Hint>{HINTS.teamName}</Hint>
      </View>
      <View style={{ gap: 6 }}>
        <Field label="Ground" value={venue} onChangeText={setVenue} placeholder="Sector 21 ground" maxLength={LIMITS.ground} testID="venue" />
        <Hint>{HINTS.ground}</Hint>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}><DateField label="Date" value={date} onChange={setDate} testID="playing-date" short /></View>
        <View style={{ flex: 1, minWidth: 0 }}><TimeField label="Start time" value={time} onChange={setTime} testID="playing-time" /></View>
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <DateField label="Reply by" value={replyBy.slice(0, 10) || date} short testID="reply-date"
              onChange={(d) => setReply(`${d}T${(replyBy.slice(11, 16) || "20:00")}`)} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <TimeField label="At" value={replyBy.slice(11, 16) || "20:00"} testID="reply-time"
              onChange={(t) => setReply(`${replyBy.slice(0, 10) || date}T${t}`)} />
          </View>
        </View>
        <Hint>After this, only you can change answers.</Hint>
      </View>
      <Field label="Players needed" value={needed} onChangeText={(t) => setNeeded(t.replace(/\D/g, "").slice(0, 2))} keyboardType="number-pad" testID="needed" />
      <ErrorText>{error}</ErrorText>
      <Button title={saved ? "Save Changes" : "Ask the Team"} busyTitle={saved ? "Saving…" : "Asking…"} busy={busy} onPress={() => void save()} testID="ask-save" />
      <Hint style={{ textAlign: "center" }}>
        {saved
          ? "Answers already given stay. Players aren't told about changes, so share the link again if the date, time or ground moved."
          : "Your team gets a notification in CricSplit. Next, share the link in your WhatsApp group. Nobody owes anything from this."}
      </Hint>
    </View>
  );
}
