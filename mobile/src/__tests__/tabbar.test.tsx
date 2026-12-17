/** The bottom bar (4z): glass, a pill behind the selected tab, and it slims while scrolling down (W19, W20). */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";
import { setGlassTarget } from "@/lib/glass";
import { reportScroll, resetBar, StackTabBar } from "@/components/TabBar";
import { renderScreen } from "../../test/render";

import { router } from "expo-router";

let mockManaged = [{ id: "t1" }];
const mockPrefetch = jest.fn();
jest.mock("@/lib/data", () => ({
  loadManagesTeam: () => Promise.resolve(true),
  loadNewMatchChooser: () => Promise.resolve({ managed: mockManaged, access: { canCreateMatch: true } }),
  loadNewMatch: () => Promise.resolve(null),
}));
jest.mock("@/lib/query", () => ({
  keys: { managesTeam: ["m"], chooser: ["c"], newMatch: (id: string) => ["nm", id] },
  queryClient: { prefetchQuery: (...a: unknown[]) => mockPrefetch(...a) },
}));
const HIDDEN = { includeHiddenElements: true };
const slim = () => screen.getByTestId("tab-bar").props.accessibilityHint === "Compact";

beforeEach(async () => { await act(async () => resetBar()); });

// Owner, 17 Dec: "+" loaded two screens. With one team it now opens that team's New match straight away, form preloaded.
it("+ opens the one team's New match directly, its form already loading", async () => {
  mockManaged = [{ id: "t1" }];
  await renderScreen(<StackTabBar current="home" />);
  await screen.findByTestId("tab-new");
  await act(async () => { await Promise.resolve(); });
  expect(mockPrefetch).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ["nm", "t1"] }));
  await fireEvent.press(screen.getByTestId("tab-new"));
  expect(router.push).toHaveBeenLastCalledWith("/team/t1/match/new");
});

it("+ with two teams asks which team played", async () => {
  mockManaged = [{ id: "t1" }, { id: "t2" }];
  await renderScreen(<StackTabBar current="home" />);
  await screen.findByTestId("tab-new");
  await act(async () => { await Promise.resolve(); });
  await fireEvent.press(screen.getByTestId("tab-new"));
  expect(router.push).toHaveBeenLastCalledWith("/new");
});

it("slims after 10px down, comes back after 10px up or at the top; short pages never slim", async () => {
  await renderScreen(<StackTabBar current="home" />);
  await screen.findByTestId("tab-new");
  await act(async () => { reportScroll(0, 1000); reportScroll(30, 1000); });
  expect(slim()).toBe(true);
  await act(async () => reportScroll(25, 1000));
  expect(slim()).toBe(true); // less than 10px back
  await act(async () => reportScroll(10, 1000));
  expect(slim()).toBe(false);
  await act(async () => { reportScroll(200, 1000); });
  expect(slim()).toBe(true);
  await act(async () => reportScroll(4, 1000));
  expect(slim()).toBe(false);
  await act(async () => { reportScroll(0, 60); reportScroll(50, 60); });
  expect(slim()).toBe(false);
});

it("a tap on the bar brings it back full; tab names stay for screen readers", async () => {
  await renderScreen(<StackTabBar current="teams" />);
  await screen.findByTestId("tab-new");
  await act(async () => { reportScroll(0, 1000); reportScroll(100, 1000); });
  expect(slim()).toBe(true);
  await fireEvent(screen.getByTestId("tab-bar"), "touchStart");
  expect(slim()).toBe(false);
  expect(screen.getByRole("tab", { name: "Teams", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "Payments", selected: false })).toBeOnTheScreen();
});

it("the pill sits behind the selected tab", async () => {
  await renderScreen(<StackTabBar current="payments" />);
  await screen.findByTestId("tab-new");
  await fireEvent(screen.getByTestId("tab-payments"), "layout", { nativeEvent: { layout: { x: 200, y: 0, width: 70, height: 52 } } });
  const lens = screen.getByTestId("tab-lens", HIDDEN);
  // Inset 4 from the tab's edges (a clear gap to the "+"), and placed by sliding (owner, 17 Dec).
  expect(lens).toHaveStyle({ left: 0, width: 62, transform: [{ translateX: 204 }] });
});

it("there's no pill on screens that aren't a tab", async () => {
  await renderScreen(<StackTabBar />);
  await screen.findByTestId("tab-new");
  expect(screen.queryByTestId("tab-lens", HIDDEN)).toBeNull();
});

describe("Android glass (owner, 17 Dec)", () => {
  // Switched back only after the group: switching it between a test and its clean-up broke the next render.
  let os: { restore: () => void };
  beforeAll(() => { os = jest.replaceProperty(Platform, "OS", "android"); });
  afterAll(() => os.restore());
  beforeEach(async () => { await act(async () => setGlassTarget(null)); });

  it("the tab bar blurs whichever tab is in view; with none yet, no blur (a stronger tint instead)", async () => {
    await renderScreen(<StackTabBar current="teams" />);
    await screen.findByTestId("tab-bar");
    expect(screen.queryByTestId("tab-blur", HIDDEN)).toBeNull();
    const teams = { current: null };
    await act(async () => setGlassTarget(teams));
    expect(screen.getByTestId("tab-blur", HIDDEN).props.blurTarget).toBe(teams);
  });

  it("blurs the screen's own content, with no Android shadow (it showed as a white box)", async () => {
    const glass = { current: null };
    await renderScreen(<StackTabBar current="home" glass={glass} />);
    await screen.findByTestId("tab-bar");
    expect(screen.getByTestId("tab-blur", HIDDEN).props.blurTarget).toBe(glass);
    expect(screen.getByTestId("tab-blur", HIDDEN).props.blurMethod).toBe("dimezisBlurViewSdk31Plus");
    expect(StyleSheet.flatten(screen.getByTestId("tab-bar").props.style).elevation).toBeUndefined();
  });
});
