import { Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { Button, FormScreen, HeroAmount, HeroHeader, Hint, ObsCard, T } from "@/components/pavilion";
import { emailSupport } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { obs } from "@/theme/colors";
import { font } from "@/theme/fonts";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** A number that left a debt a team gave up on in the last 6 months (same words as the website's /on-hold). */
export default function OnHold() {
  const { hold, signOut } = useAppSession();
  if (!hold) return null;
  const team = hold.teams ?? "a team";
  return (
    <FormScreen testID="on-hold-screen">
      <HeroHeader eyebrow="Account on hold" title="You can't use CricSplit yet" />
      <View style={{ paddingHorizontal: 16 }}>
        <ObsCard>
          <T style={{ color: obs.muted, fontSize: 14 }}>Unpaid, written off by {team}</T>
          <View style={{ marginTop: 8 }}><HeroAmount paise={hold.amountPaise} size={42} color={obs.owe} testID="hold-amount" /></View>
          <T style={{ color: obs.ink, fontSize: 14.5, lineHeight: 21, marginTop: 12 }}>
            When you left, this money was still owed and the team gave up on it. So this number is on hold until{" "}
            <Text style={{ fontFamily: font.bold }}>{dateFmt.format(new Date(hold.onHoldUntil))}</Text>.
          </T>
          <T style={{ color: obs.ink, fontSize: 14.5, lineHeight: 21, marginTop: 12 }}>
            <Text style={{ fontFamily: font.bold }}>Want to use CricSplit sooner?</Text> Pay {hold.teams ?? "the team"} directly and ask the captain or
            treasurer to mark it as paid. The hold lifts straight away.
          </T>
          <Hint style={{ marginTop: 12, color: obs.muted }}>
            Think this is a mistake? Email{" "}
            <Text style={{ color: obs.ink, fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link" onPress={emailSupport}>{APP_INFO.supportEmail}</Text>.
          </Hint>
          <View style={{ marginTop: 20 }}><Button variant="ghost" title="Log out" onPress={signOut} testID="log-out" /></View>
        </ObsCard>
      </View>
    </FormScreen>
  );
}
