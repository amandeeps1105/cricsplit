import { Text, View } from "react-native";
import { APP_INFO } from "@shared/app";
import { emailSupport } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * Security round 3a (src/components/HoldStrip.tsx): while CricSplit has put this account on hold, a strip at
 * the top of every screen says until when, what still works, and how to appeal. Checked when the app opens
 * and when it comes back to the front. The database enforces the hold; this only explains it.
 */
export function HoldStrip() {
  const c = useColors();
  const { heldUntil } = useAppSession();
  if (!heldUntil) return null;
  const style = { color: c.owe, fontFamily: font.semibold, fontSize: 12, lineHeight: 17, textAlign: "center" as const };
  return (
    <View accessibilityRole="alert" testID="hold-strip" style={{ backgroundColor: c.ballSoft, paddingHorizontal: 12, paddingVertical: 6 }}>
      <Text style={style}>
        Your account is on hold until {dayFmt.format(new Date(heldUntil))}. You can still see your teams and pay what you owe. To appeal, email{" "}
        <Text style={{ ...style, textDecorationLine: "underline" }} accessibilityRole="link" onPress={emailSupport}>{APP_INFO.supportEmail}</Text>.
      </Text>
    </View>
  );
}
