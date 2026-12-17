import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Linking, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { inline, privacyNow, TERMS } from "@shared/legal";
import { HeaderBell } from "@/components/HeaderBell";
import { Body, CompactHeader, Hint, PavilionScreen } from "@/components/pavilion";
import { openSite } from "@/lib/links";
import { useAppSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";

/** Whether captains and treasurers can see "Last seen" (an admin switch): the privacy notice says so while it's on. */
async function lastSeenShared(): Promise<boolean> {
  const { data } = await supabase.rpc("last_seen_shared");
  return data === true;
}

// The mark next to the name (src/config/brand.mjs, the website's <Brand />): the two halves, pulled apart.
const R = 150, C = 256, D = R / Math.SQRT2, G = 15;
const HALVES = [
  `M${C + D - G} ${C - D - G}A${R} ${R} 0 0 0 ${C - D - G} ${C + D - G}Z`,
  `M${C - D + G} ${C + D + G}A${R} ${R} 0 0 0 ${C + D + G} ${C - D + G}Z`,
];

function follow(href: string) {
  if (href === "/privacy" || href === "/terms") router.push(`/legal${href}`);
  else if (href.startsWith("/")) void openSite(href);
  else void Linking.openURL(href);
}

/**
 * Privacy notice and Terms of Service (src/app/privacy, src/app/terms): the same text
 * as the website (shared/legal.ts), as app screens. Open from Login too, before logging in.
 */
export default function Legal() {
  const c = useColors();
  const { gate } = useAppSession();
  const { doc: key } = useLocalSearchParams<{ doc: string }>();
  const shared = useQuery({ queryKey: ["last-seen-shared"], queryFn: lastSeenShared, enabled: key === "privacy" });
  const doc = key === "privacy" ? privacyNow(shared.data === true) : key === "terms" ? TERMS : null;
  if (!doc) return <Redirect href="/" />;
  const signedIn = gate === "home";

  const line = (t: string) => inline(t).map((x, i) =>
    x.bold ? <Text key={i} style={{ fontFamily: font.semibold }}>{x.text}</Text>
      : x.href ? <Text key={i} accessibilityRole="link" onPress={() => follow(x.href!)} style={{ fontFamily: font.semibold, textDecorationLine: "underline" }}>{x.text}</Text>
        : x.text);
  const body = { color: c.ink, fontFamily: font.regular, fontSize: 15, lineHeight: 24 } as const;

  return (
    <PavilionScreen tabBar={signedIn ? "profile" : false} skyHeight={200} testID={`legal-${key}`}
      bar={<CompactHeader title={doc.title} right={signedIn ? <HeaderBell /> : undefined} />}>
      <Body>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }} accessible accessibilityLabel="CricSplit">
          <Svg width={26} height={26} viewBox="0 0 512 512">{HALVES.map((d) => <Path key={d} d={d} fill={c.ink} />)}</Svg>
          <Text style={{ color: c.ink, fontFamily: font.semibold, fontSize: 22, letterSpacing: -0.5 }}>CricSplit</Text>
        </View>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 31, lineHeight: 34, letterSpacing: -0.9, marginTop: 20 }}>{doc.title}</Text>
        <Hint style={{ marginTop: 6 }}>
          {doc.intro} Last updated {doc.updated}.
          {key === "privacy" ? <> See also our <Text accessibilityRole="link" onPress={() => follow("/terms")} style={{ textDecorationLine: "underline" }}>Terms of Service</Text>.</> : null}
        </Hint>
        {doc.sections.map((s) => (
          <View key={s.title} style={{ marginTop: 24, gap: 8 }}>
            <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.semibold, fontSize: 18 }}>{s.title}</Text>
            {s.blocks.map((b, i) => "p" in b ? <Text key={i} style={body}>{line(b.p)}</Text> : (
              <View key={i} style={{ gap: 4 }}>
                {b.ul.map((t, j) => (
                  <View key={j} style={{ flexDirection: "row", gap: 8, paddingRight: 4 }}>
                    <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.ink, marginTop: 10, marginLeft: 4 }} />
                    <Text style={[body, { flex: 1 }]}>{line(t)}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}
        <View style={{ height: 24 }} />
      </Body>
    </PavilionScreen>
  );
}
