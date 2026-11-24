import { AWAY_MS, planSplash } from "@/lib/splash";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

describe("when the opening animation plays", () => {
  const now = 1_800_000_000_000;
  it("the very first open: the full 5-second one", () => {
    expect(planSplash(null, false, now)).toEqual({ play: true, full: true });
  });
  it("back within 10 minutes: none", () => {
    expect(planSplash(now - AWAY_MS + 1000, true, now)).toEqual({ play: false });
  });
  it("after 10 minutes or more away: the shorter one", () => {
    expect(planSplash(now - AWAY_MS, true, now)).toEqual({ play: true, full: false });
    expect(planSplash(now - 3 * 60 * 60_000, true, now)).toEqual({ play: true, full: false });
  });
});
