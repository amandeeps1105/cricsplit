import { screen, userEvent, within } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import Squad from "@/app/team/[id]/squad";
import { renderScreen } from "../../test/render";

const mockActions = {
  addPlayer: jest.fn(), setTreasurer: jest.fn(), removePlayer: jest.fn(), transferCaptaincy: jest.fn(), setAutoReminders: jest.fn(),
  renameTeam: jest.fn(), closeTeam: jest.fn(), reopenTeam: jest.fn(), deleteTeam: jest.fn(), writeOffDues: jest.fn(),
  answerJoinRequest: jest.fn(), shareJoinLink: jest.fn(), stopJoinLink: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/links", () => ({ openSite: jest.fn(), emailSupport: jest.fn() }));
jest.mock("@/lib/config", () => ({ CONFIG: { site: "https://beta.cricsplit.com" } }));
jest.mock("@/lib/query", () => ({ keys: { squad: (id: string) => ["squad", id] }, refreshTeam: jest.fn() }));
const mockSquad = jest.fn();
const mockCard = jest.fn();
jest.mock("@/lib/data", () => ({ loadSquad: () => mockSquad(), loadPlayerCard: (t: string, p: string) => mockCard(t, p) }));

const player = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  player_id: id, full_name: name, avatar_url: null, verified: true, member_status: "active", role: "player", upi_id: null,
  phone: "919876500000", player_types: [], pay_grade: null, dues_count: 0, ...extra,
});
const squad = (role: "captain" | "player") => ({
  team: { id: "t1", name: "Sky Hawks", captain_id: "me", treasurer_id: null, logo_url: null, closed_at: null, auto_reminders: true },
  myId: role === "captain" ? "me" : "p1", role, manager: role === "captain", captain: role === "captain",
  roster: [player("me", "Amandeep Singh", { role: "captain" }), player("p1", "Rahul Sharma", { pay_grade: "A", upi_id: "ra•••@okaxis" }), player("p2", "Dev Patel", { verified: false })],
  notReceived: new Map(), dues: [], life: { finalized: 1, drafts: 1, payments: 0, transfers: 0, unsettled: 0, in_review: 0, holding: 0, closed_at: null },
  leaving: new Map(), former: [], coverOptions: new Map(),
  allowance: role === "captain" ? { team_max: 50, team_count: 3, hour_left: 20, day_left: 30, paused_until: null } as { team_max: number; team_count: number; hour_left: number; day_left: number; paused_until: string | null } : null,
  lastSeen: new Map<string, string>(),
  access: { signupsOpen: true, giveUpOpen: true },
  join: role === "captain" ? { link: null as { token: string; expires_at: string } | null, requests: [] as Record<string, unknown>[] } : null,
});

beforeEach(() => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1" });
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  // Confirm every dialog with its last (action) button.
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
});

describe("Player card (4p)", () => {
  it("tapping a teammate's name in the squad shows his Form card, nothing private", async () => {
    const user = userEvent.setup();
    mockCard.mockResolvedValue({ full_name: "Rahul Sharma", avatar_url: null, player_types: [], pay_grade: "A", dues_count: 2,
      on_time_pct: 100, avg_days_to_pay: 0.2, streak: 2, role: "treasurer", verified: true, last_played: "2026-12-28" });
    mockSquad.mockResolvedValue(squad("player"));
    await renderScreen(<Squad />);
    await user.press(await screen.findByTestId("name-p1"));
    expect(mockCard).toHaveBeenCalledWith("t1", "p1");
    const card = await screen.findByTestId("player-card");
    expect(within(card).getByText("Based on 2 matches so far")).toBeOnTheScreen();
    expect(within(card).getByText(/Form$/)).toBeOnTheScreen();
    expect(within(card).getByText("Treasurer")).toBeOnTheScreen();
    expect(within(card).getByTestId("card-verified")).toBeOnTheScreen();
    expect(within(card).getByText("Last played 28 Dec")).toBeOnTheScreen();
    expect(within(card).queryByText(/okaxis|98765/)).toBeNull();
    // The screen behind is dimmed by its own layer (owner, 17 Dec); a tap on the card keeps it open, outside closes it.
    expect(screen.getByTestId("modal-dim", { includeHiddenElements: true })).toBeOnTheScreen();
    await user.press(within(card).getByText("Based on 2 matches so far"));
    expect(screen.getByTestId("player-card")).toBeOnTheScreen();
    await user.press(screen.getByLabelText("Close"));
    expect(screen.queryByTestId("player-card")).toBeNull();
  });
});

describe("Team profile (captain)", () => {
  it("adds a player through our server and shows the database's message on refusal", async () => {
    const user = userEvent.setup();
    mockSquad.mockResolvedValue(squad("captain"));
    await renderScreen(<Squad />);
    expect(await screen.findByText("3 of 50 places used")).toBeOnTheScreen();
    await user.press(screen.getByTestId("fold-add-head"));
    await user.type(await screen.findByLabelText("Name"), "Kabir Mehta");
    await user.type(screen.getByLabelText("Mobile number"), "9876543210");
    expect(screen.getByText("New to CricSplit? They show as Verified once they log in with this number. Tap Invite in their row to send them the link."))
      .toBeOnTheScreen();
    expect(screen.getByText("3 of 50 places used. You can add 20 more right now (up to 20 an hour and 30 a day).")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Add to team" }));
    expect(mockActions.addPlayer).toHaveBeenCalledWith("t1", "Kabir Mehta", "9876543210");
    expect(await screen.findByText("Player added.")).toBeOnTheScreen();

    mockActions.addPlayer.mockResolvedValueOnce({ error: "This number is already in the team." });
    await user.type(screen.getByLabelText("Name"), "Again");
    await user.type(screen.getByLabelText("Mobile number"), "9876543210");
    await user.press(screen.getByRole("button", { name: "Add to team" }));
    expect(await screen.findByText("This number is already in the team.")).toBeOnTheScreen();
  });

  it("player cards: verified tick, masked number, Form, chips only for roles and warnings, the invite for the unverified", async () => {
    const user = userEvent.setup();
    const d = squad("captain");
    d.roster[1] = player("p1", "Rahul Sharma", { pay_grade: "A", player_types: ["batsman"], whatsapp_ok: false });
    mockSquad.mockResolvedValue(d);
    await renderScreen(<Squad />);
    expect(await screen.findByText("3 players, 1 not verified yet")).toBeOnTheScreen();
    const rahul = screen.getByTestId("player-p1");
    expect(within(rahul).getByRole("button", { name: "Verified" })).toBeOnTheScreen();
    expect(within(rahul).getByTestId("player-what")).toHaveTextContent("Batter  |  +91 ••••• •0000");
    expect(within(rahul).getByLabelText("Form A")).toBeOnTheScreen();
    expect(within(rahul).getByText("Not on WhatsApp")).toBeOnTheScreen();
    expect(within(rahul).queryByText("Registered")).toBeNull();
    await user.press(within(rahul).getByRole("button", { name: "Verified" }));
    expect(await screen.findByText(/has logged in with his WhatsApp number\./)).toBeOnTheScreen();
    const dev = screen.getByTestId("player-p2");
    expect(within(dev).queryByRole("button", { name: "Verified" })).toBeNull();
    expect(within(dev).getByLabelText("New, no history yet")).toBeOnTheScreen();
    expect(within(dev).getByTestId("player-what")).toHaveTextContent(/^Not verified yet/);
    expect(within(dev).getByRole("button", { name: "Invite on WhatsApp: Dev Patel" })).toBeOnTheScreen();
    expect(within(rahul).queryByRole("button", { name: /Invite on WhatsApp/ })).toBeNull();
    // No ⋮ on your own card.
    expect(within(screen.getByTestId("player-me")).queryByRole("button", { name: /More options/ })).toBeNull();
    expect(screen.getByText("•  1 draft match to finalize or delete")).toBeOnTheScreen();
  });

  it("the ⋮ menu: Make treasurer, Make captain (verified only), Remove from team with its question", async () => {
    const user = userEvent.setup();
    mockSquad.mockResolvedValue(squad("captain"));
    await renderScreen(<Squad />);
    await user.press(await screen.findByRole("button", { name: "More options for Rahul Sharma" }));
    expect(screen.getByTestId("make-captain")).toBeOnTheScreen();
    await user.press(screen.getByTestId("make-treasurer"));
    expect(mockActions.setTreasurer).toHaveBeenCalledWith("t1", "p1");
    expect(screen.queryByTestId("player-menu-panel")).toBeNull();

    await user.press(screen.getByRole("button", { name: "More options for Dev Patel" }));
    expect(screen.queryByTestId("make-captain")).toBeNull();
    await user.press(screen.getByTestId("remove-player"));
    expect(Alert.alert).toHaveBeenLastCalledWith("Remove from team", "Remove Dev from the team? Their history and dues stay.", expect.anything());
    expect(mockActions.removePlayer).toHaveBeenCalledWith("t1", "p2");
  });

  it("Make treasurer needs a UPI ID: greyed with the reason, and Remind on WhatsApp for a verified player (section R)", async () => {
    const user = userEvent.setup();
    const { Linking } = jest.requireActual<typeof import("react-native")>("react-native");
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const s = squad("captain");
    s.roster.push(player("p3", "Karan Mehta", { phone: "919811022334" }));
    mockSquad.mockResolvedValue(s);
    await renderScreen(<Squad />);
    await user.press(await screen.findByRole("button", { name: "More options for Karan Mehta" }));
    const greyed = screen.getByTestId("treasurer-needs-upi");
    expect(within(greyed).getByText(/Karan hasn't added a UPI ID yet\. He needs one to collect money/)).toBeOnTheScreen();
    expect(screen.queryByTestId("make-treasurer")).toBeNull();
    await user.press(screen.getByTestId("upi-reminder"));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/919811022334\?text=Hi%20Karan.*beta\.cricsplit\.com%2Fprofile/));
    expect(mockActions.setTreasurer).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: "More options for Dev Patel" }));
    expect(screen.getByText(/Dev hasn't logged in yet\. Once he logs in and adds a UPI ID/)).toBeOnTheScreen();
    expect(screen.queryByTestId("upi-reminder")).toBeNull();
  });

  it("Report is in every ⋮ menu, and opens the Report screen for that player", async () => {
    const user = userEvent.setup();
    mockSquad.mockResolvedValue(squad("player"));
    await renderScreen(<Squad />);
    await user.press(await screen.findByRole("button", { name: "More options for Dev Patel" }));
    expect(screen.queryByTestId("make-treasurer")).toBeNull();
    expect(screen.queryByTestId("remove-player")).toBeNull();
    await user.press(screen.getByTestId("report-player"));
    expect(router.push).toHaveBeenCalledWith("/report?player=p2");
  });

  it("Last seen under the Form line, when the admin's switch lets captains see it (never on your own card)", async () => {
    mockSquad.mockResolvedValue({ ...squad("captain"), lastSeen: new Map([["p1", new Date(Date.now() - 3 * 86400000).toISOString()]]) });
    await renderScreen(<Squad />);
    expect(await within(await screen.findByTestId("player-p1")).findByText("Last seen 3 days ago")).toBeOnTheScreen();
    expect(screen.getAllByTestId("last-seen")).toHaveLength(1);
  });

  it("adding is paused after 3 numbers that couldn't get WhatsApp", async () => {
    const d = squad("captain");
    mockSquad.mockResolvedValue({ ...d, allowance: { ...d.allowance!, paused_until: "2026-11-27T16:10:00Z" } });
    await renderScreen(<Squad />);
    expect(await screen.findByText("Paused until 27 Nov, 9:40 pm")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("fold-add-head"));
    expect(await screen.findByText("Adding players is paused until 27 Nov, 9:40 pm: 3 numbers you added couldn't get WhatsApp messages. Check the numbers with your players."))
      .toBeOnTheScreen();
  });
});

describe("Writing off a leaving player's dues", () => {
  it("chooses Forgive or Give up, who covers it, and a reason", async () => {
    const user = userEvent.setup();
    mockSquad.mockResolvedValue({
      ...squad("captain"),
      leaving: new Map([["p1", { player_id: "p1", requested_at: "2026-11-20", owes_paise: 50000, holds_paise: 0 }]]),
      coverOptions: new Map([["p1", [{ player_id: "me", full_name: "Amandeep Singh" }]]]),
    });
    await renderScreen(<Squad />);
    const box = await screen.findByTestId("write-off");
    await user.press(within(box).getByTestId("writeoff-give_up"));
    await user.press(within(box).getByTestId("writeoff-cover"));
    await user.press(within(box).getByText("Amandeep Singh (me)"));
    await user.type(within(box).getByTestId("writeoff-reason"), "Left the company");
    await user.press(within(box).getByTestId("writeoff-send"));
    expect(mockActions.writeOffDues).toHaveBeenCalledWith({ teamId: "t1", playerId: "p1", kind: "give_up", reason: "Left the company", cover: "player:me" });
  });
});

describe("Team profile (player)", () => {
  it("shows the squad without any captain tools", async () => {
    mockSquad.mockResolvedValue(squad("player"));
    await renderScreen(<Squad />);
    expect(await screen.findByText("Rahul Sharma")).toBeOnTheScreen();
    expect(within(screen.getByTestId("player-p1")).getByText("(You)")).toBeOnTheScreen();
    expect(within(screen.getByTestId("player-p1")).getByLabelText("Form A")).toBeOnTheScreen();
    expect(screen.queryByTestId("team-sections")).not.toBeOnTheScreen();
    expect(within(screen.getByTestId("player-p1")).queryByRole("button", { name: /More options/ })).not.toBeOnTheScreen();
    expect(within(screen.getByTestId("player-p2")).queryByText("+91 ••••• •0000")).toBeNull();
    expect(screen.queryByTestId("auto-reminders")).not.toBeOnTheScreen();
  });
});

// Owner, 17 Dec 2026 (option B): an old payment that didn't arrive is shown only while the player still owes.
describe("Payments not received (captain)", () => {
  it("shows for a player who still owes, not for one who's paid up since", async () => {
    mockSquad.mockResolvedValue({ ...squad("captain"),
      notReceived: new Map([["p1", 1], ["p2", 2]]),
      dues: [{ player_id: "p1", net_paise: 0, held_paise: 0 }, { player_id: "p2", net_paise: 5000, held_paise: 0 }] });
    await renderScreen(<Squad />);
    expect(await screen.findByText("2 payments not received")).toBeOnTheScreen();
    expect(screen.queryByText("1 payment not received")).toBeNull();
  });
});

describe("Team join link (APP-ROUND 16)", () => {
  it("the captain approves who asked to join, and makes the link", async () => {
    const user = userEvent.setup();
    const d = squad("captain");
    d.join = { link: null, requests: [{ id: "j1", full_name: "Kabir Mehta", avatar_url: null, phone_masked: "+91 ••••• •0042", played_before: true, asked_at: "2026-12-28T10:00:00Z" }] };
    mockSquad.mockResolvedValue(d);
    await renderScreen(<Squad />);
    const box = await screen.findByTestId("join-requests");
    expect(within(box).getByText("Wants to Join (1)")).toBeOnTheScreen();
    expect(within(box).getByText("+91 ••••• •0042 | Was in this team before")).toBeOnTheScreen();
    await user.press(within(box).getByRole("button", { name: "Approve Kabir Mehta" }));
    expect(mockActions.answerJoinRequest).toHaveBeenCalledWith("j1", true);
    await user.press(screen.getByTestId("fold-join-head"));
    await user.press(await screen.findByTestId("make-join-link"));
    expect(mockActions.shareJoinLink).toHaveBeenCalledWith("t1");
  });

  it("a live link: Share, Copy and Switch off", async () => {
    const user = userEvent.setup();
    const d = squad("captain");
    d.join = { link: { token: "abc123", expires_at: "2027-01-04T10:00:00Z" }, requests: [] };
    mockSquad.mockResolvedValue(d);
    await renderScreen(<Squad />);
    expect(await screen.findByText("Works until 4 Jan, 3:30 pm")).toBeOnTheScreen();
    await user.press(screen.getByTestId("fold-join-head"));
    await user.press(await screen.findByTestId("stop-join-link"));
    await user.press(await screen.findByText("Switch off"));
    expect(mockActions.stopJoinLink).toHaveBeenCalledWith("t1");
  });
});
