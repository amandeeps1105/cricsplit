import { ActivityIndicator, View } from "react-native";
import { useColors } from "@/theme/colors";

/** Shown for a moment while the app checks the login (the layout then moves to the right screen). */
export default function Starting() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.chalk }}>
      <ActivityIndicator color={c.muted} accessibilityLabel="Loading" />
    </View>
  );
}
