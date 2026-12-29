import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import PlayingScreen from "@/app/playing/[id]/index";
import NewMatch from "@/app/team/[id]/match/new";
import { AvailabilityCards } from "@/components/Availability";
import { renderScreen } from "../../test/render";

const mockActions = { answerAvailability: jest.fn(), cancelAvailability: jest.fn(), createMatch: jest.fn() };
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/config", () => ({ CONFIG: { site: "https://beta.cricsplit.com" } }));
const mockQuestion = jest.fn();
const mockNewMatch = jest.fn();
jest.mock("@/lib/data", () => ({
  loadAvailabilityQuestion: () => mockQuestion(),
  loadAccess: async () => ({ availabilityOpen: true, canCreateMatch: true }),
  loadNewMatch: () => mockNewMatch(),
}));
jest.mock("@/lib/query", () => ({
  ...jest.requireActual("@/lib/query"),
  refreshTeam: jest.fn(async () => undefined),
}));

const future = new Date(Date.now() + 3 * 86400_000);
const ist = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const person = (id: string, name: string, answer: "in" | "out" | "maybe" | null) =>
  ({ player_id: id, full_name: name, avatar_url: null, answer, by_captain: false });
const question = (o: Partial<{ me: string; captain: boolean; state: string }> = {}) => ({
  found: true, id: "q1", team_id: "t1", team_name: "Office XI", opponent: "Wipro", venue: "Sector 21",
  match_date: ist(future), start_time: "07:30:00", needed: 11, reply_by: new Date(future.getTime() - 86400_000).toISOString(),
  replies_open: true, me: o.me ?? "cap", state: o.state ?? "open", match_id: null, is_captain: o.captain ?? true, is_manager: o.captain ?? true,
  players: [person("cap", "Amandeep Singh", "in"), person("p1", "Rahul Sharma", "maybe"), person("p2", "Dev Patel", null)],
});

beforeEach(() => jest.clearAllMocks());

describe("Who's playing (W28)", () => {
  it("shows an open question on Home and opens it", async () => {
    const user = userEvent.setup();
    const row = {
      id: "q1", team_id: "t1", team_name: "Office XI", opponent: "Wipro", venue: "Sector 21", match_date: ist(future), start_time: "07:30:00",
      needed: 11, reply_by: new Date(future.getTime() - 86400_000).toISOString(), my_answer: null, in_count: 1, out_count: 0, maybe_count: 1, waiting_count: 1,
    };
    await renderScreen(<AvailabilityCards rows={[row]} showTeam />);
    await user.press(screen.getByTestId("playing-q1"));
    expect(router.push).toHaveBeenCalledWith("/playing/q1");
  });

  it("a player answers In", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "q1" });
    mockQuestion.mockResolvedValue(question({ me: "p2", captain: false }));
    mockActions.answerAvailability.mockResolvedValue({ ok: true });
    await renderScreen(<PlayingScreen />);
    await user.press(await screen.findByTestId("answer-in"));
    await waitFor(() => expect(mockActions.answerAvailability).toHaveBeenCalledWith("q1", "in", null));
    expect(screen.queryByTestId("call-off")).toBeNull();
  });

  it("the captain sees everyone, creates the match, or calls it off", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "q1" });
    mockQuestion.mockResolvedValue(question());
    await renderScreen(<PlayingScreen />);
    expect(await screen.findByTestId("answer-row-p1")).toBeOnTheScreen();
    await user.press(await screen.findByTestId("playing-create-match"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/match/new?from=q1");
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await user.press(screen.getByTestId("call-off"));
    expect(alert).toHaveBeenCalled();
  });
});

const roster = [
  { player_id: "cap", full_name: "Amandeep Singh", avatar_url: null, member_status: "active", verified: true },
  { player_id: "p1", full_name: "Rahul Sharma", avatar_url: null, member_status: "active", verified: true },
  { player_id: "p2", full_name: "Dev Patel", avatar_url: null, member_status: "active", verified: true },
];
const newMatch = (o: Record<string, unknown>) => ({
  team: { id: "t1", name: "Office XI", captain_id: "cap", treasurer_id: null, logo_url: null, closed_at: null },
  access: { canCreateMatch: true }, players: roster, lastPlayers: ["cap", "p1", "p2"], lastLabel: "vs TCS",
  myId: "cap", hasLast: true, lastVenue: "Sector 21", repeat: false, from: null, lastCosts: [], ...o,
});

describe("New match from a question, and Repeat last match", () => {
  it("ticks the players who said In and closes the question", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1", from: "q1" });
    mockNewMatch.mockResolvedValue(newMatch({ from: question() }));
    mockActions.createMatch.mockResolvedValue({ matchId: "m9" });
    await renderScreen(<NewMatch />);
    expect(await screen.findByText(/Everyone who said In is ticked/)).toBeOnTheScreen();
    await user.press(screen.getByTestId("create-match"));
    expect(mockActions.createMatch).toHaveBeenCalledWith(expect.objectContaining({ opponent: "Wipro", players: ["cap"], question: "q1" }));
  });

  it("repeats last match's costs, minus the one unticked", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1", repeat: "1" });
    mockNewMatch.mockResolvedValue(newMatch({ repeat: true, lastCosts: [
      { id: "e1", category: "ground", description: null, amount_paise: 300000 },
      { id: "e2", category: "balls", description: "Two balls", amount_paise: 80000 },
    ] }));
    mockActions.createMatch.mockResolvedValue({ matchId: "m9" });
    await renderScreen(<NewMatch />);
    expect(await screen.findByText("Repeat Last Match")).toBeOnTheScreen();
    expect(screen.getByTestId("repeat-total")).toHaveTextContent("₹3,800");
    await user.press(screen.getByLabelText("Include Two balls"));
    expect(screen.getByTestId("repeat-total")).toHaveTextContent("₹3,000");
    await user.press(screen.getByTestId("create-match"));
    expect(mockActions.createMatch).toHaveBeenCalledWith(expect.objectContaining({
      paidBy: "cap", costs: [{ category: "ground", description: null, amount: "3000" }], question: null,
    }));
  });
});
