import { render } from "@testing-library/react-native";
import { router } from "expo-router";
import { usePush } from "@/lib/push";

/** A tapped notification opens once, and never for the person who logs in next (owner, 2 Jan 2027). */
const mockPhone = { last: null as unknown, tap: null as ((r: unknown) => void) | null };
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4, DEFAULT: 3 }, setNotificationHandler: jest.fn(),
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: false }), setNotificationChannelAsync: async () => null,
  getLastNotificationResponse: () => mockPhone.last, clearLastNotificationResponse: () => { mockPhone.last = null; },
  addNotificationResponseReceivedListener: (f: (r: unknown) => void) => { mockPhone.tap = f; return { remove: () => { mockPhone.tap = null; } }; },
}));
jest.mock("@/lib/actions", () => ({ markRead: jest.fn(async () => {}), registerPushToken: jest.fn(), forgetPushToken: jest.fn() }));
const ID = "11111111-1111-1111-1111-111111111111";
const tapped = { notification: { request: { content: { data: { link: `/teams/${ID}/pay` } } } } };
function Phone({ gate }: { gate: string }) { usePush(gate === "home", gate === "login"); return null; }
const push = router.push as jest.Mock;
beforeEach(() => { push.mockClear(); mockPhone.last = null; });

it("opens the one that started the app, once", async () => {
  mockPhone.last = tapped;
  const s = await render(<Phone gate="loading" />);
  await s.rerender(<Phone gate="home" />);
  expect(push).toHaveBeenCalledWith(`/team/${ID}/pay`);
  expect(mockPhone.last).toBeNull();
});
it("one tapped while the app was open doesn't open again after a logout and a login", async () => {
  const s = await render(<Phone gate="home" />);
  mockPhone.last = tapped;
  mockPhone.tap!(tapped);
  expect(push).toHaveBeenCalledTimes(1);
  await s.rerender(<Phone gate="login" />);
  await s.rerender(<Phone gate="loading" />);
  await s.rerender(<Phone gate="home" />);
  expect(push).toHaveBeenCalledTimes(1);
});
it("one tapped on the login screen doesn't open for whoever logs in", async () => {
  const s = await render(<Phone gate="login" />);
  mockPhone.last = tapped;
  await s.rerender(<Phone gate="home" />);
  expect(push).not.toHaveBeenCalled();
});
