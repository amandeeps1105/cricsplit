import { screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import Teams from "@/app/(tabs)/teams";
import { renderScreen } from "../../test/render";

const team = (id: string, name: string, captain: string, closed: string | null = null) =>
  ({ id, name, captain_id: captain, treasurer_id: null, logo_url: null, closed_at: closed, role: captain === "me" ? "captain" as const : "player" as const });
const due = (team_id: string, team_name: string, net: number) =>
  ({ team_id, team_name, member_status: "active", owed_paise: 0, paid_in_paise: 0, net_paise: net, pending_claims_paise: 0 });
const mockTeams = jest.fn();
jest.mock("@/lib/data", () => ({ loadTeams: () => mockTeams(), loadBell: async () => ({ unread: 0, newestAnnouncement: null, unseenAnnouncement: false }) }));

const base = {
  myId: "me",
  teams: [team("t1", "Sky Hawks", "cap"), team("t2", "Office XI", "me"), team("t3", "Old Boys", "cap", "2026-11-01")],
  counts: new Map([["t1", 12], ["t2", 1]]),
  access: { canCreateTeam: true, canAskForTeam: false },
  dues: [due("t1", "Sky Hawks", 45000), due("t2", "Office XI", 0)],
  sameName: new Map(),
};

beforeEach(() => mockTeams.mockReset().mockResolvedValue(base));

describe("Teams", () => {
  it("puts the team you owe first with Pay; the others say Active; closed teams fold away", async () => {
    const user = userEvent.setup();
    await renderScreen(<Teams />);
    const featured = await screen.findByTestId("featured-team");
    expect(featured).toHaveTextContent(/Sky Hawks.*12 Players.*Player.*You owe.*₹450/);
    expect(screen.getByText("1 Player")).toBeOnTheScreen();
    expect(screen.getByText("Captain")).toBeOnTheScreen();
    expect(screen.getByText("Active")).toBeOnTheScreen();
    expect(screen.queryByText("Old Boys")).toBeNull();
    await user.press(screen.getByText("Closed Teams"));
    expect(await screen.findByText("Old Boys")).toBeOnTheScreen();
    await user.press(screen.getByLabelText("Pay, Sky Hawks"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/pay");
  });

  it("hold a team card for its next steps (0.6.0)", async () => {
    const user = userEvent.setup();
    await renderScreen(<Teams />);
    await user.longPress((await screen.findAllByRole("button", { name: "Office XI" }))[0]);
    expect(await screen.findByTestId("quick-payments")).toBeOnTheScreen();
    await user.press(screen.getByTestId("quick-squad"));
    expect(router.push).toHaveBeenCalledWith("/team/t2/squad");
  });

  it("Start a New Team sits by the bell; with no teams it's in the empty box", async () => {
    await renderScreen(<Teams />);
    expect(await screen.findByTestId("new-team")).toHaveTextContent("Start a New Team");
    mockTeams.mockResolvedValue({ ...base, teams: [], dues: [] });
    await renderScreen(<Teams />);
    expect(await screen.findByTestId("no-teams-start")).toBeOnTheScreen();
  });

  it("searches once there are more than 5 teams", async () => {
    const user = userEvent.setup();
    const many = ["A1", "B2", "C3", "D4", "E5", "F6"].map((n, i) => team(`x${i}`, `Team ${n}`, "cap"));
    mockTeams.mockResolvedValue({ ...base, teams: many, dues: [] });
    await renderScreen(<Teams />);
    await user.type(await screen.findByTestId("team-search"), "c3");
    expect(screen.getByText("Team C3")).toBeOnTheScreen();
    expect(screen.queryByText("Team A1")).toBeNull();
  });
});
