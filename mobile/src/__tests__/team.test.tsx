import { act, within, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Linking } from "react-native";
import TeamScreen from "@/app/team/[id]";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/config", () => ({ CONFIG: { site: "https://beta.cricsplit.com" } }));
jest.mock("@/lib/speed", () => ({ useScreenTiming: jest.fn() }));
const mockTeam = jest.fn();
jest.mock("@/lib/actions", () => ({ answerAvailability: jest.fn() }));
jest.mock("@/lib/data", () => ({ loadTeam: () => mockTeam() }));

const player = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  player_id: id, full_name: name, avatar_url: null, verified: true, member_status: "active", role: "player", upi_id: null,
  phone: "919811022334", player_types: [], pay_grade: null, dues_count: 0, ...extra,
});
/** A team where `collector` collects; nobody has a UPI ID unless given one. */
const team = (myId: string, role: "captain" | "treasurer" | "player", treasurer: string | null) => ({
  team: { id: "t1", name: "Sky Hawks", captain_id: "c1", treasurer_id: treasurer, logo_url: null, closed_at: null, auto_reminders: true },
  myId, role, manager: role !== "player",
  roster: [player("c1", "Amandeep Singh", { role: "captain", upi_id: "am•••@okhdfc" }), player("t2", "Rahul Sharma", { role: treasurer ? "treasurer" : "player" })],
  matches: [], myRow: undefined, access: { canCreateMatch: true },
  collector: treasurer ?? "c1", dues: [] as Record<string, unknown>[], totals: new Map(), mine: new Map(), progress: new Map(),
  openDues: [] as Record<string, unknown>[], owedBack: [] as Record<string, unknown>[], playing: [],
});
const due = (id: string, name: string, net: number) => ({
  player_id: id, full_name: name, member_status: "active", verified: true, owed_paise: Math.max(net, 0), paid_in_paise: 0, written_off_paise: 0,
  pending_claims_paise: 0, balance_paise: net, held_paise: 0, net_paise: net,
});

beforeEach(() => (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1" }));

describe("Team screen: the collector needs a UPI ID (section R)", () => {
  it("tells the captain his treasurer has none, with Remind on WhatsApp and Pick another treasurer", async () => {
    const user = userEvent.setup();
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    mockTeam.mockResolvedValue(team("c1", "captain", "t2"));
    await renderScreen(<TeamScreen />);
    expect(await screen.findByText(/Rahul Sharma, your treasurer, hasn't added a UPI ID/)).toBeOnTheScreen();
    await user.press(screen.getByTestId("treasurer-upi-reminder"));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/919811022334\?text=Hi%20Rahul%2C%20Amandeep%20wants%20you%20to%20collect/));
    await user.press(screen.getByTestId("pick-treasurer"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/squad");
  });

  it("asks the treasurer himself to add one, linking to Profile", async () => {
    const user = userEvent.setup();
    mockTeam.mockResolvedValue(team("t2", "treasurer", "t2"));
    await renderScreen(<TeamScreen />);
    expect(await screen.findByText(/Add your UPI ID so players can pay you\./)).toBeOnTheScreen();
    await user.press(screen.getByTestId("add-upi"));
    expect(router.push).toHaveBeenCalledWith("/profile");
  });

  it("says nothing when the collector has a UPI ID, or to ordinary players", async () => {
    mockTeam.mockResolvedValue(team("c1", "captain", null));
    await renderScreen(<TeamScreen />);
    await screen.findByText("Sky Hawks");
    expect(screen.queryByTestId("collector-needs-upi")).toBeNull();

    mockTeam.mockResolvedValue({ ...team("p9", "player", "t2"), manager: false });
    await renderScreen(<TeamScreen />);
    await screen.findAllByText("Sky Hawks");
    expect(screen.queryByTestId("collector-needs-upi")).toBeNull();
  });
});

describe("Money on the team screen (batch 1)", () => {
  it("a player the team owes is told who pays him back, with a link to Help (4t)", async () => {
    const user = userEvent.setup();
    mockTeam.mockResolvedValue({ ...team("t2", "player", null), manager: false, myRow: { net_paise: -25000, pending_claims_paise: 0 } });
    await renderScreen(<TeamScreen />);
    expect(await screen.findByTestId("paid-back-note")).toHaveTextContent(/^Amandeep collects the team's money, so he'll pay you back once the others have paid\./);
    await user.press(screen.getByText("How paying back works"));
    expect(router.push).toHaveBeenCalledWith("/help?q=paid-back");
  });

  it("Dues by match: chips once two matches are collected; Pay back greyed until the money's in hand (4x, 4w)", async () => {
    const user = userEvent.setup();
    const open = (match: string, date: string, left: number) => ({ player_id: "t2", match_id: match, opponent: `Opp ${match}`, match_date: date, ord: 1, amt: left, left_paise: left, review_paise: 0 });
    mockTeam.mockResolvedValue({ ...team("c1", "captain", null),
      dues: [due("c1", "Amandeep Singh", 0), due("t2", "Rahul Sharma", 30000), due("p3", "Dev Patel", -10000)],
      roster: [...team("c1", "captain", null).roster, player("p3", "Dev Patel")],
      openDues: [open("m1", "2026-11-04", 10000), open("m2", "2026-11-11", 20000)],
      owedBack: [{ player_id: "p3", match_id: "m1", opponent: "Opp m1", match_date: "2026-11-04", owed_paise: 10000 }],
      progress: new Map([["m1", { due_paise: 40000, paid_paise: 30000 }]]) });
    await renderScreen(<TeamScreen />);
    await user.press(await screen.findByText("Dues"));
    expect(screen.getByTestId("dues-chip-all")).toBeOnTheScreen();
    await user.press(screen.getByTestId("dues-chip-m1"));
    expect(screen.getByTestId("match-dues-summary")).toHaveTextContent("₹300 of ₹400 collected | 1 still to pay");
    expect(screen.getByTestId("payback-later")).toBeOnTheScreen();
  });
});

describe("Dues rows (0.5.5, owner 17 Dec)", () => {
  it("who owes can be swiped left to remind, with the tip; Pay back sits beside the amount", async () => {
    const user = userEvent.setup();
    mockTeam.mockResolvedValue({ ...team("c1", "captain", null),
      dues: [due("c1", "Amandeep Singh", 0), due("t2", "Rahul Sharma", 30000), due("p3", "Dev Patel", -10000)],
      roster: [...team("c1", "captain", null).roster, player("p3", "Dev Patel")],
      openDues: [{ player_id: "t2", match_id: "m1", opponent: "Opp m1", match_date: "2026-11-04", ord: 1, amt: 30000, left_paise: 30000, review_paise: 0 }],
      owedBack: [{ player_id: "p3", match_id: "m1", opponent: "Opp m1", match_date: "2026-11-04", owed_paise: 10000 }],
      progress: new Map() });
    await renderScreen(<TeamScreen />);
    await user.press(await screen.findByText("Dues"));
    expect(screen.getByLabelText("Remind Rahul Sharma on WhatsApp")).toBeOnTheScreen();
    expect(screen.getByTestId("dues-swipe-t2-action", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText("Tip: swipe a player left to remind them on WhatsApp")).toBeOnTheScreen();
    expect(screen.queryByTestId("dues-swipe-p3-action", { includeHiddenElements: true })).toBeNull(); // owed money, nothing to remind
    expect(within(screen.getByTestId("dues-swipe-p3")).getByTestId("payback-later")).toBeOnTheScreen();
  });
});

describe("Team screen (batch 3)", () => {
  it("a ₹0 match says Waived on its ticket for the player; the Team ID shows at the bottom (4p)", async () => {
    const t = { ...team("t2", "player", null), manager: false };
    t.team = { ...t.team, short_id: "T-K7Q2M" } as typeof t.team;
    t.matches = [{ id: "m1", team_id: "t1", match_date: "2026-11-04", opponent: "Lions", venue: null, status: "finalized", finalized_at: "2026-11-04T10:00:00Z" }] as never[];
    t.mine = new Map([["m1", { paise: 0, played: true, waived: true, someWaived: false, reduced: false }]]) as never;
    mockTeam.mockResolvedValue(t);
    await renderScreen(<TeamScreen />);
    expect(await screen.findByLabelText("Waived")).toBeOnTheScreen();
    expect(screen.getByTestId("your-share")).toHaveTextContent("Your Share : ₹0");
    expect(screen.getByTestId("team-short-id")).toHaveTextContent("Team ID : T-K7Q2M");
  });
});

describe("Team screen: Under Lights (0.6.0)", () => {
  const settled = (id: string, date: string) => ({ id, team_id: "t1", match_date: date, opponent: `Opp ${id}`, venue: "Gymkhana", status: "finalized",
    finalized_at: `${date}T10:00:00Z`, first_finalized_at: `${date}T10:00:00Z`, archived_at: null });
  const paidUp = { due_paise: 1000, paid_paise: 1000, players_due: 2, players_paid: 2, my_left_paise: 0, my_share_paise: 500, my_in_review: false };

  it("the captain's strip: To Collect, In Review, Collected; Remind opens Dues; More has Team Profile and Payments", async () => {
    const user = userEvent.setup();
    mockTeam.mockResolvedValue({ ...team("c1", "captain", null), dues: [due("t2", "Rahul Sharma", 30000)], joinRequests: 2 });
    await renderScreen(<TeamScreen />);
    expect(await screen.findByTestId("board-collect")).toHaveTextContent("To Collect₹300");
    expect(screen.getByText("You're Captain & Treasurer")).toBeOnTheScreen();
    expect(screen.getByText("Players want to join")).toBeOnTheScreen();
    await user.press(screen.getByTestId("team-remind"));
    expect(await screen.findByTestId("dues-list")).toHaveTextContent(/Rahul Sharma/);
    await user.press(screen.getByTestId("more-menu"));
    await user.press(await screen.findByTestId("team-payments"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/payments");
  });

  it("settled matches are a pile: 1 of 3, See All lays them out", async () => {
    const user = userEvent.setup();
    const ms = [settled("m1", "2026-12-27"), settled("m2", "2026-12-26"), settled("m3", "2026-12-25")];
    mockTeam.mockResolvedValue({ ...team("c1", "captain", null), matches: ms, progress: new Map(ms.map((m) => [m.id, paidUp])) });
    await renderScreen(<TeamScreen />);
    expect(await screen.findByTestId("stack-count")).toHaveTextContent("1 of 3");
    await user.press(screen.getByTestId("stack-toggle"));
    expect(screen.getByTestId("stack-count")).toHaveTextContent("3 matches");
    expect(screen.getByText(/Opp m3/)).toBeOnTheScreen();
  });

  it("the pile goes round: next puts the front one at the back, before brings it back; no ticket is rebuilt", async () => {
    const ms = [settled("m1", "2026-12-27"), settled("m2", "2026-12-26"), settled("m3", "2026-12-25")];
    mockTeam.mockResolvedValue({ ...team("c1", "captain", null), matches: ms, progress: new Map(ms.map((m) => [m.id, paidUp])) });
    await renderScreen(<TeamScreen />);
    const front = () => [0, 1, 2].find((i) => screen.getByTestId(`stack-done-${i}`, { includeHiddenElements: true }).props.pointerEvents === "auto");
    const move = (actionName: string) => fireEvent(screen.getByTestId("stack-count"), "accessibilityAction", { nativeEvent: { actionName } });
    expect(await screen.findByTestId("stack-count")).toHaveTextContent("1 of 3");
    for (const [action, count, at] of [["Next older match", "2 of 3", 1], ["Match before", "1 of 3", 0], ["Match before", "3 of 3", 2]] as const) {
      await move(action);
      await waitFor(() => expect(screen.getByTestId("stack-count")).toHaveTextContent(count), { timeout: 3000 });
      // The count changes at the swipe; the front ticket once the movement is over.
      await waitFor(() => expect(front()).toBe(at), { timeout: 3000 });
      await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
    }
  });

  it("a player's strip shows what he owes, and Pay", async () => {
    const user = userEvent.setup();
    mockTeam.mockResolvedValue({ ...team("p9", "player", null), manager: false,
      myRow: { team_id: "t1", team_name: "Sky Hawks", member_status: "active", owed_paise: 45000, paid_in_paise: 0, net_paise: 45000, pending_claims_paise: 0 } });
    await renderScreen(<TeamScreen />);
    expect(await screen.findByText("You Owe")).toBeOnTheScreen();
    await user.press(screen.getByTestId("team-pay"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/pay");
  });
});
