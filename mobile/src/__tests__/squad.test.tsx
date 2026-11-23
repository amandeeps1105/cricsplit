import { screen, userEvent, within } from "@testing-library/react-native";
import { useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import Squad from "@/app/team/[id]/squad";
import { renderScreen } from "../../test/render";

const mockActions = {
  addPlayer: jest.fn(), setTreasurer: jest.fn(), removePlayer: jest.fn(), transferCaptaincy: jest.fn(), setAutoReminders: jest.fn(),
  renameTeam: jest.fn(), closeTeam: jest.fn(), reopenTeam: jest.fn(), deleteTeam: jest.fn(), writeOffDues: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/links", () => ({ openSite: jest.fn(), emailSupport: jest.fn() }));
jest.mock("@/lib/query", () => ({ keys: { squad: (id: string) => ["squad", id] }, refreshTeam: jest.fn() }));
const mockSquad = jest.fn();
jest.mock("@/lib/data", () => ({ loadSquad: () => mockSquad() }));

const player = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  player_id: id, full_name: name, avatar_url: null, verified: true, member_status: "active", role: "player", upi_id: null,
  phone: "919876500000", player_types: [], pay_grade: null, dues_count: 0, ...extra,
});
const squad = (role: "captain" | "player") => ({
  team: { id: "t1", name: "Sky Hawks", captain_id: "me", treasurer_id: null, logo_url: null, closed_at: null, auto_reminders: true },
  myId: role === "captain" ? "me" : "p1", role, manager: role === "captain", captain: role === "captain",
  roster: [player("me", "Amandeep Singh", { role: "captain" }), player("p1", "Rahul Sharma", { pay_grade: "A" }), player("p2", "Dev Patel", { verified: false })],
  notReceived: new Map(), dues: [], life: { finalized: 1, drafts: 1, payments: 0, transfers: 0, unsettled: 0, in_review: 0, holding: 0, closed_at: null },
  leaving: new Map(), former: [], coverOptions: new Map(),
});

beforeEach(() => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1" });
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  // Confirm every dialog with its last (action) button.
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
});

describe("Team profile (captain)", () => {
  it("adds a player through our server and shows the database's message on refusal", async () => {
    const user = userEvent.setup();
    mockSquad.mockResolvedValue(squad("captain"));
    await renderScreen(<Squad />);
    await user.type(await screen.findByLabelText("Name"), "Kabir Mehta");
    await user.type(screen.getByLabelText("Mobile number"), "9876543210");
    await user.press(screen.getByRole("button", { name: "Add to team" }));
    expect(mockActions.addPlayer).toHaveBeenCalledWith("t1", "Kabir Mehta", "9876543210");
    expect(await screen.findByText("Player added.")).toBeOnTheScreen();

    mockActions.addPlayer.mockResolvedValueOnce({ error: "This number is already in the team." });
    await user.type(screen.getByLabelText("Name"), "Again");
    await user.type(screen.getByLabelText("Mobile number"), "9876543210");
    await user.press(screen.getByRole("button", { name: "Add to team" }));
    expect(await screen.findByText("This number is already in the team.")).toBeOnTheScreen();
  });

  it("makes a treasurer, offers the invite to unregistered players, and shows close blockers", async () => {
    const user = userEvent.setup();
    mockSquad.mockResolvedValue(squad("captain"));
    await renderScreen(<Squad />);
    const rahul = await screen.findByTestId("player-p1");
    await user.press(within(rahul).getByRole("button", { name: "Make treasurer" }));
    expect(mockActions.setTreasurer).toHaveBeenCalledWith("t1", "p1");
    expect(within(screen.getByTestId("player-p2")).getByRole("button", { name: "Invite on WhatsApp" })).toBeOnTheScreen();
    expect(within(rahul).queryByRole("button", { name: "Invite on WhatsApp" })).not.toBeOnTheScreen();
    await user.press(within(rahul).getByRole("button", { name: "Remove from team" }));
    expect(mockActions.removePlayer).toHaveBeenCalledWith("t1", "p1");
    expect(screen.getByText("• 1 draft match to finalize or delete")).toBeOnTheScreen();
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
    expect(await screen.findByText("Rahul Sharma (you)")).toBeOnTheScreen();
    expect(screen.getByText("Form A, Excellent")).toBeOnTheScreen();
    expect(screen.queryByText("Add a player")).not.toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Make treasurer" })).not.toBeOnTheScreen();
    expect(screen.queryByText("WhatsApp reminders")).not.toBeOnTheScreen();
  });
});
