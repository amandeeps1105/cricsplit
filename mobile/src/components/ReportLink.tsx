import { router } from "expo-router";
import { Text } from "react-native";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** "Report a problem" under a payment, or at the foot of a match (the website's underlined link). */
export function ReportLink({ payment, match, title = "Report a problem", size = 12 }: { payment?: string; match?: string; title?: string; size?: number }) {
  const c = useColors();
  const href = payment ? `/report?payment=${payment}` : `/report?match=${match}`;
  return (
    <Text accessibilityRole="link" onPress={() => router.push(href as never)} testID={payment ? `report-payment-${payment}` : "report-match"}
      style={{ color: c.muted, fontFamily: font.semibold, fontSize: size, textDecorationLine: "underline", marginTop: 2, paddingVertical: 4 }}>
      {title}
    </Text>
  );
}
