/** App 0.5.5 look-and-feel round (owner, 17 Dec 2026): welcome slides, swipe to remind, pinned top bar. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { SwipeRow } from "@/components/SwipeRow";
import { TOUR_KEY, WelcomeTour } from "@/components/WelcomeTour";
import { CompactHeader, PavilionScreen } from "@/components/pavilion";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
const DAY = 24 * 3600 * 1000;

describe("Welcome slides (the website's three, once on this phone)", () => {
  beforeEach(async () => { await AsyncStorage.clear(); });

  it("a new player sees them: Next, Next, Got it; then never again", async () => {
    await render(<WelcomeTour joinedAt={new Date(Date.now() - 2 * DAY).toISOString()} />);
    expect(await screen.findByText("This is what you owe")).toBeOnTheScreen();
    expect(screen.getByText("1 of 3")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("tour-next"));
    expect(screen.getByText("Tap Pay, save the QR code")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("tour-next"));
    expect(screen.getByText("Then tell the captain")).toBeOnTheScreen();
    expect(screen.queryByTestId("tour-skip")).toBeNull(); // the last slide has no Skip
    await fireEvent.press(screen.getByText("Got it"));
    expect(screen.queryByTestId("welcome-tour")).toBeNull();
    expect(await AsyncStorage.getItem(TOUR_KEY)).toBe("1");
  });

  it("Skip ends them for good", async () => {
    await render(<WelcomeTour joinedAt={new Date().toISOString()} />);
    await fireEvent.press(await screen.findByTestId("tour-skip"));
    expect(screen.queryByTestId("welcome-tour")).toBeNull();
    expect(await AsyncStorage.getItem(TOUR_KEY)).toBe("1");
  });

  it("not for a player who joined over 14 days ago", async () => {
    await render(<WelcomeTour joinedAt={new Date(Date.now() - 20 * DAY).toISOString()} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByTestId("welcome-tour")).toBeNull();
  });

  it("not once seen on this phone", async () => {
    await AsyncStorage.setItem(TOUR_KEY, "1");
    await render(<WelcomeTour joinedAt={new Date().toISOString()} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByTestId("welcome-tour")).toBeNull();
  });
});

describe("Swipe to remind", () => {
  it("the green Remind behind the row opens the same WhatsApp reminder", async () => {
    const go = jest.fn();
    await render(<SwipeRow testID="row" action={{ label: "Remind", onPress: go }}><Text>Rahul</Text></SwipeRow>);
    await fireEvent.press(screen.getByTestId("row-action", { includeHiddenElements: true }));
    expect(go).toHaveBeenCalled();
  });

  it("no action, no swipe", async () => {
    await render(<SwipeRow testID="row2"><Text>Paid up</Text></SwipeRow>);
    expect(screen.queryByTestId("row2-action", { includeHiddenElements: true })).toBeNull();
  });
});

it("the small top bar is pinned over the page, not part of what scrolls", async () => {
  await render(<PavilionScreen tabBar={false} bar={<CompactHeader title="Help" />}><Text>Body text</Text></PavilionScreen>);
  const bar = screen.getByTestId("top-bar");
  expect(bar.props.style).toEqual(expect.objectContaining({ position: "absolute", top: 0 }));
  expect(screen.getByText("Help")).toBeOnTheScreen();
});
