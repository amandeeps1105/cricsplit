import { AWAY_MS, replayOnReturn } from "@/lib/splash";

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
