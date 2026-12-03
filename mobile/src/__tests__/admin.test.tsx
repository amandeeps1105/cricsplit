import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import Admin from "@/app/admin";
import { renderScreen } from "../../test/render";

const mockActions = {
  sendConfirmCode: jest.fn(), checkConfirmCode: jest.fn(), sendMyEmailCode: jest.fn(), checkMyEmailCode: jest.fn(), adminSetSwitch: jest.fn(), adminRefreshGrades: jest.fn(), adminSetAppVersion: jest.fn(),
  adminRunReminders: jest.fn(), adminUndoContactChange: jest.fn(), adminPostAnnouncement: jest.fn(), adminEndAnnouncement: jest.fn(),
  adminSetCanCreateTeams: jest.fn(), adminDeletePlayer: jest.fn(), adminRenameTeam: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { name: "Office XI" } }) }) }) }) } }));
const mockLoad: Record<string, jest.Mock> = {
  check: jest.fn(), overview: jest.fn(), players: jest.fn(), teams: jest.fn(), messages: jest.fn(), logins: jest.fn(), announcements: jest.fn(),
};
jest.mock("@/lib/data", () => ({
  loadAdminCheck: () => mockLoad.check(), loadAdminOverview: () => mockLoad.overview(), loadAdminPlayers: () => mockLoad.players(),
  loadAdminTeams: () => mockLoad.teams(), loadAdminMessages: () => mockLoad.messages(), loadAdminLogins: () => mockLoad.logins(),
  loadAdminAnnouncements: () => mockLoad.announcements(), findAdminPlayer: async () => null, loadAdminRoster: async () => [],
  loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null),
}));

const OPEN = { admin: true, fresh_until: "2099-01-01T10:00:00Z", login_phone: "919205701105", email_ok: true, email: "am•••@gmail.com" };
const overview = {
  o: {
    players_registered: 42, players_not_registered: 7, players_deleted: 1, new_players_7d: 3, active_players_7d: 18, teams_active: 4, teams_closed: 1,
    matches_draft: 2, matches_finalized: 30, matches_7d: 3, costs_paise: 1_000_000, collected_paise: 800_000, outstanding_paise: 200_000,
    in_review: 2, in_review_paise: 50_000, deletion_pending: 0,
  },
  attention: [{ kind: "captain", title: "Office XI", detail: "The captain can't log in", team_id: "t1", ref_id: "t1", since: "2026-11-20T10:00:00Z" }],
  access: { teamsOpen: true, matchesOpen: true, signupsOpen: false },
  speed: [], versions: [],
  weeks: [{ week: "2026-11-10", collected_paise: 100, dues_paise: 200 }, { week: "2026-11-17", collected_paise: 300, dues_paise: 100 }],
};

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
    expect(await screen.findByText("Locked. Confirm it's you to open it.")).toBeOnTheScreen();
    expect(screen.queryByTestId("admin-nav-players")).toBeNull();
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
    expect(await screen.findByText("42")).toBeOnTheScreen();
  });

  it("Overview: figures, needs attention, and the switches", async () => {
    const user = userEvent.setup();
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.overview.mockResolvedValue(overview);
    await renderScreen(<Admin />);
    expect(await screen.findByText("42")).toBeOnTheScreen();
    expect(screen.getByText("80% collected")).toBeOnTheScreen();
    await user.press(screen.getByText("Fix team"));
    expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ s: "teams", team: "t1" }));
    await act(async () => { fireEvent(screen.getByTestId("switch-signups_open"), "valueChange", true); });
    expect(mockActions.adminSetSwitch).toHaveBeenCalledWith("signups_open", true);
  });

  it("Players: masked numbers only, and stop starting teams", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ s: "players" });
    mockLoad.check.mockResolvedValue(OPEN);
    mockLoad.players.mockResolvedValue({
      total: 1, dups: [], blocked: new Set<string>(),
      rows: [{ player_id: "p1", full_name: "Kabir", avatar_url: null, status: "registered", phone: "+91 ••••• •1105", phone_verified: true,
        email: null, email_verified: false, teams: "Office XI", team_count: 1, pay_grade: "A", dues_count: 0, owes_paise: 0,
        joined_at: "2026-01-01", last_active: null, total: 1 }],
    });
    await renderScreen(<Admin />);
    expect(await screen.findByText("+91 ••••• •1105")).toBeOnTheScreen();
    await user.press(screen.getByLabelText("Manage Kabir"));
    await user.press(screen.getByText("Stop starting teams"));
    expect(mockActions.adminSetCanCreateTeams).toHaveBeenCalledWith("p1", false);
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
