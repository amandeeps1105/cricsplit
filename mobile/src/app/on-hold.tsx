import { Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { PlainHead } from "@/components/ground";
import { Button, Card, FormScreen, HeroAmount, Hint, T } from "@/components/pavilion";
import { emailSupport } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** A number that left a debt a team gave up on in the last 6 months (same look and words as the website's /on-hold). */
export default function OnHold() {
  const c = useColors();
  const { hold, signOut } = useAppSession();
  if (!hold) return null;
  const words = { color: c.muted, fontSize: 15, lineHeight: 24 } as const;
  return (
    <FormScreen testID="on-hold-screen" ground>
      <PlainHead label="Account on hold" title="You Can't Use CricSplit Yet" />
      <View style={{ paddingHorizontal: 16, paddingBottom: 40 }}>
        <Card style={{ padding: 18 }}>
          <T style={{ color: c.muted, fontSize: 14 }}>Unpaid, written off by {hold.teams ?? "a team"}</T>
          <View style={{ marginTop: 4 }}><HeroAmount paise={hold.amountPaise} size={46} decimals={hold.amountPaise % 100 !== 0} color={c.owe} testID="hold-amount" /></View>
          <T style={[words, { marginTop: 12 }]}>
            When you left, this money was still owed and the team gave up on it. So this number is on hold until{" "}
            <Text style={{ color: c.ink, fontFamily: font.semibold }}>{dateFmt.format(new Date(hold.onHoldUntil))}</Text>.
          </T>
          <T style={{ marginTop: 16, fontFamily: font.semibold }}>Want to use CricSplit sooner?</T>
          <T style={[words, { marginTop: 2 }]}>
            Pay {hold.teams ?? "the team"} directly and ask the captain or treasurer to mark it as paid. The hold lifts straight away.
          </T>
        </Card>
        <Hint style={{ marginTop: 16, marginBottom: 20, paddingHorizontal: 8, textAlign: "center" }}>
          Think this is a mistake? Email{" "}
          <Text style={{ color: c.ink, fontFamily: font.semibold, textDecorationLine: "underline" }} accessibilityRole="link" onPress={emailSupport}>{APP_INFO.supportEmail}</Text>.
        </Hint>
        <Button variant="ghost" title="Log out" onPress={signOut} testID="log-out" />
      </View>
    </FormScreen>
  );
}
