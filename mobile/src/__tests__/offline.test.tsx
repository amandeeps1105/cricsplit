/** Offline (4o): a refresh with no internet fails instead of emptying the screen; the banner and message say so. */
import { onlineManager } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import { renderScreen } from "../../test/render";
import { Loading, OfflineBanner } from "@/components/pavilion";
import { OFFLINE_LOAD, OfflineError, offlineSafe, resetNet, timedFetch, trackedFetch } from "@/lib/net";
import { isNetworkError } from "@shared/errors";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
const realFetch = global.fetch;
// The banner lets taps through (pointerEvents none), which the test library counts as hidden.
const HIDDEN = { includeHiddenElements: true };
afterEach(() => {
  global.fetch = realFetch;
  onlineManager.setOnline(true);
  resetNet();
});

it("a loader whose request never reached CricSplit fails with OfflineError, not empty data", async () => {
  global.fetch = jest.fn(async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
  // As supabase-js does: the failed request comes back as { error }, and the old loader made it [].
  const load = offlineSafe(async () => {
    const r = await trackedFetch("https://x.supabase.co/rest/v1/matches").then(() => ({ data: [1] }), () => ({ data: null }));
    return r.data ?? [];
  });
  await expect(load()).rejects.toBeInstanceOf(OfflineError);
  await expect(load()).rejects.toThrow(OFFLINE_LOAD);
});

it("a loader that got through returns its data, and a server error stays a normal error", async () => {
  global.fetch = jest.fn(async () => new Response("[]")) as typeof fetch;
  expect(await offlineSafe(async () => { await trackedFetch("https://x"); return "ok"; })()).toBe("ok");
  await expect(offlineSafe(async () => { throw new Error("permission denied"); })()).rejects.toThrow("permission denied");
});

it("the banner shows while offline, or after a load couldn't get through, and goes once a load works", async () => {
  await renderScreen(<OfflineBanner />);
  expect(screen.queryByTestId("offline-banner", HIDDEN)).toBeNull();
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByTestId("offline-banner", HIDDEN)).toHaveTextContent(OFFLINE_LOAD);
  await act(async () => onlineManager.setOnline(true));
  expect(screen.queryByTestId("offline-banner", HIDDEN)).toBeNull();

  global.fetch = jest.fn(async () => { throw new TypeError("Network request failed"); }) as typeof fetch;
  await act(async () => { await offlineSafe(async () => trackedFetch("https://x").catch(() => null))().catch(() => {}); });
  expect(screen.getByTestId("offline-banner", HIDDEN)).toBeOnTheScreen();
  global.fetch = jest.fn(async () => new Response("[]")) as typeof fetch;
  await act(async () => { await offlineSafe(async () => trackedFetch("https://x"))(); });
  expect(screen.queryByTestId("offline-banner", HIDDEN)).toBeNull();
});

it("with nothing to show and no internet, the screen says so with Try again", async () => {
  const retry = jest.fn();
  await act(async () => onlineManager.setOnline(false));
  await renderScreen(<Loading onRetry={retry} />);
  expect(screen.getByTestId("offline-full")).toHaveTextContent("You're offline. Connect to the internet and try again.");
  expect(screen.getByText("Try again")).toBeOnTheScreen();
});

it("gives up after 20 seconds without an answer, and that counts as no connection", async () => {
  jest.useFakeTimers();
  const real = global.fetch;
  global.fetch = jest.fn((_: unknown, init?: RequestInit) => new Promise((_ok, no) => {
    init?.signal?.addEventListener("abort", () => no(new Error("Aborted")));
  })) as unknown as typeof fetch;
  try {
    const call = timedFetch("https://x.supabase.co/rest/v1/matches").then(() => null, (e: Error) => e);
    jest.advanceTimersByTime(19_000);
    expect((global.fetch as jest.Mock).mock.calls[0][1].signal.aborted).toBe(false);
    jest.advanceTimersByTime(1_000);
    expect(isNetworkError(await call)).toBe(true);
  } finally {
    global.fetch = real;
    jest.useRealTimers();
  }
});
