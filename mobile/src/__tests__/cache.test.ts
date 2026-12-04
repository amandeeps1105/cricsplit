import { QueryObserver } from "@tanstack/react-query";
import { deserialize, keys, PERSISTED, queryClient, refreshTeam, serialize } from "@/lib/query";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

describe("screens kept on the phone", () => {
  it("keeps Map and Set through saving and loading", () => {
    const data = { paidStatus: new Map([["p1", "paid"]]), blocked: new Set(["a"]), n: 3, s: "x", nested: [{ m: new Map([[1, 2]]) }] };
    const back = deserialize(serialize(data));
    expect(back.paidStatus).toBeInstanceOf(Map);
    expect(back.paidStatus.get("p1")).toBe("paid");
    expect(back.blocked).toBeInstanceOf(Set);
    expect(back.blocked.has("a")).toBe(true);
    expect(back.nested[0].m.get(1)).toBe(2);
    expect(back.n).toBe(3);
  });

  it("never keeps screens with another player's real UPI ID, admin or account-safety data", () => {
    for (const k of ["pay", "teamPayments", "admin", "deletionCheck", "numberChange"]) expect(PERSISTED.has(k)).toBe(false);
    for (const k of ["home", "teams", "match", "profile"]) expect(PERSISTED.has(k)).toBe(true);
  });
});

describe("refreshing after a save (speed, 4 Dec 2026)", () => {
  afterEach(() => queryClient.clear());

  /** A screen on show whose data takes `ms` to load. */
  function onShow(key: readonly unknown[], ms: number) {
    let n = 0;
    const obs = new QueryObserver(queryClient, { queryKey: key, queryFn: () => new Promise((r) => setTimeout(() => r(++n), ms)), staleTime: Infinity });
    const stop = obs.subscribe(() => {});
    return { stop, loads: () => n };
  }

  it("waits only for the screen in front, and refreshes the rest behind it", async () => {
    jest.useFakeTimers();
    try {
      const here = onShow(keys.squad("t1"), 10);
      const slow = onShow(keys.home, 5000);
      await jest.advanceTimersByTimeAsync(6000);
      let done = false;
      const p = refreshTeam("t1", keys.squad("t1")).then(() => { done = true; });
      await jest.advanceTimersByTimeAsync(20);
      await p;
      expect(done).toBe(true);
      expect(here.loads()).toBe(2);
      expect(slow.loads()).toBe(1);   // Home is still loading, behind
      await jest.advanceTimersByTimeAsync(5000);
      expect(slow.loads()).toBe(2);
      here.stop(); slow.stop();
    } finally {
      jest.useRealTimers();
    }
  });

  it('"none" returns at once', async () => {
    jest.useFakeTimers();
    try {
      const slow = onShow(keys.home, 60_000);
      await expect(refreshTeam("t1", "none")).resolves.toBeUndefined();
      slow.stop();
      queryClient.cancelQueries();
      jest.clearAllTimers();
    } finally {
      jest.useRealTimers();
    }
  });
});
