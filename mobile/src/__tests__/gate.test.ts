import { gateFor, type GateFacts } from "@/lib/gate";

const base: GateFacts = { loading: false, updateRequired: false, loggedIn: true, hasProfile: true, onHold: false, consented: true };

describe("which screen a player sees (same order as the website)", () => {
  it("an old app must update, before anything else", () => {
    expect(gateFor({ ...base, updateRequired: true, loggedIn: false, loading: true })).toBe("update");
  });
  it("waits while checking", () => {
    expect(gateFor({ ...base, loading: true })).toBe("loading");
  });
  it("not logged in, or a login without a profile → Login", () => {
    expect(gateFor({ ...base, loggedIn: false })).toBe("login");
    expect(gateFor({ ...base, hasProfile: false })).toBe("login");
  });
  it("on hold beats Welcome", () => {
    expect(gateFor({ ...base, onHold: true, consented: false })).toBe("on-hold");
  });
  it("no consent yet → Welcome; otherwise Home", () => {
    expect(gateFor({ ...base, consented: false })).toBe("welcome");
    expect(gateFor(base)).toBe("home");
  });
});
