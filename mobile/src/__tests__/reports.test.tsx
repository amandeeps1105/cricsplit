/**
 * Reports and money disputes (security round 3b): the Report screen and Your reports, same words as the website.
 */
import { screen, userEvent } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import Report from "@/app/report";
import MyReports from "@/app/account/reports";
import { renderScreen } from "../../test/render";

const mockActions = { raiseReport: jest.fn(), withdrawReport: jest.fn() };
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock("@/lib/data", () => ({ loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null) }));

const PAYMENT = "11111111-2222-4333-8444-555555555555";
const PLAYER = "99999999-2222-4333-8444-555555555555";

beforeEach(() => {
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  mockRpc.mockReset();
  (router.replace as jest.Mock).mockClear();
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
});

describe("Report a problem", () => {
  it("a payment: the money reasons, then sends it and opens Your reports", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ payment: PAYMENT });
    mockRpc.mockResolvedValue({ data: [{ label: "₹500 payment, 29 Nov", team_name: "Sky Hawks" }] });
    await renderScreen(<Report />);
    expect(await screen.findByText("₹500 payment, 29 Nov")).toBeOnTheScreen();
    expect(mockRpc).toHaveBeenCalledWith("report_target", { p_target_kind: "payment", p_target: PAYMENT });
    expect(screen.getByText(/A money problem goes to CricSplit as a dispute; your captain and treasurer can see it/)).toBeOnTheScreen();
    for (const t of ["I paid, but it isn't counted", "The amount is wrong", "This payment isn't mine", "Something else"]) expect(screen.getByText(t)).toBeOnTheScreen();
    expect(screen.getByTestId("report-send")).toBeDisabled();
    await user.press(screen.getByTestId("reason-paid_not_counted"));
    await user.type(screen.getByTestId("report-note"), "Paid on Sunday");
    await user.press(screen.getByTestId("report-send"));
    expect(mockActions.raiseReport).toHaveBeenCalledWith({ target: "payment", id: PAYMENT, reason: "paid_not_counted", note: "Paid on Sunday", shareProof: false });
    expect(router.replace).toHaveBeenCalledWith("/account/reports?sent=1");
    expect(screen.queryByTestId("share-proof")).toBeNull();
  });

  it("a payment with a screenshot: a money reason offers to let the admin see it (section T)", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ payment: PAYMENT });
    mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === "payment_has_proof"
      ? { data: true } : { data: [{ label: "₹500 payment, 29 Nov", team_name: "Sky Hawks" }] }));
    await renderScreen(<Report />);
    await screen.findByText("₹500 payment, 29 Nov");
    expect(mockRpc).toHaveBeenCalledWith("payment_has_proof", { p_payment: PAYMENT });
    expect(screen.queryByTestId("share-proof")).toBeNull();
    await user.press(screen.getByTestId("reason-paid_not_counted"));
    expect(screen.getByText("Let the CricSplit admin see the payment screenshot")).toBeOnTheScreen();
    await user.press(screen.getByTestId("share-proof"));
    await user.press(screen.getByTestId("report-send"));
    expect(mockActions.raiseReport).toHaveBeenCalledWith(expect.objectContaining({ reason: "paid_not_counted", shareProof: true }));
  });

  it("a player: only CricSplit sees it; Something else needs a note", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ player: PLAYER });
    mockRpc.mockResolvedValue({ data: [{ label: "Dev Patel, Sky Hawks", team_name: "Sky Hawks" }] });
    await renderScreen(<Report />);
    expect(await screen.findByText("Tell CricSplit what's wrong. Only CricSplit sees this report, not the player or your captain.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("reason-other"));
    expect(screen.getByText("Say what the problem is")).toBeOnTheScreen();
    await user.press(screen.getByTestId("report-send"));
    expect(await screen.findByText("Say what the problem is.")).toBeOnTheScreen();
    expect(mockActions.raiseReport).not.toHaveBeenCalled();
  });

  it("shows the database's refusal (e.g. the daily limit)", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ payment: PAYMENT });
    mockRpc.mockResolvedValue({ data: [{ label: "₹500 payment", team_name: "Sky Hawks" }] });
    mockActions.raiseReport.mockResolvedValue({ error: "You've sent 5 reports today. Try again tomorrow." });
    await renderScreen(<Report />);
    await user.press(await screen.findByTestId("reason-wrong_amount"));
    await user.press(screen.getByTestId("report-send"));
    expect(await screen.findByText("You've sent 5 reports today. Try again tomorrow.")).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("something this player can't report", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ match: "not-a-uuid" });
    await renderScreen(<Report />);
    expect(await screen.findByText("You can't report this.")).toBeOnTheScreen();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("Your reports", () => {
  const report = (o: Record<string, unknown>) => ({
    id: "r1", kind: "dispute", target_kind: "payment", reason: "paid_not_counted", note: "Paid on Sunday", status: "open",
    resolution: null, created_at: "2026-11-30T05:00:00Z", closed_at: null, label: "₹500 payment, 29 Nov", ...o,
  });

  it("after sending: the outcome note, each report with its status, and Take it back while open", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ sent: "1" });
    mockRpc.mockResolvedValue({ data: [report({}), report({ id: "r2", kind: "report", target_kind: "player", reason: "fake_player", note: null,
      status: "resolved", resolution: "We removed the account.", label: "Dev Patel" })] });
    await renderScreen(<MyReports />);
    expect(await screen.findByText("Sent. CricSplit will look into it, and you'll get a notification with the outcome.")).toBeOnTheScreen();
    expect(screen.getByText("Dispute: I paid, but it isn't counted")).toBeOnTheScreen();
    expect(screen.getByText("Sent")).toBeOnTheScreen();
    expect(screen.getByText("Report: This isn't a real player")).toBeOnTheScreen();
    expect(screen.getByText("Resolved")).toBeOnTheScreen();
    expect(screen.getByText(/We removed the account\./)).toBeOnTheScreen();
    expect(screen.getAllByTestId("withdraw-report")).toHaveLength(1);
    await user.press(screen.getByTestId("withdraw-report"));
    expect(mockActions.withdrawReport).toHaveBeenCalledWith("r1");
    expect(await screen.findByText("Taken back.")).toBeOnTheScreen();
  });

  it("nothing reported yet", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    mockRpc.mockResolvedValue({ data: [] });
    await renderScreen(<MyReports />);
    expect(await screen.findByText("Nothing reported")).toBeOnTheScreen();
  });
});
