import { appLinkTarget, badgeText, bellTarget } from "@/lib/bell-link";

const T = "0b5e3f1a-1111-4222-8333-944455556666";

describe("where a bell item opens", () => {
  it("screens already in the app open there", () => {
    expect(bellTarget("/dashboard")).toEqual({ app: "/home" });
    expect(bellTarget(`/teams/${T}`)).toEqual({ app: `/team/${T}` });
    expect(bellTarget(`/teams/${T}/players`)).toEqual({ app: `/team/${T}/squad` });
    expect(bellTarget("/profile")).toEqual({ app: "/profile" });
    // A report or dispute was closed: Your reports (security round 3b).
    expect(bellTarget("/profile/reports")).toEqual({ app: "/account/reports" });
  });
  it("the rest open on the website", () => {
    expect(bellTarget("/terms")).toEqual({ web: "/terms" });
  });
  it("matches open in the app (slice 3)", () => {
    expect(bellTarget(`/matches/${T}`)).toEqual({ app: `/match/${T}` });
    expect(bellTarget(`/teams/${T}/matches/new`)).toEqual({ app: `/team/${T}/match/new` });
    expect(bellTarget("/new")).toEqual({ app: "/new" });
  });
  it("pay and payments open in the app (slice 4)", () => {
    expect(bellTarget(`/teams/${T}/pay`)).toEqual({ app: `/team/${T}/pay` });
    expect(bellTarget(`/teams/${T}/payments`)).toEqual({ app: `/team/${T}/payments` });
    expect(bellTarget("/payments")).toEqual({ app: "/payments" });
  });
  it("never anywhere outside CricSplit", () => {
    expect(bellTarget("https://evil.example")).toEqual({ app: "/notifications" });
    expect(bellTarget("//evil.example")).toEqual({ app: "/notifications" });
    expect(bellTarget(null)).toEqual({ app: "/notifications" });
  });
  it("count stops at 9+", () => {
    expect(badgeText(3)).toBe("3");
    expect(badgeText(12)).toBe("9+");
  });
});

describe("website links that open the app (App Links)", () => {
  const SITE = "https://beta.cricsplit.com";
  it("opens the same screen in the app", () => {
    expect(appLinkTarget(`${SITE}/teams/${T}/pay`, SITE)).toBe(`/team/${T}/pay`);
    expect(appLinkTarget(`${SITE}/teams/${T}/pay?from=wa`, SITE)).toBe(`/team/${T}/pay`);
    expect(appLinkTarget(`${SITE}/matches/${T}/`, SITE)).toBe(`/match/${T}`);
    expect(appLinkTarget(`${SITE}/dashboard`, SITE)).toBe("/home");
  });
  it("anything else goes Home; other sites and app paths are left alone", () => {
    expect(appLinkTarget(`${SITE}/teams/${T}/settings`, SITE)).toBe("/home");
    expect(appLinkTarget(`https://cricsplit.com/teams/${T}/pay`, SITE)).toBeNull();
    expect(appLinkTarget("/team/abc", SITE)).toBeNull();
    expect(appLinkTarget("cricsplitbeta://home", SITE)).toBeNull();
  });
});
