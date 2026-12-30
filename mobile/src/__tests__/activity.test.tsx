/** The Activity screen (4p, W4 item 6): 30 money events at a time, "Show older" loads the next 30. */
import { screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import ActivityScreen from "@/app/activity";
import { renderScreen } from "../../test/render";

const mockLoad = jest.fn();
const mockNews = jest.fn(async () => ({ items: [], announcements: [{ id: "a1", title: "Pay by QR", body: "Scan it.", created_at: "2026-12-03T10:00:00Z", showing: true, seen: false }] }));
jest.mock("@/lib/data", () => ({ ACTIVITY_PAGE: 30, loadActivity: (b: string | null) => mockLoad(b), loadNotifications: () => mockNews(),
  loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null) }));
const mockSeen = jest.fn(async (_upto: string) => ({ ok: true }));
jest.mock("@/lib/actions", () => ({ markAllRead: jest.fn(), openNotification: jest.fn(), markAnnouncementsSeenEverywhere: (x: string) => mockSeen(x) }));
jest.mock("@/lib/speed", () => ({ useScreenTiming: jest.fn() }));

const row = (k: number) => ({ kind: "paid", at: new Date(Date.UTC(2026, 11, 1, 10) - k * 3600_000).toISOString(), team_id: "t1",
  team_name: "Sky Hawks", match_id: null, title: null, amount_paise: 1000 + k, method: "cash", pay_app: null, who: null, note: null });

it("shows the first 30, then Show older asks for those before the last one", async () => {
  const user = userEvent.setup();
  const first = Array.from({ length: 30 }, (_, k) => row(k));
  mockLoad.mockImplementation(async (before: string | null) => (before ? [row(40)] : first));
  await renderScreen(<ActivityScreen />);
  expect(await screen.findAllByText("Payment approved")).toHaveLength(30);
  expect(mockLoad).toHaveBeenCalledWith(null);
  await user.press(screen.getByTestId("activity-older"));
  expect(mockLoad).toHaveBeenLastCalledWith(first[29].at);
  expect(await screen.findAllByText("Payment approved")).toHaveLength(31);
  expect(screen.queryByTestId("activity-older")).toBeNull();
});

it("says so when there's nothing yet", async () => {
  mockLoad.mockResolvedValue([]);
  await renderScreen(<ActivityScreen />);
  expect(await screen.findByText("No activity yet")).toBeOnTheScreen();
});

// Owner, 30 Dec: tapping Notifications or Activity loaded the whole screen again.
it("the tabs only switch: same screen, nothing loaded again, and announcements count as seen only once shown", async () => {
  const user = userEvent.setup();
  mockLoad.mockReset().mockResolvedValue([row(1)]);
  mockNews.mockClear();
  await renderScreen(<ActivityScreen />);
  expect(await screen.findByText("Payment approved")).toBeOnTheScreen();
  expect(mockSeen).not.toHaveBeenCalled();
  await user.press(screen.getByTestId("tab-notifications"));
  expect(await screen.findByText("Pay by QR")).toBeOnTheScreen();
  expect(mockSeen).toHaveBeenCalledWith("2026-12-03T10:00:00Z");
  await user.press(screen.getByTestId("tab-activity"));
  expect(screen.getByText("Payment approved")).toBeOnTheScreen();
  expect(screen.queryByTestId("skeleton")).toBeNull();
  expect(router.replace).not.toHaveBeenCalled();
  expect(mockLoad).toHaveBeenCalledTimes(1);
  expect(mockNews).toHaveBeenCalledTimes(1);
});
