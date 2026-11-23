import { screen, waitFor, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import Home from "@/app/(tabs)/home";
import { renderScreen } from "../../test/render";

const mockOpenSite = jest.fn();
jest.mock("@/lib/links", () => ({ openSite: (p: string) => mockOpenSite(p), emailSupport: jest.fn() }));
jest.mock("@/lib/seen", () => ({ closedAnnouncement: jest.fn(async () => null), closeAnnouncement: jest.fn(), announcementSeenAt: jest.fn(async () => null) }));

const team = (id: string, name: string, captain: string, treasurer: string | null = null) =>
  ({ id, name, captain_id: captain, treasurer_id: treasurer, logo_url: null, closed_at: null, role: "player" as const });
const mockHome = jest.fn();
jest.mock("@/lib/data", () => ({
  loadHome: () => mockHome(),
  loadBell: async () => ({ unread: 2, newestAnnouncement: null }),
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
  access: { canCreateTeam: false },
};

beforeEach(() => {
  mockHome.mockReset().mockResolvedValue(base);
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

  it("Pay opens the team's pay page on the website; a team opens in the app", async () => {
    const user = userEvent.setup();
    await renderScreen(<Home />);
    await user.press(await screen.findByTestId("home-pay"));
    expect(mockOpenSite).toHaveBeenCalledWith("/teams/t1/pay");
    await user.press(screen.getByTestId("home-team-0"));
    expect(router.push).toHaveBeenCalledWith("/team/t1");
  });

  it("captains see payments waiting for approval", async () => {
    await renderScreen(<Home />);
    expect(await screen.findByTestId("in-review-card")).toHaveTextContent(/^2Payments In Review/);
  });
});
