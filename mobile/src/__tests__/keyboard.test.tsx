/** The keyboard must not cover what he's typing in (owner, 1 Jan 2027). On a real Android: .github/workflows/share-check.yml. */
import { act, screen } from "@testing-library/react-native";
import { Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { FormScreen, PavilionScreen } from "@/components/pavilion";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/data", () => ({ loadManagesTeam: () => Promise.resolve(false) }));
const heard: Record<string, (e: unknown) => void> = {};
beforeEach(() => {
  Platform.OS = "android";
  jest.spyOn(Keyboard, "addListener").mockImplementation(((name: string, f: (e: unknown) => void) => { heard[name] = f; return { remove: () => {} }; }) as never);
});
afterEach(() => { Platform.OS = "ios"; jest.restoreAllMocks(); });

it("every page leaves room for the keyboard, and takes it back", async () => {
  await renderScreen(<PavilionScreen tabBar={false} testID="page"><Text>Hi</Text></PavilionScreen>);
  const room = () => StyleSheet.flatten(screen.getByTestId("page").props.style).paddingBottom;
  expect(room()).toBe(0);
  await act(async () => heard.keyboardDidShow({ endCoordinates: { height: 300 } }));
  expect(room()).toBeGreaterThanOrEqual(300);
  await act(async () => heard.keyboardDidHide({}));
  expect(room()).toBe(0);
});
it("Log In and Welcome too", async () => {
  await renderScreen(<FormScreen testID="form"><Text>Hi</Text></FormScreen>);
  await act(async () => heard.keyboardDidShow({ endCoordinates: { height: 300 } }));
  expect(JSON.stringify(screen.toJSON())).toMatch(/"marginBottom":3\d\d/);
});

it("scrolls until the box being typed in is above the keyboard, with a little space, and not when it already is", async () => {
  jest.useFakeTimers();
  const ref = { current: null } as React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  await renderScreen(<PavilionScreen tabBar={false} testID="page" scrollRef={ref}><Text>Hi</Text></PavilionScreen>);
  const scrollTo = jest.fn();
  let boxTop = 500;
  (ref as { current: unknown }).current = { scrollTo, getNativeScrollRef: () => ({ measureInWindow: (f: (...n: number[]) => void) => f(0, 50, 400, 450) }) };
  jest.spyOn(TextInput.State, "currentlyFocusedInput").mockReturnValue({ measureInWindow: (f: (...n: number[]) => void) => f(0, boxTop, 300, 54) } as never);
  await act(async () => { heard.keyboardDidShow({ endCoordinates: { height: 300 } }); jest.advanceTimersByTime(100); });
  // The box ends at 554 and the page at 500: 54 under, and 28 of space.
  expect(scrollTo).toHaveBeenCalledWith({ y: 82, animated: true });
  scrollTo.mockClear();
  boxTop = 200;
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(scrollTo).not.toHaveBeenCalled();
  jest.useRealTimers();
});
