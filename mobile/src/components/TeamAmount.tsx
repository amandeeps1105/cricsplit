import { Text } from "react-native";
import { formatRupees } from "@shared/money/split";
import { Chip } from "./kit";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** What a team row shows on the right: you owe (red), owed to you (green), team money you hold, or Settled. */
export function TeamAmount({ owe, owedToMe, holding }: { owe: number; owedToMe: number; holding: number }) {
  const c = useColors();
  if (owe > 0) return <Text style={{ color: c.owe, fontFamily: font.bold, fontSize: 17 }}>{formatRupees(owe)}</Text>;
  if (owedToMe > 0) return <Text style={{ color: c.pitch, fontFamily: font.bold, fontSize: 17 }}>+{formatRupees(owedToMe)}</Text>;
  if (holding > 0) return <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12, textAlign: "right" }}>Holding{"\n"}{formatRupees(holding)}</Text>;
  return <Chip tone="green">Settled</Chip>;
}
