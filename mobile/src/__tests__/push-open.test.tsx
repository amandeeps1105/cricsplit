import { QueryObserver } from "@tanstack/react-query";
import { freshFor, keys, queryClient, screenKey } from "@/lib/query";

afterEach(() => queryClient.clear());

describe("a notification opens the news, not what the phone remembered (owner, 30 Dec 2026)", () => {
  it("knows which data each screen shows", () => {
    expect(screenKey("/team/t1/payments")).toEqual(keys.teamPayments("t1"));
    expect(screenKey("/team/t1/pay")).toEqual(keys.pay("t1"));
    expect(screenKey("/team/t1")).toEqual(keys.team("t1"));
    expect(screenKey("/match/m1")).toEqual(keys.match("m1"));
    expect(screenKey("/payments")).toEqual(keys.paymentsTab);
    expect(screenKey("/admin")).toBeNull();
  });

  it("the screen it opens forgets its old list, even one loaded a second ago; the rest load again when opened", () => {
    queryClient.setQueryData(keys.teamPayments("t1"), "old");
    queryClient.setQueryData(keys.home, "old");
    freshFor("/team/t1/payments");
    expect(queryClient.getQueryData(keys.teamPayments("t1"))).toBeUndefined();
    expect(queryClient.getQueryData(keys.home)).toBe("old");
    expect(queryClient.getQueryState(keys.home)?.isInvalidated).toBe(true);
  });

  it("already on that screen: it keeps what's there and loads the news at once", async () => {
    let n = 0;
    const seen = new QueryObserver(queryClient, { queryKey: keys.teamPayments("t1"), queryFn: async () => ++n, staleTime: 60_000 });
    const stop = seen.subscribe(() => {});
    await new Promise((r) => setTimeout(r, 20));
    expect(seen.getCurrentResult().data).toBe(1);
    freshFor("/team/t1/payments");
    expect(seen.getCurrentResult().data).toBe(1);
    await new Promise((r) => setTimeout(r, 20));
    expect(seen.getCurrentResult().data).toBe(2);
    stop();
  });
});
