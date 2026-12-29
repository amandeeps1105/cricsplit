import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Platform, View } from "react-native";
import { setPushGroup } from "@/lib/actions";
import { openPhoneSettings, pushAllowed, PUSH_GROUPS, registerForPush } from "@/lib/push";
import { loadPushOff } from "@/lib/data";
import { useColors } from "@/theme/colors";
import { Hint, Note, SmallButton, SwitchRow } from "./pavilion";

/**
 * Profile → Notifications (0.6.0): which bell items also pop up on this phone. Four groups can be switched off; Account
 * safety can't. The bell itself always shows everything. If the phone blocks CricSplit's notifications, says so.
 */
export function PushSettings() {
  const c = useColors();
  const q = useQuery({
    queryKey: ["push"],
    queryFn: async () => {
      const [off, allowed] = await Promise.all([loadPushOff(), pushAllowed()]);
      return { off, allowed };
    },
  });
  const [off, setOff] = useState<string[] | null>(null);
  const now = off ?? q.data?.off ?? [];
  if (!q.data) return <View style={{ padding: 16 }}><Hint>{q.error ? "Couldn't load your notification settings. Pull down to try again." : "Loading…"}</Hint></View>;

  return (
    <View testID="push-settings">
      {Platform.OS !== "web" && !q.data.allowed && (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
          <Note>Your phone isn&apos;t showing CricSplit&apos;s notifications. Turn them on to get pop-ups; the bell still shows everything.</Note>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SmallButton title="Turn on" testID="push-allow" onPress={async () => {
              if (await registerForPush(true)) void q.refetch();
              else openPhoneSettings();
            }} />
          </View>
        </View>
      )}
      {PUSH_GROUPS.map((g, i) => (
        <View key={g.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
          <SwitchRow title={g.name} hint={g.hint} value={!now.includes(g.id)} testID={`push-${g.id}`}
            onChange={async (on) => {
              const next = on ? now.filter((x) => x !== g.id) : [...now, g.id];
              setOff(next);
              const r = await setPushGroup(g.id, on);
              if (r.error) {
                setOff(now);
                Alert.alert("Couldn't change it", r.error);
              }
            }} />
        </View>
      ))}
      <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
        <SwitchRow title="Account safety" hint="Changes to your number, email or logins. Always on, so you know at once." value locked onChange={async () => {}} testID="push-account" />
      </View>
      <Hint style={{ paddingHorizontal: 16, paddingBottom: 14 }}>On the lock screen, what a notification shows follows your phone&apos;s own privacy setting.</Hint>
    </View>
  );
}
