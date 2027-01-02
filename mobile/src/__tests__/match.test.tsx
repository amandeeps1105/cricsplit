import { act, screen, userEvent, within } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Linking } from "react-native";
import MatchScreen from "@/app/match/[id]";
import SplitScreen from "@/app/match/[id]/split";
import NewCost from "@/app/match/[id]/cost/new";
import NewMatch from "@/app/team/[id]/match/new";
import { renderScreen } from "../../test/render";

const mockActions = {
  finalizeMatch: jest.fn(), setWaiver: jest.fn(), deleteMatch: jest.fn(), reopenMatch: jest.fn(), archiveMatch: jest.fn(),
  saveExpense: jest.fn(), createMatch: jest.fn(), addAdjustment: jest.fn(), closeAdjustment: jest.fn(), questionAdjustment: jest.fn(),
  answerQuestion: jest.fn(), withdrawQuestion: jest.fn(), settleAdjustment: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
const mockOpenSite = jest.fn();
jest.mock("@/lib/links", () => ({ openSite: (p: string) => mockOpenSite(p) }));
const mockProofLink = jest.fn(async (_id: string) => "https://x.supabase.co/signed/proof.jpg");
jest.mock("@/lib/proof", () => ({ proofLink: (id: string) => mockProofLink(id) }));
jest.mock("@/lib/query", () => ({
  keys: { match: (id: string) => ["match", id], newMatch: (id: string) => ["newMatch", id], bell: ["bell"], managesTeam: ["m"] },
  refreshMatch: jest.fn(), refreshTeam: jest.fn(),
}));
const mockLoadMatch = jest.fn();
const mockLoadNewMatch = jest.fn();
const mockCard = jest.fn();
jest.mock("@/lib/data", () => ({
  loadPlayerCard: (t: string, p: string) => mockCard(t, p),
  loadMatch: () => mockLoadMatch(), loadNewMatch: () => mockLoadNewMatch(), loadBell: () => Promise.resolve(null), loadManagesTeam: () => Promise.resolve(false),
}));

const person = (id: string, name: string) => ({ player_id: id, full_name: name, avatar_url: null, member_status: "active", verified: true });
const roster = [person("cap", "Amandeep Singh"), person("p1", "Rahul Sharma"), person("p2", "Dev Patel")];
const parts = roster.map((r) => ({ player_id: r.player_id, waived: false, waive_reason: null as string | null }));

function matchData(o: { me: string; manager: boolean; status: "draft" | "finalized"; proofsBy?: Map<string, string[]> }) {
  const finalized = o.status === "finalized";
  return {
    match: { id: "m1", team_id: "t1", match_date: "2026-11-21", opponent: "Infosys", venue: "Sector 21", status: o.status,
      finalized_at: finalized ? "2026-11-21T10:00:00Z" : null, first_finalized_at: finalized ? "2026-11-21T10:00:00Z" : null, archived_at: null },
    team: { id: "t1", name: "Office XI", captain_id: "cap", treasurer_id: null, logo_url: null, closed_at: null },
    myId: o.me, manager: o.manager, captain: o.manager, roster, participants: parts,
    expenses: [{ id: "e1", amount_paise: 300000, category: "ground", description: "Ground fee", paid_by: "cap", split_type: "all", adjustment_id: null }],
    shares: finalized || o.manager ? roster.map((r) => ({ expense_id: "e1", player_id: r.player_id, amount_paise: 100000, adjustment: "none", fixed_paise: null })) : [],
    adjustments: [], myLeft: finalized && !o.manager ? 100000 : null, myInReview: false,
    payDetails: finalized ? [
      { player_id: "p1", status: "unpaid", amt: 50000, paid: 0, paid_dates: null, methods: null, review_since: null },
      { player_id: "cap", status: "collector", amt: 50000, paid: 50000, paid_dates: null, methods: null, review_since: null },
    ] : [],
    unpaid: finalized && o.manager ? [{ name: "Rahul Sharma", leftPaise: 100000 }] : [],
    proofsBy: (o.proofsBy ?? new Map()) as Map<string, string[]>,
    log: [] as { at: string; who: string; what: string; tone: "green" | "gold" | "red" | "neutral" }[],
    payBacks: new Map(),
  };
}

beforeEach(() => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "m1" });
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  mockOpenSite.mockReset();
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});

describe("Match", () => {
  it("a player sees his share, how it was worked out, who has paid, and Pay", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(matchData({ me: "p1", manager: false, status: "finalized" }));
    await renderScreen(<MatchScreen />);
    // My Share opens first: the line, and the total.
    const mine = await screen.findByTestId("my-share");
    expect(within(mine).getByText("₹3,000 shared among All")).toBeOnTheScreen();
    expect(within(mine).getByText("Your share")).toBeOnTheScreen();
    await user.press(screen.getByTestId("tab-squad"));
    expect(within(screen.getByTestId("owes-p1")).getByText("Not paid")).toBeOnTheScreen();
    expect(screen.queryByTestId("finalize")).toBeNull();
    await user.press(screen.getByTestId("match-pay"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/pay");
  });

  it("Match PDF: Coming Soon for everyone, only once the match is settled; the admin keeps his download (owner, 2 Jan 2027)", async () => {
    const user = userEvent.setup();
    const see = async (paid: number, o: object = {}) => {
      mockLoadMatch.mockResolvedValue({ ...matchData({ me: "p1", manager: false, status: "finalized" }), progress: { due_paise: 200000, paid_paise: paid }, ...o });
      const s = await renderScreen(<MatchScreen />);
      await user.press(await screen.findByTestId("tab-scorecard"));
      const found = { soon: !!screen.queryByTestId("pdf-soon"), pdf: !!screen.queryByTestId("match-pdf"), button: screen.queryByRole("button", { name: "Coming Soon" }) };
      if (found.button) expect(found.button).toBeDisabled();
      await s.unmount();
      return [found.soon, found.pdf];
    };
    expect(await see(100000)).toEqual([false, false]);
    expect(await see(200000)).toEqual([true, false]);
    expect(await see(200000, { adminAccount: true })).toEqual([false, true]);
  });

  it("shows View screenshot on a paid line, and opens it full screen (section T2)", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(matchData({ me: "cap", manager: true, status: "finalized", proofsBy: new Map([["p1", ["pay-1"]], ["p2", ["pay-2", "pay-3"]]]) }));
    await renderScreen(<MatchScreen />);
    const one = await screen.findByTestId("match-proof-p1");
    expect(within(one).getByText("View screenshot")).toBeOnTheScreen();
    expect(screen.getAllByTestId("match-proof-p2").map((e) => within(e).getByText(/View screenshot \d/).props.children)).toEqual(["View screenshot 1", "View screenshot 2"]);
    await user.press(one);
    expect(mockProofLink).toHaveBeenCalledWith("pay-1");
    expect(await screen.findByTestId("proof-full")).toBeOnTheScreen();
  });

  it("a captain finalizes a draft by sliding Share Dues; Dues Shared shows at once (4r, section 38)", async () => {
    mockLoadMatch.mockResolvedValue(matchData({ me: "cap", manager: true, status: "draft" }));
    await renderScreen(<MatchScreen />);
    expect(await screen.findByTestId("share-note")).toHaveTextContent(/players get their QR code on WhatsApp/);
    const slide = screen.getByTestId("finalize");
    expect(slide).toHaveAccessibleName("Slide to Share Dues");
    expect(mockActions.finalizeMatch).not.toHaveBeenCalled();
    // A screen reader's "activate" stands in for the slide.
    await act(async () => { slide.props.onAccessibilityAction({ nativeEvent: { actionName: "activate" } }); });
    expect(mockActions.finalizeMatch).toHaveBeenCalledWith("m1");
    expect(await screen.findByText(/Dues Shared/)).toBeOnTheScreen();
  });

  it("a captain waives a match fee with a reason, seeing what it waives (4r)", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(matchData({ me: "cap", manager: true, status: "draft" }));
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-shares"));
    const rahul = await screen.findByTestId("owes-p1");
    await user.press(within(rahul).getByRole("button", { name: "Waive match fee" }));
    expect(within(rahul).getByTestId("waive-effect")).toHaveTextContent("Waives ₹1,000 (Ground Fee).");
    // No reason: refused before anything is sent.
    await user.press(within(rahul).getByTestId("waive-fee"));
    expect(await within(rahul).findByText("Pick or type a reason.")).toBeOnTheScreen();
    expect(mockActions.setWaiver).not.toHaveBeenCalled();
    // A junk typed reason: refused too.
    await user.press(within(rahul).getByRole("button", { name: "Why waive Rahul Sharma: Something else…" }));
    await user.type(within(rahul).getByPlaceholderText("Type the reason"), "na");
    await user.press(within(rahul).getByTestId("waive-fee"));
    expect(await within(rahul).findByText(/real reason/)).toBeOnTheScreen();
    // A quick pick works.
    await user.press(within(rahul).getByRole("button", { name: "Why waive Rahul Sharma: Player of the match" }));
    await user.press(within(rahul).getByTestId("waive-fee"));
    expect(mockActions.setWaiver).toHaveBeenCalledWith("m1", "p1", true, "Player of the match");
  });

  it("finalized: each cost opens to show how it was split, then your sum and Still looks wrong (4r)", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(matchData({ me: "p1", manager: false, status: "finalized" }));
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-scorecard"));
    expect(screen.getByText("Tap a cost to see how it was split.")).toBeOnTheScreen();
    expect(screen.queryByTestId("cost-0-how")).toBeNull();
    await user.press(screen.getByTestId("cost-0"));
    const how = screen.getByTestId("cost-0-how");
    expect(within(how).getByText("Amandeep Singh paid ₹3,000 for it, so the team pays him back.")).toBeOnTheScreen();
    expect(within(how).getByText("Shared by everyone who played.")).toBeOnTheScreen();
    expect(within(how).getByText("₹3,000 for 3 players: ₹1,000 each.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("tab-share"));
    expect(screen.getByText("Looks wrong? Ask Amandeep, or report it from the menu at the top.")).toBeOnTheScreen();
  });

  it("Understand the Split Better: its own screen, and the player owed is told who pays him; the net line too (4u, 4s)", async () => {
    const user = userEvent.setup();
    const d = matchData({ me: "p1", manager: false, status: "finalized" });
    d.expenses = [{ ...d.expenses[0], paid_by: "p1" }];
    mockLoadMatch.mockResolvedValue(d);
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-scorecard"));
    await user.press(screen.getByTestId("split-better-link"));
    expect(router.push).toHaveBeenCalledWith("/match/m1/split");
    await renderScreen(<SplitScreen />);
    expect(within(await screen.findByTestId("split-row-p1")).getByText("owed ₹2,000")).toBeOnTheScreen();
    expect(within(screen.getByTestId("split-row-p2")).getByText("owes ₹1,000")).toBeOnTheScreen();
    expect(screen.getByTestId("split-table-payback")).toHaveTextContent("Amandeep will collect what you're owed (₹2,000) from the others, then pay you by UPI or cash.");
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-squad"));
    expect(within(screen.getByTestId("owes-p1")).getByTestId("net-line"))
      .toHaveTextContent("₹1,000 share − ₹3,000 paid upfront = team owes you ₹2,000. Amandeep will pay you back");
  });

  it("the captain sees the match log, 10 lines then more; everyone sees the Match ID; the waiver line counts every kind (4p)", async () => {
    const user = userEvent.setup();
    const d = matchData({ me: "cap", manager: true, status: "finalized" });
    d.log = Array.from({ length: 12 }, (_, k) => ({ at: "2026-11-21T10:00:00Z", who: "Amandeep Singh", what: `did thing ${k}`, tone: "neutral" as const }));
    (d.match as Record<string, unknown>).short_id = "M-K7Q2MX";
    d.participants = [{ ...parts[0] }, { ...parts[1], waived: true, waive_reason: "Injured" }, { ...parts[2] }];
    d.shares = d.shares.map((x) => (x.player_id === "p1" ? { ...x, amount_paise: 0 } : x));
    mockLoadMatch.mockResolvedValue(d);
    await renderScreen(<MatchScreen />);
    expect(await screen.findByText("1 waived")).toBeOnTheScreen();
    await user.press(screen.getByTestId("tab-adjust"));
    expect(await screen.findByText("Match log")).toBeOnTheScreen();
    expect(screen.getByText("12 entries | only captain, treasurer and admin")).toBeOnTheScreen();
    expect(screen.queryByText(/did thing 0/)).toBeNull();
    await user.press(screen.getByTestId("match-log-open"));
    expect(screen.getByText(/did thing 9/)).toBeOnTheScreen();
    expect(screen.queryByText(/did thing 10/)).toBeNull();
    await user.press(screen.getByTestId("match-log-more"));
    expect(screen.getByText(/did thing 11/)).toBeOnTheScreen();
    expect(screen.getByTestId("match-short-id")).toHaveTextContent("Match ID : M-K7Q2MX");
    expect(screen.queryByText(/Collected .* so far/)).toBeNull();
  });

  it("players don't get the match log; tapping a name opens his card (4p)", async () => {
    const user = userEvent.setup();
    mockCard.mockResolvedValue({ full_name: "Dev Patel", avatar_url: null, player_types: [], pay_grade: null, dues_count: 0, on_time_pct: null, avg_days_to_pay: null, streak: 0 });
    mockLoadMatch.mockResolvedValue(matchData({ me: "p1", manager: false, status: "finalized" }));
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-squad"));
    await user.press(await screen.findByTestId("name-p2"));
    expect(mockCard).toHaveBeenCalledWith("t1", "p2");
    expect(within(await screen.findByTestId("player-card")).getByText("No history yet. Rated after their first match")).toBeOnTheScreen();
    expect(screen.queryByText("Match log")).toBeNull();
  });

  it("a player whose share is all In Review sees a resting In Review card, not Pay (4ab)", async () => {
    mockLoadMatch.mockResolvedValue({ ...matchData({ me: "p1", manager: false, status: "finalized" }), myInReview: true });
    await renderScreen(<MatchScreen />);
    expect(await screen.findByTestId("match-in-review")).toHaveTextContent("In ReviewWaiting for Amandeep to approve₹1,000");
    expect(screen.queryByTestId("match-pay")).toBeNull();
  });

  it("no Waive match fee until there's an Everyone cost (4r)", async () => {
    const d = matchData({ me: "cap", manager: true, status: "draft" });
    d.expenses = [{ ...d.expenses[0], split_type: "selected" }];
    mockLoadMatch.mockResolvedValue(d);
    await renderScreen(<MatchScreen />);
    await userEvent.setup().press(await screen.findByTestId("tab-shares"));
    const rahul = await screen.findByTestId("owes-p1");
    expect(within(rahul).queryByRole("button", { name: "Waive match fee" })).toBeNull();
  });

  it("shows waiver lines and lets the captain undo a waiver without a reason", async () => {
    const user = userEvent.setup();
    const d = matchData({ me: "cap", manager: true, status: "draft" });
    d.participants = d.participants.map((p) => (p.player_id === "p1" ? { ...p, waived: true, waive_reason: "Birthday" } : p));
    mockLoadMatch.mockResolvedValue(d);
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-shares"));
    const rahul = await screen.findByTestId("owes-p1");
    expect(within(rahul).getByText("Waived: Birthday")).toBeOnTheScreen();
    await user.press(within(rahul).getByRole("button", { name: "Undo waiver" }));
    await user.press(within(rahul).getByTestId("remove-waiver"));
    expect(mockActions.setWaiver).toHaveBeenCalledWith("m1", "p1", false, "");
  });

  it("after finalizing, the captain reminds only those who haven't paid", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(matchData({ me: "cap", manager: true, status: "finalized" }));
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("remind-unpaid"));
    const url = (Linking.openURL as jest.Mock).mock.calls[0][0] as string;
    expect(decodeURIComponent(url)).toContain("Rahul Sharma: ₹1,000");
  });
});

const archived = (o: { me: string; manager: boolean }) => {
  const d = matchData({ ...o, status: "finalized" });
  return {
    ...d, admin: false,
    match: { ...d.match, archived_at: "2026-11-23T10:00:00Z" },
    adjustments: [{
      id: "a1", kind: "extra", amount_paise: 60000, category: "balls", reason: "Balls, forgot to add", paid_by_name: "Amandeep Singh", status: "pending",
      counts_from: "2099-01-01T00:00:00Z", counted_at: null, corrects: null, closed_note: null, created_at: "2026-11-23T10:00:00Z", players: 3,
      my_part: 20000, shares: o.manager ? [{ name: "Rahul Sharma", amount_paise: 20000 }] : null,
      questions: o.manager ? [{ id: "q1", mine: false, asker: "Rahul Sharma", reason: "We had balls", answer: null, withdrawn: false, created_at: "2026-11-23T11:00:00Z" }] : [],
    }],
  };
};

describe("Adjustments", () => {
  it("a player questions an extra cost before it counts", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(archived({ me: "p1", manager: false }));
    await renderScreen(<MatchScreen />);
    expect(await screen.findByText("Your part: +₹200")).toBeOnTheScreen();
    await user.press(screen.getByTestId("question-this"));
    await user.type(screen.getByTestId("note-input"), "We never bought balls");
    await user.press(screen.getByTestId("note-submit"));
    expect(mockActions.questionAdjustment).toHaveBeenCalledWith("a1", "We never bought balls");
  });

  it("the captain answers a question, and checks a big extra cost before adding it", async () => {
    const user = userEvent.setup();
    mockLoadMatch.mockResolvedValue(archived({ me: "cap", manager: true }));
    await renderScreen(<MatchScreen />);
    await user.press(await screen.findByTestId("tab-adjust"));
    const adj = await screen.findByTestId("adj-a1");
    await user.press(within(adj).getByRole("button", { name: "Answer" }));
    await user.type(within(adj).getByTestId("note-input"), "Two new balls on the day");
    await user.press(within(adj).getByTestId("note-submit"));
    expect(mockActions.answerQuestion).toHaveBeenCalledWith("q1", "Two new balls on the day");

    await user.press(screen.getByTestId("add-adjustment"));
    await user.type(screen.getByTestId("adj-amount"), "6000");
    await user.type(screen.getByTestId("adj-reason"), "Balls, forgot to add");
    await user.press(screen.getByTestId("adj-save"));
    expect(screen.getByText(/Each of 3 players will pay about ₹2,000 more/)).toBeOnTheScreen();
    expect(mockActions.addAdjustment).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("adj-confirm"));
    expect(mockActions.addAdjustment).toHaveBeenCalledWith(expect.objectContaining({ matchId: "m1", kind: "extra", amount: "6000", players: null, confirmBig: true, paidBy: "cap" }));
  });
});

describe("Add a cost", () => {
  it("what it was for and the amount first; Next waits for both; then it splits among everyone and saves (owner, 25 Dec 2026)", async () => {
    const user = userEvent.setup();
    const d = matchData({ me: "cap", manager: true, status: "draft" });
    mockLoadMatch.mockResolvedValue({ ...d, expenses: [], shares: [] });
    await renderScreen(<NewCost />);
    for (const k of ["1", "2", "0", "0"]) await user.press(await screen.findByTestId(`key-${k}`));
    expect(screen.getByTestId("amount-text")).toHaveTextContent("1,200");
    expect(screen.getByText("Now pick what it was for")).toBeOnTheScreen();
    expect(screen.getByTestId("pad-done")).toBeDisabled();
    await user.press(screen.getByTestId("cat-ground"));
    expect(screen.getByText("Ground Fee, ₹400 each if everyone shares")).toBeOnTheScreen();
    await user.press(screen.getByTestId("pad-done"));
    await user.press(screen.getByRole("button", { name: "Add ₹1,200" }));
    expect(mockActions.saveExpense).toHaveBeenCalledWith(expect.objectContaining({
      matchId: "m1", amount: "1200", category: "ground", splitType: "all", paidBy: "cap", sharers: [],
    }));
    expect(router.back).toHaveBeenCalled();
  });

  it("the tab follows what it's for; one line says what will happen; a player can't be charged for what he paid (4q, 4s)", async () => {
    const user = userEvent.setup();
    const d = matchData({ me: "cap", manager: true, status: "draft" });
    mockLoadMatch.mockResolvedValue({ ...d, expenses: [], shares: [] });
    await renderScreen(<NewCost />);
    for (const k of ["9", "0", "0"]) await user.press(await screen.findByTestId(`key-${k}`));
    await user.press(screen.getByTestId("cat-ground"));
    await user.press(screen.getByTestId("pad-done"));
    expect(screen.getByTestId("split-summary")).toHaveTextContent("Ground Fee | ₹900 split between 3 players");
    await user.press(screen.getByTestId("cat-food"));
    expect(screen.getByTestId("split-summary")).toHaveTextContent("Food | ₹900 split between 3 players");
    expect(screen.getByTestId("split-selected")).toBeSelected();
    // Reduce fee / Waive only on Everyone.
    expect(screen.queryByLabelText("Fee for Rahul Sharma: Normal share")).toBeNull();
    await user.press(screen.getByTestId("split-single"));
    expect(screen.getByTestId("split-summary")).toHaveTextContent("Food | ₹900 charged to Amandeep Singh");
    expect(screen.getByTestId("self-paid")).toHaveTextContent("Amandeep Singh paid for it himself, so there's nothing to split. No need to add it.");
    await user.press(screen.getByTestId("save-cost"));
    expect(mockActions.saveExpense).not.toHaveBeenCalled();
  });

  it("shows the database's refusal", async () => {
    const user = userEvent.setup();
    const d = matchData({ me: "cap", manager: true, status: "draft" });
    mockLoadMatch.mockResolvedValue({ ...d, expenses: [], shares: [] });
    mockActions.saveExpense.mockResolvedValueOnce({ error: "This match is finalized." });
    await renderScreen(<NewCost />);
    await user.press(await screen.findByTestId("key-5"));
    await user.press(screen.getByTestId("cat-balls"));
    await user.press(screen.getByTestId("pad-done"));
    await user.press(screen.getByTestId("save-cost"));
    expect(await screen.findByText("This match is finalized.")).toBeOnTheScreen();
  });

  it("isn't open to players", async () => {
    mockLoadMatch.mockResolvedValue(matchData({ me: "p1", manager: false, status: "draft" }));
    await renderScreen(<NewCost />);
    expect(await screen.findByTestId("redirect")).toHaveTextContent("/match/m1");
  });
});

describe("New match", () => {
  it("ticks last match's players and creates the match", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1" });
    mockLoadNewMatch.mockResolvedValue({
      team: { id: "t1", name: "Office XI", captain_id: "cap", treasurer_id: null, logo_url: null, closed_at: null },
      access: { canCreateMatch: true, canCreateTeam: true }, players: roster, lastPlayers: ["cap", "p1"], lastLabel: "vs TCS",
      myId: "cap", hasLast: true, lastVenue: "Sector 21", repeat: false, from: null, lastCosts: [],
    });
    mockActions.createMatch.mockResolvedValue({ matchId: "m9" });
    await renderScreen(<NewMatch />);
    expect(await screen.findByText("2 players, vs TCS")).toBeOnTheScreen();
    await user.type(screen.getByLabelText("Opponent"), "Wipro");
    await user.press(screen.getByTestId("pick-p2"));
    await user.press(screen.getByTestId("create-match"));
    expect(mockActions.createMatch).toHaveBeenCalledWith(expect.objectContaining({ teamId: "t1", opponent: "Wipro", players: ["cap", "p1", "p2"] }));
    expect(router.replace).toHaveBeenCalledWith("/match/m9");
  });
});
