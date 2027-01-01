/** The keyboard must not cover what he's typing in (owner, 1 Jan 2027). On a real Android: .github/workflows/share-check.yml. */
import { act, screen } from "@testing-library/react-native";
import { Keyboard, Platform, StyleSheet, Text } from "react-native";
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
