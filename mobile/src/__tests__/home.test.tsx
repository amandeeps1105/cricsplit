import { screen, waitFor, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import Home from "@/app/(tabs)/home";
import { renderScreen } from "../../test/render";

const mockOpenSite = jest.fn();
jest.mock("@/lib/links", () => ({ openSite: (p: string) => mockOpenSite(p), emailSupport: jest.fn() }));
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
  profile: { id: "me", full_name: "Amandeep Singh", avatar_url: null, pay_grade: "A+" },
  teams: [team("t1", "Sky Hawks", "cap"), { ...team("t2", "Office XI", "me"), role: "captain" as const }],
  managed: [],
  dues: [
    { team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 100000, paid_in_paise: 55000, net_paise: 45000, pending_claims_paise: 0 },
    { team_id: "t2", team_name: "Office XI", member_status: "active", owed_paise: 0, paid_in_paise: 0, net_paise: 30000, pending_claims_paise: 0 },
  ],
  inReview: new Map([["t2", 2]]),
  next: null, nextIsUpcoming: false, questioned: [], announcement: null, activity: [],
  access: { canCreateTeam: false }, payBack: [] as { team_id: string; team_name: string; collector: string }[],
};

const owedDues = [{ team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 0, paid_in_paise: 25000, net_paise: -25000, pending_claims_paise: 0 }];

beforeEach(() => {
  mockHome.mockReset().mockResolvedValue(base);
  mockBell.mockReset().mockResolvedValue({ unread: 2, newestAnnouncement: "2026-12-03T10:00:00Z", unseenAnnouncement: false });
  mockOpenSite.mockReset();
});

describe("Home", () => {
  it("shows what I owe (not the team money I hold), my teams and the bell count", async () => {
    await renderScreen(<Home />);
    await screen.findByTestId("home-owe");
    await waitFor(() => expect(screen.getByTestId("home-owe")).toHaveTextContent("₹450.00"));
    expect(screen.getByText("You're holding ₹300 of team money.")).toBeOnTheScreen();
    expect(screen.getByText("55% settled")).toBeOnTheScreen();
    expect(await screen.findByTestId("bell-count")).toHaveTextContent("2");
    expect(screen.getByText("Sky Hawks")).toBeOnTheScreen();
    expect(screen.getByText("Captain")).toBeOnTheScreen();
  });

  it("the bell adds 1 only for an announcement the database says he hasn't seen (4z)", async () => {
    mockBell.mockResolvedValue({ unread: 2, newestAnnouncement: "2026-12-03T10:00:00Z", unseenAnnouncement: true });
    await renderScreen(<Home />);
    expect(await screen.findByTestId("bell-count")).toHaveTextContent("3");
  });

  it("says who pays him back when one team owes him (4t)", async () => {
    mockHome.mockResolvedValue({ ...base, dues: owedDues, payBack: [{ team_id: "t1", team_name: "Sky Hawks", collector: "Rahul" }] });
    await renderScreen(<Home />);
    expect(await screen.findByText("Your teams owe you ₹250. Rahul will pay you back once the others have paid.")).toBeOnTheScreen();
  });

  it("names each team's collector when several teams owe him (4t)", async () => {
    mockHome.mockResolvedValue({ ...base, dues: owedDues,
      payBack: [{ team_id: "t1", team_name: "Sky Hawks", collector: "Rahul" }, { team_id: "t3", team_name: "Office XI", collector: "Dev" }] });
    await renderScreen(<Home />);
    expect(await screen.findByText(/Each team's collector pays you back: Rahul \(Sky Hawks\), Dev \(Office XI\)\./)).toBeOnTheScreen();
  });

  it("Activity shows waivers with the reason and \"Your share\"; See all opens the Activity screen (4p)", async () => {
    const user = userEvent.setup();
    const row = (o: Record<string, unknown>) => ({ at: new Date().toISOString(), team_id: "t1", team_name: "Sky Hawks", match_id: "m1", title: "vs XPL 11",
      amount_paise: 0, method: null, pay_app: null, who: null, note: null, ...o });
    mockHome.mockResolvedValue({ ...base, activity: [row({ kind: "due", amount_paise: 1500 }), row({ kind: "waived", note: "Injured" })] });
    await renderScreen(<Home />);
    expect(await screen.findByText("Your share: ₹15")).toBeOnTheScreen();
    expect(screen.getByText("Sky Hawks · fee waived: Injured")).toBeOnTheScreen();
    await user.press(screen.getByTestId("activity-all"));
    expect(router.push).toHaveBeenCalledWith("/activity");
  });

  it("the Pay button asks only for what isn't In Review, and rests as In Review when it all is (4ab)", async () => {
    const one = (pending: number) => ({ ...base, dues: [{ team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 45000,
      paid_in_paise: 0, net_paise: 45000, pending_claims_paise: pending }] });
    mockHome.mockResolvedValue(one(20000));
    await renderScreen(<Home />);
    expect(await screen.findByText("Pay ₹250 now")).toBeOnTheScreen();
  });

  it("with everything In Review there's no Pay button (4ab)", async () => {
    mockHome.mockResolvedValue({ ...base, dues: [{ team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 45000,
      paid_in_paise: 0, net_paise: 45000, pending_claims_paise: 45000 }] });
    await renderScreen(<Home />);
    expect(await screen.findByTestId("home-in-review")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-pay")).toBeNull();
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
});
