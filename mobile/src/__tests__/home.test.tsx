import AsyncStorage from "@react-native-async-storage/async-storage";
import { screen, waitFor, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import Home from "@/app/(tabs)/home";
import { renderScreen } from "../../test/render";

const mockOpenSite = jest.fn();
jest.mock("@/lib/links", () => ({ openSite: (p: string) => mockOpenSite(p), emailSupport: jest.fn() }));
jest.mock("@/lib/actions", () => ({ answerAvailability: jest.fn() }));
jest.mock("@/lib/seen", () => ({ closedAnnouncement: jest.fn(async () => null), closeAnnouncement: jest.fn() }));

const team = (id: string, name: string, captain: string, treasurer: string | null = null) =>
  ({ id, name, captain_id: captain, treasurer_id: treasurer, logo_url: null, closed_at: null, role: "player" as const });
const mockHome = jest.fn();
const mockBell = jest.fn();
jest.mock("@/lib/data", () => ({
  loadHome: () => mockHome(),
  loadBell: async () => mockBell(),
}));

const base = {
  myId: "me",
  profile: { id: "me", full_name: "Amandeep Singh", avatar_url: null, pay_grade: "A+", history_consent_at: null },
  teams: [team("t1", "Sky Hawks", "cap"), { ...team("t2", "Office XI", "me"), role: "captain" as const }],
  managed: [],
  dues: [
    { team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 100000, paid_in_paise: 55000, net_paise: 45000, pending_claims_paise: 0 },
    { team_id: "t2", team_name: "Office XI", member_status: "active", owed_paise: 0, paid_in_paise: 0, net_paise: 30000, pending_claims_paise: 0 },
  ],
  inReview: new Map([["t2", 2]]),
  next: null, last: null, lastProgress: null, owingProgress: new Map(), recentMatches: [],
  collecting: [] as { team: { id: string; name: string; logo_url: null }; toCollect: number; owing: unknown[] }[],
  rosters: new Map([["t1", [
    { player_id: "cap", full_name: "Rahul Verma", member_status: "active" },
    { player_id: "me", full_name: "Amandeep Singh", member_status: "active" },
  ]]]),
  sameName: new Map(), joinRequests: [], questioned: [], announcement: null, activity: [], playing: [],
  access: { canCreateTeam: false, canAskForTeam: false },
};

const owedDues = [{ team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 0, paid_in_paise: 25000, net_paise: -25000, pending_claims_paise: 0 }];

beforeEach(async () => {
  await AsyncStorage.clear();
  mockHome.mockReset().mockResolvedValue(base);
  mockBell.mockReset().mockResolvedValue({ unread: 2, newestAnnouncement: "2026-12-03T10:00:00Z", unseenAnnouncement: false });
  mockOpenSite.mockReset();
});

describe("Home", () => {
  it("opens on what I owe (not the team money I hold), with my teams and the bell count", async () => {
    await renderScreen(<Home />);
    expect(await screen.findByTestId("home-label")).toHaveTextContent("You owe");
    await waitFor(() => expect(screen.getByTestId("home-amount")).toHaveAccessibleName("₹450"));
    expect(screen.getByTestId("home-label").parent).toBeTruthy();
    expect(screen.getByText("You hold money for Office XI")).toBeOnTheScreen();
    expect(screen.getByText("55%")).toBeOnTheScreen();
    expect(await screen.findByTestId("bell-count")).toHaveTextContent("2");
    expect(screen.getByText("Captain")).toBeOnTheScreen();
    expect(screen.getByText("2 players. Rahul collects.")).toBeOnTheScreen();
  });

  it("the bell adds 1 only for an announcement the database says he hasn't seen (4z)", async () => {
    mockBell.mockResolvedValue({ unread: 2, newestAnnouncement: "2026-12-03T10:00:00Z", unseenAnnouncement: true });
    await renderScreen(<Home />);
    expect(await screen.findByTestId("bell-count")).toHaveTextContent("3");
  });

  it("says who pays him back when a team owes him (4t)", async () => {
    mockHome.mockResolvedValue({ ...base, dues: owedDues });
    await renderScreen(<Home />);
    expect(await screen.findByText("Money Back to You")).toBeOnTheScreen();
    expect(screen.getByText("Rahul will pay you back once the others have paid.")).toBeOnTheScreen();
    expect(screen.getByTestId("home-label")).toHaveTextContent("You owe nothing");
  });

  it("a captain with money to collect opens on what his players owe, with Approve and Remind", async () => {
    const user = userEvent.setup();
    const one = { id: "t2", name: "Office XI", logo_url: null };
    mockHome.mockResolvedValue({ ...base, dues: [], managed: [one],
      collecting: [{ team: one, toCollect: 840000, owing: [1, 2, 3] }, { team: { id: "t9", name: "Weekend Warriors", logo_url: null }, toCollect: 20000, owing: [1] }] });
    await renderScreen(<Home />);
    expect(await screen.findByTestId("home-label")).toHaveTextContent("Your players owe");
    expect(screen.getByTestId("home-amount")).toHaveAccessibleName("₹8,600");
    expect(screen.getByText("2 teams, 4 players yet to pay")).toBeOnTheScreen();
    expect(screen.getByText("Approve 2 payments")).toBeOnTheScreen();
    expect(screen.getByTestId("board-approve")).toHaveTextContent(/2 payments$/);
    await user.press(screen.getByTestId("home-remind"));
    expect(await screen.findByText("Remind Which Team?")).toBeOnTheScreen();
    await user.press(screen.getByText("Weekend Warriors"));
    expect(router.push).toHaveBeenCalledWith("/team/t9?tab=dues");
  });

  it("the eye hides every amount", async () => {
    const user = userEvent.setup();
    await renderScreen(<Home />);
    await user.press(await screen.findByTestId("hide-amounts"));
    expect(screen.getByTestId("home-amount")).toHaveAccessibleName("Amount hidden");
    expect(screen.getByTestId("home-pay")).toHaveTextContent("Pay");
  });

  it("Activity shows waivers with the reason and \"Your share\"; See all opens the Activity screen (4p)", async () => {
    const user = userEvent.setup();
    const row = (o: Record<string, unknown>) => ({ at: new Date().toISOString(), team_id: "t1", team_name: "Sky Hawks", match_id: "m1", title: "vs XPL 11",
      amount_paise: 0, method: null, pay_app: null, who: null, note: null, ...o });
    mockHome.mockResolvedValue({ ...base, activity: [row({ kind: "due", amount_paise: 1500 }), row({ kind: "waived", note: "Injured" })] });
    await renderScreen(<Home />);
    await screen.findByTestId("activity-all");
    expect(screen.getByText("Your share: ₹15")).toBeOnTheScreen();
    expect(screen.getByText("Sky Hawks | fee waived: Injured")).toBeOnTheScreen();
    await user.press(screen.getByTestId("activity-all"));
    expect(router.push).toHaveBeenCalledWith("/activity");
  });

  it("the Pay button asks only for what isn't In Review (4ab)", async () => {
    mockHome.mockResolvedValue({ ...base, dues: [{ team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 45000,
      paid_in_paise: 0, net_paise: 45000, pending_claims_paise: 20000 }] });
    await renderScreen(<Home />);
    await screen.findByTestId("home-pay");
    expect(screen.getByTestId("home-pay")).toHaveTextContent("Pay ₹250");
    expect(screen.getByTestId("home-my-review")).toBeOnTheScreen();
  });

  it("with everything In Review Pay rests as In Review (4ab)", async () => {
    mockHome.mockResolvedValue({ ...base, dues: [{ team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 45000,
      paid_in_paise: 0, net_paise: 45000, pending_claims_paise: 45000 }] });
    await renderScreen(<Home />);
    expect(await screen.findByTestId("home-in-review")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-pay")).toBeNull();
    expect(screen.getByTestId("home-label")).toHaveTextContent("Your payment is In Review");
  });

  it("Pay and a team both open in the app", async () => {
    const user = userEvent.setup();
    await renderScreen(<Home />);
    await user.press(await screen.findByTestId("home-pay"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/pay");
    await user.press(screen.getByTestId("home-team-0"));
    expect(router.push).toHaveBeenCalledWith("/team/t1");
  });

  it("captains see payments waiting for approval", async () => {
    await renderScreen(<Home />);
    expect(await screen.findByTestId("in-review-card")).toHaveTextContent(/^2Payments In Review/);
  });

  it("the next match is a ticket that opens the match", async () => {
    const user = userEvent.setup();
    mockHome.mockResolvedValue({ ...base, next: { id: "m7", team_id: "t1", opponent: "Wipro", match_date: "2099-01-10", venue: "HAL Ground", status: "scheduled", players: 11 } });
    await renderScreen(<Home />);
    expect(await screen.findByTestId("board-next")).toBeOnTheScreen();
    expect(screen.getByText("HAL Ground")).toBeOnTheScreen();
    await user.press(screen.getByTestId("next-match"));
    expect(router.push).toHaveBeenCalledWith("/match/m7");
  });

  it("no teams yet: says how to join, and offers Start a Team only to those allowed", async () => {
    mockHome.mockResolvedValue({ ...base, teams: [], dues: [], inReview: new Map(), access: { canCreateTeam: false, canAskForTeam: true } });
    await renderScreen(<Home />);
    expect(await screen.findByText("No teams yet")).toBeOnTheScreen();
    expect(screen.getByTestId("no-teams-start")).toHaveTextContent("Start a Team");
  });
});
