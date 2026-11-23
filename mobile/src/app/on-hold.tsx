import { Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { formatRupees } from "@shared/money/split";
import { Body, Button, Card, Eyebrow, Hint, Screen, Strong, Title } from "@/components/ui";
import { emailSupport } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** A number that left a debt a team gave up on in the last 6 months (same words as the website's /on-hold). */
export default function OnHold() {
  const { hold, signOut } = useAppSession();
  const c = useColors();
  if (!hold) return null;
  const team = hold.teams ?? "a team";
  return (
    <Screen testID="on-hold-screen">
      <View style={{ gap: 6, marginTop: 24 }}>
        <Eyebrow>Account on hold</Eyebrow>
        <Title>You can't use CricSplit yet</Title>
      </View>
      <Card>
        <Body muted style={{ fontSize: 14 }}>Unpaid, written off by {team}</Body>
        <Text style={{ color: c.owe, fontFamily: font.heavy, fontSize: 40 }} testID="hold-amount">{formatRupees(hold.amountPaise)}</Text>
        <Body>
          When you left, this money was still owed and the team gave up on it. So this number is on hold until{" "}
          <Strong>{dateFmt.format(new Date(hold.onHoldUntil))}</Strong>.
        </Body>
        <Body>
          <Strong>Want to use CricSplit sooner?</Strong> Pay {hold.teams ?? "the team"} directly and ask the captain or treasurer to
          mark it as paid. The hold lifts straight away.
        </Body>
        <Hint>
          Think this is a mistake? Email{" "}
          <Text style={{ color: c.ink, textDecorationLine: "underline" }} accessibilityRole="link" onPress={emailSupport}>{APP_INFO.supportEmail}</Text>.
        </Hint>
        <Button variant="ghost" title="Log out" onPress={signOut} testID="log-out" />
      </Card>
    </Screen>
  );
}
