import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import Admin from "@/app/admin";
import { renderScreen } from "../../test/render";

const mockActions = {
  sendConfirmCode: jest.fn(), checkConfirmCode: jest.fn(), sendMyEmailCode: jest.fn(), checkMyEmailCode: jest.fn(), adminSetSwitch: jest.fn(), adminRefreshGrades: jest.fn(), adminSetAppVersion: jest.fn(),
  adminRunReminders: jest.fn(), adminUndoContactChange: jest.fn(), adminPostAnnouncement: jest.fn(), adminEndAnnouncement: jest.fn(),
  adminSetCanCreateTeams: jest.fn(), adminDeletePlayer: jest.fn(), adminRenameTeam: jest.fn(), adminSetStanding: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { name: "Office XI" } }) }) }) }) } }));
const mockLoad: Record<string, jest.Mock> = {
  check: jest.fn(), overview: jest.fn(), players: jest.fn(), teams: jest.fn(), messages: jest.fn(), logins: jest.fn(), announcements: jest.fn(), standing: jest.fn(),
};
jest.mock("@/lib/data", () => ({
  loadAdminCheck: () => mockLoad.check(), loadAdminOverview: () => mockLoad.overview(), loadAdminPlayers: () => mockLoad.players(),
  loadAdminTeams: () => mockLoad.teams(), loadAdminMessages: () => mockLoad.messages(), loadAdminLogins: () => mockLoad.logins(),
  loadAdminAnnouncements: () => mockLoad.announcements(), findAdminPlayer: async (id: string) => (id === "p1" ? { player_id: "p1", full_name: "Kabir", phone: null, verified: true, login: "phone", avatar_url: null, teams: "Office XI", deleted: false } : null), loadAdminRoster: async () => [],
  loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null),
  loadAdminStanding: () => mockLoad.standing(),
}));

const OPEN = { admin: true, fresh_until: "2099-01-01T10:00:00Z", login_phone: "919205701105", email_ok: true, email: "am•••@gmail.com" };
const overview = {
  o: {
    players_registered: 42, players_not_registered: 7, players_deleted: 1, new_players_7d: 3, active_players_7d: 18, teams_active: 4, teams_closed: 1,
    matches_draft: 2, matches_finalized: 30, matches_7d: 3, costs_paise: 1_000_000, collected_paise: 800_000, outstanding_paise: 200_000,
    in_review: 2, in_review_paise: 50_000, deletion_pending: 0,
  },
  attention: [{ kind: "captain", title: "Office XI", detail: "The captain can't log in", team_id: "t1", ref_id: "t1", since: "2026-11-20T10:00:00Z" }],
  access: { teamsOpen: true, matchesOpen: true, signupsOpen: false, lastSeenCaptains: false },
  speed: [], versions: [], counts: { reports: 1, requests: 0, logins: 2, sent: 5, showing: null },
  weeks: [{ week: "2026-11-10", collected_paise: 100, dues_paise: 200 }, { week: "2026-11-17", collected_paise: 300, dues_paise: 100 }],
};

const players = () => ({
  total: 1, dups: [], blocked: new Set<string>(), standings: [] as unknown[],
  rows: [{ player_id: "p1", full_name: "Kabir", avatar_url: null, status: "registered", phone: "+91 ••••• •1105", phone_verified: true,
    email: null, email_verified: false, teams: "Office XI", team_count: 1, pay_grade: "A", dues_count: 0, owes_paise: 0,
    joined_at: "2026-01-01", last_active: new Date(Date.now() - 3 * 86400000).toISOString(), total: 1 }],
});

beforeEach(() => {
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  for (const f of Object.values(mockLoad)) f.mockReset();
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("Admin", () => {
  it("non-admins go back to Profile", async () => {
    mockLoad.check.mockResolvedValue({ admin: false });
    await renderScreen(<Admin />);
    expect(await screen.findByTestId("redirect")).toHaveTextContent("/profile");
  });

  it("is locked until a fresh WhatsApp code", async () => {
    mockLoad.check.mockResolvedValue({ admin: true, fresh_until: null, login_phone: "919205701105" });
    await renderScreen(<Admin />);
    expect(await screen.findByText("Locked")).toBeOnTheScreen();
    expect(screen.queryByTestId("tile-players")).toBeNull();
    expect(mockLoad.overview).not.toHaveBeenCalled();
  });

  it("after the WhatsApp code, a new admin login also needs the email code (security round, group 2)", async () => {
    const user = userEvent.setup();
    mockLoad.check.mockResolvedValueOnce({ ...OPEN, email_ok: false }).mockResolvedValue(OPEN);
    mockLoad.overview.mockResolvedValue(overview);
    await renderScreen(<Admin />);
    expect(await screen.findByText("One more step: your email")).toBeOnTheScreen();
    expect(mockLoad.overview).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("email-code-send"));
    expect(mockActions.sendMyEmailCode).toHaveBeenCalled();
    await user.type(screen.getByTestId("email-code"), "123456");
    await user.press(screen.getByTestId("email-code-confirm"));
    expect(mockActions.checkMyEmailCode).toHaveBeenCalledWith("123456");
    expect(await screen.findByText("18 of 42")).toBeOnTheScreen();
  });

  it("Overview: figures, needs attention, and the switches", async () => {
    const user = userEvent.setup();
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.overview.mockResolvedValue(overview);
    await renderScreen(<Admin />);
    // The board (Active This Week), the tiles, Money and Needs Attention, as the website.
    expect(await screen.findByText("18 of 42")).toBeOnTheScreen();
    expect(screen.getByText("80% of costs")).toBeOnTheScreen();
    expect(screen.getByLabelText("Players: 49")).toBeOnTheScreen();
    expect(screen.getByText("42 verified, 3 new")).toBeOnTheScreen();
    await user.press(screen.getByText("Office XI"));
    expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ s: "teams", team: "t1" }));
    await user.press(screen.getByTestId("admin-switches"));
    expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ s: "switches" }));
  });

  it("App Switches: the switches, as their own page", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "switches" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.overview.mockResolvedValue(overview);
    await renderScreen(<Admin />);
    await act(async () => { fireEvent(await screen.findByTestId("switch-signups_open"), "valueChange", true); });
    expect(mockActions.adminSetSwitch).toHaveBeenCalledWith("signups_open", true);
    expect(screen.getByText("Off: only you see when players last opened CricSplit.")).toBeOnTheScreen();
    await act(async () => { fireEvent(screen.getByTestId("switch-last_seen_captains"), "valueChange", true); });
    expect(mockActions.adminSetSwitch).toHaveBeenCalledWith("last_seen_captains", true);
  });

  it("Players: masked numbers only, and stop starting teams", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "players" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.players.mockResolvedValue(players());
    await renderScreen(<Admin />);
    expect(await screen.findByText("+91 ••••• •1105")).toBeOnTheScreen();
    expect(screen.getByText("Verified, Office XI")).toBeOnTheScreen();
    expect(screen.getByText("Last seen 3 days ago")).toBeOnTheScreen();
    await user.press(screen.getByLabelText("Manage Kabir"));
    await user.press(screen.getByText("Stop starting teams"));
    expect(mockActions.adminSetCanCreateTeams).toHaveBeenCalledWith("p1", false);
  });

  it("Players: sort by Last seen, Longest away or Name", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "players" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.players.mockResolvedValue(players());
    await renderScreen(<Admin />);
    await user.press(await screen.findByTestId("admin-sort"));
    await user.press(await screen.findByText("Longest away"));
    expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ s: "players", sort: "away" }));
  });

  it("Players: warn, hold or ban with a reason, then the history", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "players" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.players.mockResolvedValue(players());
    mockLoad.standing.mockResolvedValue([]);
    jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
    await renderScreen(<Admin />);
    await user.press(await screen.findByLabelText("Manage Kabir"));
    await user.press(screen.getByText("Warn, hold or ban"));
    expect(await screen.findByTestId("standing-panel")).toBeOnTheScreen();
    expect(await screen.findByText("Nothing on record.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("standing-what"));
    await user.press(screen.getByText("Hold for 14 days (can see and pay, nothing else)"));
    await user.type(screen.getByTestId("standing-reason"), "Fake payments reported twice");
    mockLoad.standing.mockResolvedValue([{ kind: "hold", reason: "Fake payments reported twice", until: "2026-12-18T10:00:00Z", created_at: "2026-12-04T10:00:00Z", by_name: "Amandeep Singh" }]);
    await user.press(screen.getByTestId("standing-save"));
    expect(mockActions.adminSetStanding).toHaveBeenCalledWith("hold", "p1", "Fake payments reported twice");
    expect(await screen.findByText("Saved. He'll be emailed.")).toBeOnTheScreen();
    expect(await screen.findByText("Hold, 14 days")).toBeOnTheScreen();
  });

  it("Players: the Warned, held, banned or flagged list, and Lift", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "players", filter: "standing" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.players.mockResolvedValue({ ...players(), rows: [], standings: [{
      player_id: "p1", full_name: "Kabir", avatar_url: null, state: "held", until: "2026-12-18T10:00:00Z", warnings: 1, flags: ["3 numbers couldn't get WhatsApp"],
      last_kind: "hold", last_reason: "Fake payments", last_at: "2026-12-04T10:00:00Z",
    }] });
    mockLoad.standing.mockResolvedValue([]);
    jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
    await renderScreen(<Admin />);
    expect((await screen.findAllByText("On hold until 18 Dec 2026")).length).toBeGreaterThan(0);
    expect(screen.getByText("1 warning")).toBeOnTheScreen();
    expect(screen.getByText("Hold, 14 days, 4 Dec 2026: Fake payments")).toBeOnTheScreen();
    await user.press(screen.getByTestId("standing-open-p1"));
    await user.type(await screen.findByTestId("standing-reason"), "Appeal by email accepted");
    await user.press(screen.getByTestId("standing-lift"));
    expect(mockActions.adminSetStanding).toHaveBeenCalledWith("lift", "p1", "Appeal by email accepted");
  });

  it("Messages: WhatsApp's ticks, the last 30 days, and failures in plain words", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "messages" });
    mockLoad.check.mockResolvedValue(OPEN);
    const m = (o: Record<string, unknown>) => ({ id: 1, created_at: "2026-12-03T10:00:00Z", template: "match_due", player_name: "Kabir", team_name: "Office XI",
      stage: null, amount_paise: 50000, status: "sent", detail: null, total: 3, delivered_at: null, read_at: null, ...o });
    mockLoad.messages.mockResolvedValue({ total: 3, totals: { sent: 10, delivered: 8, read: 5, failed: 1 }, rows: [
      m({ id: 1, read_at: "2026-12-03T10:05:00Z", delivered_at: "2026-12-03T10:01:00Z" }),
      m({ id: 2, delivered_at: "2026-12-03T10:01:00Z", player_name: "Dev" }),
      m({ id: 3, status: "failed", detail: "WhatsApp couldn't deliver it (131026)", player_name: "Rahul" }),
    ] });
    await renderScreen(<Admin />);
    expect(await screen.findByTestId("message-totals")).toHaveTextContent("Last 30 days: 10 sent, 8 delivered, 5 read, 1 failed");
    expect(screen.getByText("✓✓ Read")).toBeOnTheScreen();
    expect(screen.getByText("✓✓ Delivered")).toBeOnTheScreen();
    expect(screen.getByText("Failed")).toBeOnTheScreen();
    expect(screen.getByText(/This number can't get WhatsApp messages/)).toBeOnTheScreen();
  });

  it("Messages: send due reminders now", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "messages" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.messages.mockResolvedValue({ total: 0, rows: [] });
    await renderScreen(<Admin />);
    await user.press(await screen.findByTestId("admin-run-reminders"));
    expect(mockActions.adminRunReminders).toHaveBeenCalled();
  });

  it("Login changes: undo needs the box ticked", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "logins" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.logins.mockResolvedValue([{ id: 9, changed_at: "2026-11-23T10:00:00Z", player_id: "p1", player_name: "Kabir", kind: "phone",
      old_masked: "+91 ••••• •1105", new_masked: "+91 ••••• •2200", undone_at: null, can_undo: true }]);
    await renderScreen(<Admin />);
    await user.press(await screen.findByRole("checkbox"));
    await user.press(screen.getByText("Undo: back to +91 ••••• •1105"));
    expect(mockActions.adminUndoContactChange).toHaveBeenCalledWith(9, true);
  });

  it("Announcements: post one", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "announcements" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.announcements.mockResolvedValue([]);
    await renderScreen(<Admin />);
    await user.type(await screen.findByTestId("ann-title"), "New: Terms");
    await user.type(screen.getByTestId("ann-body"), "Have a read.");
    await user.press(screen.getByTestId("ann-post"));
    await waitFor(() => expect(mockActions.adminPostAnnouncement).toHaveBeenCalledWith({ title: "New: Terms", body: "Have a read.", place: "both", until: "" }));
  });
});
