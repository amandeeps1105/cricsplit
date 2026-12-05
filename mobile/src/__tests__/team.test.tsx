import { screen, userEvent } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Linking } from "react-native";
import TeamScreen from "@/app/team/[id]";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/config", () => ({ CONFIG: { site: "https://beta.cricsplit.com" } }));
jest.mock("@/lib/speed", () => ({ useScreenTiming: jest.fn() }));
const mockTeam = jest.fn();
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
  collector: treasurer ?? "c1", dues: [], totals: new Map(), mine: new Map(), progress: new Map(),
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
