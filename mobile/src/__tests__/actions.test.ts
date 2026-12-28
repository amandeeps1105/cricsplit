/**
 * The app's own checks before a database call (src/lib/actions.ts): paying by QR (28 Nov 2026).
 */
import { claimPayment, createMatch, finalizeMatch, recordPayment, sendConfirmCode, updateMatch } from "@/lib/actions";

const mockRpc = jest.fn();
const mockApi = jest.fn();
const mockOtp = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), auth: { signInWithOtp: (...a: unknown[]) => mockOtp(...a) } } }));
jest.mock("@/lib/api", () => ({ api: (...a: unknown[]) => mockApi(...a) }));
jest.mock("@/lib/config", () => ({ CONFIG: { site: "https://beta.cricsplit.com" } }));
jest.mock("expo-sharing", () => ({}));

beforeEach(() => {
  mockRpc.mockReset().mockResolvedValue({ error: null });
  mockApi.mockReset().mockResolvedValue({ ok: true });
});

describe("finalizeMatch", () => {
  it("finalizes, then asks our server to send each player his QR on WhatsApp", async () => {
    expect(await finalizeMatch("m1")).toEqual({ ok: true });
    expect(mockRpc).toHaveBeenCalledWith("finalize_match", { p_match: "m1" });
    expect(mockApi).toHaveBeenCalledWith("/api/v1/matches/notify-due", { body: { matchId: "m1" } });
  });

  it("sends nothing when finalizing failed", async () => {
    mockRpc.mockResolvedValue({ error: { message: "Only the captain or treasurer can do that." } });
    expect((await finalizeMatch("m1")).error).toBeTruthy();
    expect(mockApi).not.toHaveBeenCalled();
  });

  it("a failed message doesn't turn a finalized match into an error", async () => {
    mockApi.mockRejectedValue(new Error("offline"));
    expect(await finalizeMatch("m1")).toEqual({ ok: true });
  });
});

describe("claimPayment", () => {
  it("UPI needs a screenshot or the UTR (section T); the screenshot goes with the claim", async () => {
    const r = await claimPayment({ teamId: "t1", amount: "500", how: "gpay", utr: "" });
    expect(r.error).toBe("Add your payment screenshot, or the UTR if you can't.");
    expect(mockRpc).not.toHaveBeenCalled();
    const path = "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/0123456789abcdef0123456789abcdef.jpg";
    await claimPayment({ teamId: "t1", amount: "500", how: "gpay", utr: "", proof: path });
    expect(mockRpc).toHaveBeenCalledWith("claim_payment", { p_team: "t1", p_amount_paise: 50000, p_method: "upi", p_app: "gpay", p_utr: null, p_proof: path });
    await claimPayment({ teamId: "t1", amount: "500", how: "cash", utr: "", proof: path });
    expect(mockRpc).toHaveBeenLastCalledWith("claim_payment", expect.objectContaining({ p_method: "cash", p_proof: null }));
  });

  it("a UTR that's given must be the 12 digits", async () => {
    const r = await claimPayment({ teamId: "t1", amount: "500", how: "gpay", utr: "1234" });
    expect(r.error).toBe("The UPI reference (UTR) is the 12-digit number in your payment's details.");
    expect(mockRpc).not.toHaveBeenCalled();
    await claimPayment({ teamId: "t1", amount: "500", how: "gpay", utr: "412345678901" });
    expect(mockRpc).toHaveBeenCalledWith("claim_payment", expect.objectContaining({ p_utr: "412345678901", p_proof: null }));
  });
});

describe("recordPayment", () => {
  it("goes through our server (so a pay-back's screenshot reaches the player on WhatsApp), with the UPI details as the note (4v)", async () => {
    await recordPayment({ teamId: "t1", playerId: "p2", direction: "in", method: "upi", amount: "400", date: "2026-12-03", note: " Google Pay 412345678901 " });
    expect(mockApi).toHaveBeenCalledWith("/api/v1/payments/record", { method: "POST", body: expect.objectContaining({
      teamId: "t1", playerId: "p2", direction: "in", method: "upi", amount: "400", note: "Google Pay 412345678901", proof: "" }) });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("a dropped connection never says it wasn't saved: with the form's number, trying again is safe", async () => {
    mockApi.mockResolvedValueOnce({ error: "You're offline, so this wasn't saved. Check your internet and try again." });
    const r = await recordPayment({ teamId: "t1", playerId: "p2", direction: "in", method: "cash", amount: "400", date: "2026-12-03", saveKey: "0b9f7c1e-3c55-4b0e-9d53-0d6f3f6f2a11" });
    expect(r.error).toBe("The connection dropped before we could confirm this. Try again: it won't be saved twice.");
    expect(mockApi).toHaveBeenLastCalledWith("/api/v1/payments/record", { method: "POST", body: expect.objectContaining({ saveKey: "0b9f7c1e-3c55-4b0e-9d53-0d6f3f6f2a11" }) });
  });

  it("a screenshot goes only with UPI", async () => {
    await recordPayment({ teamId: "t1", playerId: "p2", direction: "out", method: "cash", amount: "200", date: "2026-12-03", note: "", proof: "x.jpg" });
    expect(mockApi).toHaveBeenCalledWith("/api/v1/payments/record", { method: "POST", body: expect.objectContaining({ method: "cash", proof: "" }) });
  });
});

describe("new and edited matches: opponent and ground are required (security round, group 1)", () => {
  const base = { teamId: "t1", date: "2026-12-06", players: ["p1"] };
  it("asks for the opponent and the ground before the database does", async () => {
    expect(await createMatch({ ...base, opponent: " ", venue: "Sector 21" })).toEqual({ error: "Enter the opponent's name." });
    expect(await createMatch({ ...base, opponent: "Royal Strikers", venue: "" })).toEqual({ error: "Enter the ground." });
    expect(await updateMatch({ matchId: "m1", date: "2026-12-06", opponent: "Royal Strikers", venue: "", players: ["p1"] })).toEqual({ error: "Enter the ground." });
    expect(mockRpc).not.toHaveBeenCalled();
  });
  it("refuses emojis in the opponent's name", async () => {
    const r = await createMatch({ ...base, opponent: "Strikers 🔥", venue: "Sector 21" });
    expect("error" in r && r.error).toMatch(/can only use English letters/);
  });
  it("sends good text on", async () => {
    mockRpc.mockResolvedValue({ data: "m9", error: null });
    expect(await createMatch({ ...base, opponent: "Royal Strikers", venue: "Sector 21 ground" })).toEqual({ matchId: "m9" });
  });
});

describe("no signal (security round, group 4)", () => {
  it("a save that never reached CricSplit says so, like the website", async () => {
    mockApi.mockResolvedValue({ error: "You're offline, so this wasn't saved. Check your internet and try again." });
    expect(await recordPayment({ teamId: "t1", playerId: "p2", direction: "in", method: "cash", amount: "400", date: "2026-12-03", note: "" }))
      .toEqual({ error: "You're offline, so this wasn't saved. Check your internet and try again." });
  });
  it("the database's own messages still come through", async () => {
    mockApi.mockResolvedValue({ error: "Only the captain or treasurer can do that." });
    expect(await recordPayment({ teamId: "t1", playerId: "p2", direction: "in", method: "cash", amount: "400", date: "2026-12-03", note: "" }))
      .toEqual({ error: "Only the captain or treasurer can do that." });
  });
});

describe("sendConfirmCode (4p, W3 item 5)", () => {
  it("sends the bot check answer with the code request, or none while the check is off", async () => {
    mockOtp.mockResolvedValue({ error: null });
    await sendConfirmCode("919205701105", "tok-1");
    expect(mockOtp).toHaveBeenCalledWith({ phone: "+919205701105", options: { captchaToken: "tok-1", shouldCreateUser: false } });
    await sendConfirmCode("919205701105", undefined);
    expect(mockOtp).toHaveBeenLastCalledWith({ phone: "+919205701105", options: { shouldCreateUser: false } });
    mockOtp.mockResolvedValue({ error: { status: 400, code: "captcha_failed" } });
    expect(await sendConfirmCode("919205701105", "")).toEqual({ error: "The quick bot check didn't finish. Please try again." });
  });
});
