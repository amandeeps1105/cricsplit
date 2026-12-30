import { resetNet } from "@/lib/net";
import { oneTrip, resetOneTrip } from "@/lib/one-trip";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const TEAM = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

beforeEach(() => { mockRpc.mockReset(); resetOneTrip(); resetNet(); });

describe("one request per screen (app_screen)", () => {
  it("answers from the packet, and only asks for what isn't in it", async () => {
    mockRpc.mockResolvedValueOnce({ data: { me: "p1", [`team_roster:${TEAM}`]: [{ player_id: "p1" }], [`team_dues:${TEAM}`]: null, matches: [{ id: "m1" }] }, error: null });
    const db = await oneTrip("team", TEAM);
    expect(mockRpc).toHaveBeenCalledWith("app_screen", { p_screen: "team", p_id: TEAM });
    const ask = jest.fn();
    expect((await db.rpc("me")).data).toBe("p1");
    expect((await db.rpc("team_roster", { p_team: TEAM })).data).toEqual([{ player_id: "p1" }]);
    expect((await db.rpc("team_dues", { p_team: TEAM })).data).toBeNull();   // refused: empty, as before, and not asked again
    expect((await db.read("matches", ask)).data).toEqual([{ id: "m1" }]);
    expect(ask).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledTimes(1);

    // Another team's players are never answered with this team's.
    mockRpc.mockResolvedValueOnce({ data: [{ player_id: "p9" }], error: null });
    expect((await db.rpc("team_roster", { p_team: OTHER })).data).toEqual([{ player_id: "p9" }]);
    expect(mockRpc).toHaveBeenLastCalledWith("team_roster", { p_team: OTHER });
  });

  it("asks one by one when the database doesn't have it yet, and remembers that", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    const db = await oneTrip("home");
    expect(db.has("me")).toBe(false);
    await oneTrip("team", TEAM);
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it("any other trouble: one by one this time, and tried again next time", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } });
    expect((await oneTrip("home")).has("me")).toBe(false);
    await oneTrip("home");
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it("no internet: fails at once instead of asking twenty more questions", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "TypeError: Network request failed" } });
    await expect(oneTrip("home")).rejects.toThrow("Network request failed");
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });
});
