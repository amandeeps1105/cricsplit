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
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback(() => {
    if (Platform.OS !== "android") return;
    clearTimeout(timer.current);
    // After the page has given up the keyboard's room.
    timer.current = setTimeout(() => {
      const box = TextInput.State.currentlyFocusedInput();
      const page = ref.current?.getNativeScrollRef?.();
      if (!box || !page) return;
      page.measureInWindow((_x, pageTop, _w, pageHeight) => box.measureInWindow((_bx, top, _bw, boxHeight) => {
        const under = top + boxHeight + GAP - (pageTop + pageHeight);
        if (under > 0) ref.current?.scrollTo({ y: offset.current + under, animated: true });
      }));
    }, 80);
  }, [ref]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const shown = Keyboard.addListener("keyboardDidShow", (e) => { setHeight(e.endCoordinates.height); show(); });
    const hidden = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => { shown.remove(); hidden.remove(); clearTimeout(timer.current); };
  }, [show]);

  // Another box tapped while the keyboard is open.
  const onFocus = useCallback(() => { if (Keyboard.isVisible()) show(); }, [show]);
  const scrolled = useCallback((y: number) => { offset.current = y; }, []);
  // Android counts the keyboard from the top of the phone's own buttons.
  return { room: height > 0 ? height + bottom : 0, onFocus, scrolled };
}
