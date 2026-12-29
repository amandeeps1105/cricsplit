import { screen, userEvent } from "@testing-library/react-native";
import NewTeam from "@/app/team/new";
import { renderScreen } from "../../test/render";

const mockActions = { askToStartTeam: jest.fn(), createTeam: jest.fn() };
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
const mockLoad = jest.fn();
jest.mock("@/lib/data", () => ({ loadNewTeam: () => mockLoad() }));

const access = (o: Record<string, boolean>) => ({ canCreateTeam: false, canAskForTeam: false, teamsBlocked: false, runsTeam: false, ...o });

describe("Start a team (W29, W30)", () => {
  it("one team per captain: says so instead of the form", async () => {
    mockLoad.mockResolvedValue({ access: access({ runsTeam: true }), start: null, maxPlayers: 30 });
    await renderScreen(<NewTeam />);
    expect(await screen.findByText("You already run a team")).toBeOnTheScreen();
    expect(screen.queryByTestId("create-team")).toBeNull();
  });

  it("new teams by request: the form, with the limit from the database", async () => {
    const user = userEvent.setup();
    mockLoad.mockResolvedValue({ access: access({ canAskForTeam: true }), start: { state: "none", problem: null }, maxPlayers: 25 });
    mockActions.askToStartTeam.mockResolvedValue({ ok: true });
    await renderScreen(<NewTeam />);
    expect(await screen.findByText("A team can have up to 25 players for now. Need more? Email hello@cricsplit.com.")).toBeOnTheScreen();
    await user.type(screen.getByTestId("request-name"), "Office XI");
    await user.type(screen.getByTestId("request-city"), "Pune");
    await user.type(screen.getByTestId("request-players"), "15");
    await user.press(screen.getByTestId("request-heard"));
    await user.press(screen.getByText("A WhatsApp group"));
    await user.press(screen.getByTestId("send-team-request"));
    expect(mockActions.askToStartTeam).toHaveBeenCalledWith({ name: "Office XI", city: "Pune", players: "15", heard: "whatsapp" });
  });

  it("a request waiting: where it stands", async () => {
    mockLoad.mockResolvedValue({ access: access({ canAskForTeam: true }), start: { state: "pending", problem: null, team_name: "Office XI", asked_at: "2026-12-28T10:00:00Z" }, maxPlayers: 30 });
    await renderScreen(<NewTeam />);
    expect(await screen.findByText("Request sent")).toBeOnTheScreen();
  });

  it("approved: the normal form with the name filled in", async () => {
    mockLoad.mockResolvedValue({ access: access({ canCreateTeam: true }), start: { state: "approved", problem: null, team_name: "Office XI" }, maxPlayers: 30 });
    await renderScreen(<NewTeam />);
    expect(await screen.findByDisplayValue("Office XI")).toBeOnTheScreen();
    expect(screen.getByText(/^Your request was approved\./)).toBeOnTheScreen();
  });
});
