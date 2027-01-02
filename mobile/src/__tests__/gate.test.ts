import { readFileSync } from "fs";
import { join } from "path";
import { gateFor, nextScreen, SIGNED_IN, type GateFacts } from "@/lib/gate";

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
  it("a number unused for 6 months: the email code before anything else (the database shows nothing until then)", () => {
    expect(gateFor({ ...base, emailCheck: true, hasProfile: false })).toBe("email-check");
    expect(gateFor({ ...base, emailCheck: true, onHold: true })).toBe("email-check");
    expect(gateFor({ ...base, emailCheck: true, loggedIn: false })).toBe("login");
  });
  it("on hold beats Welcome", () => {
    expect(gateFor({ ...base, onHold: true, consented: false })).toBe("on-hold");
  });
  it("no consent yet → Welcome; otherwise Home", () => {
    expect(gateFor({ ...base, consented: false })).toBe("welcome");
    expect(gateFor(base)).toBe("home");
  });
});

describe("every login starts on Home (owner, 2 Jan 2027)", () => {
  const at = (o: Partial<Parameters<typeof nextScreen>[0]>) => nextScreen({ gate: "home", here: "team", justLoggedIn: false, shareWaiting: false, ...o });
  it("after a login: Home, whatever page was open before; a waiting screenshot first", () => {
    for (const here of ["team", "match", "(tabs)", "shared", "login", undefined]) expect(at({ here, justLoggedIn: true })).toBe("/home");
    expect(at({ justLoggedIn: true, shareWaiting: true })).toBe("/shared");
  });
  it("already logged in: a link or notification keeps its page", () => {
    expect(at({})).toBeNull();
    expect(at({ here: undefined })).toBe("/home");
    expect(at({ here: "login" })).toBe("/home");
  });
  it("other gates show their own screen; Privacy and Terms stay open; nothing moves while checking", () => {
    expect(at({ gate: "login" })).toBe("/login");
    expect(at({ gate: "welcome", here: "welcome" })).toBeNull();
    expect(at({ gate: "login", here: "legal" })).toBeNull();
    expect(at({ gate: "loading", justLoggedIn: true })).toBeNull();
  });
});

describe("signed-in screens", () => {
  // A screen inside the "home" gate but missing from SIGNED_IN bounces a logged-in player to
  // Home the moment it opens (the Report screen did this in 0.5.0).
  it("lists every screen the layout puts behind the home gate", () => {
    const layout = readFileSync(join(__dirname, "../app/_layout.tsx"), "utf8");
    const block = layout.split('guard={gate === "home"}>')[1].split("</Stack.Protected>")[0];
    const names = [...block.matchAll(/Stack\.Screen name="([^"]+)"/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(10);
    const missing = names.filter((n) => !SIGNED_IN.has(n.split("/")[0]));
    expect(missing).toEqual([]);
  });
});
