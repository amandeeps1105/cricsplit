/** The bottom bar (owner, 18 Dec 2026): split dock, a pill behind the selected tab, hides while scrolling down. */
import { act, fireEvent, screen } from "@testing-library/react-native";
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
const slim = () => screen.getByTestId("tab-dock").props.accessibilityHint === "Hidden";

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

it("hides after 10px down, back after 10px up, at the top or the very bottom; short pages never hide", async () => {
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
  await act(async () => { reportScroll(0, 1000); reportScroll(500, 1000); });
  expect(slim()).toBe(true);
  await act(async () => reportScroll(1000, 1000)); // reached the end of the page
  expect(slim()).toBe(false);
});

it("a tap on the bar keeps it shown; tab names stay for screen readers", async () => {
  await renderScreen(<StackTabBar current="teams" />);
  await screen.findByTestId("tab-new");
  await act(async () => { reportScroll(0, 1000); reportScroll(100, 1000); });
  expect(slim()).toBe(true);
  await fireEvent(screen.getByTestId("tab-bar"), "touchStart");
  expect(slim()).toBe(false);
  expect(screen.getByRole("tab", { name: "Teams", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "Payments", selected: false })).toBeOnTheScreen();
});

// Owner, 30 Dec: different gaps at the top, bottom and sides of the selected tab.
it("the lens is exactly the selected tab, and the row stands the same distance in from the bar on every side", async () => {
  await renderScreen(<StackTabBar current="payments" />);
  await screen.findByTestId("tab-new");
  await fireEvent(screen.getByTestId("tab-payments"), "layout", { nativeEvent: { layout: { x: 126, y: 4, width: 61, height: 54 } } });
  expect(screen.getByTestId("tab-lens", HIDDEN)).toHaveStyle({ width: 61, top: 4, bottom: 4, transform: [{ translateX: 126 }] });
  expect(screen.getByTestId("tab-row")).toHaveStyle({ padding: 4 });
});

it("there's no pill on screens that aren't a tab", async () => {
  await renderScreen(<StackTabBar />);
  await screen.findByTestId("tab-new");
  expect(screen.queryByTestId("tab-lens", HIDDEN)).toBeNull();
});

it("the + is its own round button beside the bar (split dock), not inside it", async () => {
  await renderScreen(<StackTabBar current="home" />);
  const plus = await screen.findByTestId("tab-new");
  expect(screen.getByTestId("tab-bar")).not.toContainElement(plus);
  expect(screen.getByTestId("tab-dock")).toContainElement(plus);
});
