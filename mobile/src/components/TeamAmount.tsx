import { Text } from "react-native";
import { formatRupees } from "@shared/money/split";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Amount, Chip } from "./pavilion";

/** What a team row shows on the right (website's TeamAmount): you owe, owed to you, team money you hold, or Settled. */
export function TeamAmount({ owe, owedToMe, holding }: { owe: number; owedToMe: number; holding: number }) {
  const c = useColors();
  if (owe > 0) return <Amount text={formatRupees(owe)} color={c.owe} />;
  if (owedToMe > 0) return <Amount text={`+${formatRupees(owedToMe)}`} color={c.pitch} />;
  if (holding > 0) return <Text style={{ color: c.muted, fontFamily: font.semibold, fontSize: 12, textAlign: "right" }}>Holding{"\n"}<Text style={{ fontFamily: font.rupee }}>₹</Text>{formatRupees(holding).slice(1)}</Text>;
  return <Chip tone="green">Settled</Chip>;
}
