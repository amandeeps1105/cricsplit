import { act, renderHook } from "@testing-library/react-native";
import { AWAY_MS, replayOnReturn, setSplashState, useFocusAfterSplash } from "@/lib/splash";

describe("when the opening animation plays again", () => {
  const now = 1_800_000_000_000;
  it("back from the background within 10 minutes: no", () => {
    expect(replayOnReturn(now - AWAY_MS + 1000, now)).toBe(false);
  });
  it("after 10 minutes or more away: yes", () => {
    expect(replayOnReturn(now - AWAY_MS, now)).toBe(true);
    expect(replayOnReturn(now - 3 * 60 * 60_000, now)).toBe(true);
  });
  it("never went to the background: no", () => {
    expect(replayOnReturn(null, now)).toBe(false);
  });
});

describe("the keyboard and the opening animation", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(async () => { jest.useRealTimers(); await act(async () => setSplashState("done")); });

  it("waits until the animation has finished, then focuses the box", async () => {
    const box = { focus: jest.fn(), blur: jest.fn() };
    const ref = { current: box };
    await act(async () => setSplashState("playing"));
    await renderHook(() => useFocusAfterSplash(ref, true));
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(box.focus).not.toHaveBeenCalled();
    expect(box.blur).toHaveBeenCalled();
    await act(async () => setSplashState("done"));
    await act(async () => { jest.advanceTimersByTime(200); });
    expect(box.focus).toHaveBeenCalledTimes(1);
  });

  it("plays again (back after 10 minutes): the keyboard goes away", async () => {
    const box = { focus: jest.fn(), blur: jest.fn() };
    const ref = { current: box };
    await act(async () => setSplashState("done"));
    await renderHook(() => useFocusAfterSplash(ref, true));
    await act(async () => { jest.advanceTimersByTime(200); });
    await act(async () => setSplashState("playing"));
    expect(box.blur).toHaveBeenCalled();
  });

  it("does nothing on a screen without the box", async () => {
    const box = { focus: jest.fn(), blur: jest.fn() };
    const ref = { current: box };
    await act(async () => setSplashState("done"));
    await renderHook(() => useFocusAfterSplash(ref, false));
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(box.focus).not.toHaveBeenCalled();
  });
});
