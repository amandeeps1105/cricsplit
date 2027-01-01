import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, type ScrollView, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Space kept between the box being typed in and the keyboard. */
const GAP = 28;
type Scroller = React.ComponentRef<typeof ScrollView>;

/**
 * Keeps the box being typed in above the keyboard, on Android. The app draws to the phone's edges, and then Android no longer moves
 * the page for the keyboard (owner, 1 Jan 2027): so the page gives up the keyboard's `room`, and scrolls until the box shows. Every
 * page with typing is a PavilionScreen or a FormScreen, which use this. iPhones do it in the ScrollView itself
 * (`automaticallyAdjustKeyboardInsets`).
 */
export function useKeyboard(ref: React.RefObject<Scroller | null>) {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const offset = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const reveal = useCallback(() => {
    const box = TextInput.State.currentlyFocusedInput();
    const page = ref.current?.getNativeScrollRef?.();
    if (process.env.EXPO_PUBLIC_SHARE_CHECK === "1" && (!box || !page)) console.log(`keyboard: box ${!!box} page ${!!page}`);
    if (!box || !page) return;
    page.measureInWindow((_x, pageTop, _w, pageHeight) => box.measureInWindow((_bx, top, _bw, boxHeight) => {
      const under = top + boxHeight + GAP - (pageTop + pageHeight);
      if (process.env.EXPO_PUBLIC_SHARE_CHECK === "1") console.log(`keyboard: page ${pageTop}+${pageHeight} box ${top}+${boxHeight} offset ${offset.current} under ${under}`);
      if (under > 1) ref.current?.scrollTo({ y: offset.current + under, animated: true });
    }));
  }, [ref]);
  // Twice: a slow phone may not have shrunk the page, or finished Android's own scrolling, the first time.
  const show = useCallback(() => {
    if (Platform.OS !== "android") return;
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(reveal, 80), setTimeout(reveal, 600)];
  }, [reveal]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const shown = Keyboard.addListener("keyboardDidShow", (e) => { setHeight(e.endCoordinates.height); show(); });
    const hidden = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    const waiting = timers;
    return () => { shown.remove(); hidden.remove(); waiting.current.forEach(clearTimeout); };
  }, [show]);

  // Another box tapped while the keyboard is open.
  const onFocus = useCallback(() => { if (Keyboard.isVisible()) show(); }, [show]);
  const scrolled = useCallback((y: number) => { offset.current = y; }, []);
  // Android counts the keyboard from the top of the phone's own buttons.
  // The page has just given up the keyboard's room: now the box can be measured against it.
  const onLayout = useCallback(() => { if (height > 0) show(); }, [height, show]);
  return { onLayout, room: height > 0 ? height + bottom : 0, onFocus, scrolled };
}
