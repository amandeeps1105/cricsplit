import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * How much of the screen's bottom the keyboard covers, on Android; 0 when it's closed. The app draws to the phone's edges, and then
 * Android no longer shrinks the screen for the keyboard: every scrolling page leaves this much room itself, and Android scrolls the
 * box being typed in into view (owner, 1 Jan 2027). iPhones do it in the ScrollView (`automaticallyAdjustKeyboardInsets`).
 */
export function useKeyboardRoom(): number {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const shown = Keyboard.addListener("keyboardDidShow", (e) => setHeight(e.endCoordinates.height));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  // Android counts the keyboard from the top of the phone's own buttons.
  return height > 0 ? height + bottom : 0;
}
