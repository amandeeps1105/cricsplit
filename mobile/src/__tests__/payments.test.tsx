import { fireEvent, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Alert } from "react-native";
import { refreshTeam } from "@/lib/query";
import PaymentsTab from "@/app/(tabs)/payments";
import PayScreen from "@/app/team/[id]/pay";
import TeamPayments from "@/app/team/[id]/payments";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import { PROOF_TEXT } from "@shared/proof";
import { renderScreen } from "../../test/render";

const mockActions = {
  claimPayment: jest.fn(), confirmPayment: jest.fn(), rejectPayment: jest.fn(), recordPayment: jest.fn(), restorePayment: jest.fn(),
  recordDoubts: jest.fn(), recordHandover: jest.fn(), settleWriteOff: jest.fn(), takeBackPayment: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/query", () => ({
  keys: { pay: (id: string) => ["pay", id], teamPayments: (id: string) => ["tp", id], paymentsTab: ["pt"], bell: ["bell"], managesTeam: ["m"] },
  refreshTeam: jest.fn(), queryClient: { setQueryData: jest.fn() },
}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
const PROOF = "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/0123456789abcdef0123456789abcdef.jpg";
const mockProof = {
  pickFromGallery: jest.fn(), uploadProof: jest.fn(), discardProof: jest.fn(), replaceProof: jest.fn(),
  proofLink: jest.fn(), proofLinks: jest.fn(),
};
jest.mock("@/lib/proof", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockProof as Record<string, jest.Mock>)[k](...a) }));
const mockLoad = { pay: jest.fn(), team: jest.fn(), tab: jest.fn(), card: jest.fn() };
jest.mock("@/lib/data", () => ({
  loadPay: () => mockLoad.pay(), loadTeamPayments: () => mockLoad.team(), loadPaymentsTab: () => mockLoad.tab(),
  loadBell: () => Promise.resolve(null), loadManagesTeam: () => Promise.resolve(false),
  loadPlayerCard: (t: string, p: string) => mockLoad.card(t, p),
}));

const team = { id: "t1", name: "Office XI", captain_id: "cap", treasurer_id: null, logo_url: null, closed_at: null };
const payment = (o: Record<string, unknown>) => ({
  id: "x", team_id: "t1", player_id: "p1", amount_paise: 50000, direction: "in", method: "upi", write_off_kind: null, pay_app: "gpay",
  utr: "123456789012", note: null, status: "claimed", paid_at: "2026-11-23T10:00:00Z", rejected_reason: null, rejected_at: null,
  claimed_by_player: true, not_received: false, ...o,
});
const payData = () => ({
  team, myId: "p1", myName: "Karan Singh", iCollect: false, owed: [], owedUpi: {}, payRef: "CS-DB559E" as string | null,
  paidFor: new Map<string, { opponent: string | null; match_date: string }[]>(),
  openMatches: [{ opponent: "Royal Strikers", match_date: "2026-11-04", left_paise: 110500 }],
  pos: { balance: 110500, holding: 0, heldByMe: 0, passOn: 0, teamOwesMe: 0, toPay: 110500, pending: 0 },
  payee: { id: "cap", name: "Amandeep Singh", avatar: null, upiMasked: "am•••@okhdfc", upiForLink: "amandeep@okhdfc", role: "Captain", upiChangedAt: null },
  mine: [] as ReturnType<typeof payment>[],
});

beforeEach(() => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t1" });
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  mockActions.recordDoubts.mockResolvedValue([]);
  for (const f of Object.values(mockProof)) f.mockReset().mockResolvedValue(undefined);
  mockProof.pickFromGallery.mockResolvedValue("file:///picked.png");
  mockProof.uploadProof.mockResolvedValue({ proof: { path: PROOF, preview: "file:///small.jpg" } });
  mockProof.replaceProof.mockResolvedValue({ ok: true });
  mockProof.proofLink.mockResolvedValue("https://x.supabase.co/signed/proof.jpg");
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => { buttons?.[buttons.length - 1]?.onPress?.(); });
});

describe("Pay your dues", () => {
  it("shows the QR code with the reference and note, and never a UPI app button (paying by QR)", async () => {
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    const qr = await screen.findByTestId("qr-code");
    const link = qr.props.accessibilityHint as string;
    expect(link.startsWith("upi://pay?pa=amandeep%40okhdfc&pn=Amandeep%20Singh&am=1105.00&cu=INR&tn=")).toBe(true);
    expect(decodeURIComponent(link.split("tn=")[1])).toBe("CS-DB559E Karan S, Office XI v Royal Striker 4 Nov");
    expect(screen.getByText("₹1,105 to Amandeep")).toBeOnTheScreen();
    expect(within(screen.getByTestId("pay-ref")).getByText("CS-DB559E")).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Save QR to (gallery|Photos)$/)).toBeOnTheScreen();
    expect(screen.getByLabelText("Copy the UPI ID")).toBeOnTheScreen();
    expect(screen.getByText("am•••@okhdfc")).toBeOnTheScreen();
    expect(screen.queryByText("Make Payment", { exact: false })).toBeNull();
    expect(screen.queryByTestId("upi-gpay")).toBeNull();
    // Step 2: nothing is picked for "How did you pay?".
    await userEvent.setup().press(screen.getByTestId("ive-paid"));
    expect(screen.getByTestId("pay-step")).toHaveTextContent("Step 2 of 2");
    for (const v of ["gpay", "phonepe", "paytm", "cred", "other_upi", "cash"]) expect(screen.getByTestId(`how-${v}`)).not.toBeChecked();
  });

  it("each payment you made has Report a problem; money paid back to you doesn't", async () => {
    const user = userEvent.setup();
    const d = payData();
    d.mine = [payment({ id: "m1" }), payment({ id: "m2", direction: "out" }), payment({ id: "m3" })];
    d.paidFor = new Map([["m1", [{ opponent: "A", match_date: "2026-11-04" }, { opponent: "B", match_date: "2026-11-11" }, { opponent: "C", match_date: "2026-11-18" }]]]);
    mockLoad.pay.mockResolvedValue(d);
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("report-payment-m1"));
    expect(router.push).toHaveBeenCalledWith("/report?payment=m1");
    expect(screen.queryByTestId("report-payment-m2")).toBeNull();
    // What each payment paid for: three matches; nothing matched yet means it paid ahead.
    expect(screen.getByText("For 3 matches")).toBeOnTheScreen();
    expect(screen.getByText("Paid ahead")).toBeOnTheScreen();
  });

  it("saves the QR to the gallery, asking only to add photos", async () => {
    const user = userEvent.setup();
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("save-qr"));
    expect(requestPermissionsAsync).toHaveBeenCalledWith(true, ["photo"]);
    expect(Asset.create).toHaveBeenCalledWith("file:///tmp/qr.png");
    expect(await screen.findByText("Saved. Now scan it in your UPI app.")).toBeOnTheScreen();
  });

  it("says so when the player doesn't allow adding photos", async () => {
    const user = userEvent.setup();
    (requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("save-qr"));
    expect(await screen.findByText("Allow CricSplit to add photos, or take a screenshot.")).toBeOnTheScreen();
  });

  it("UPI needs a screenshot or the UTR: the screenshot first, the UTR as the fallback (section T)", async () => {
    const user = userEvent.setup();
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("ive-paid"));
    await user.press(screen.getByTestId("how-gpay"));
    expect(screen.getByText("Add payment screenshot")).toBeOnTheScreen();
    expect(screen.getByText(/The screenshot from your UPI app after paying/)).toBeOnTheScreen();
    expect(screen.getByTestId("proof-needed")).toHaveTextContent("Add your payment screenshot, or the UTR if you can't.");
    expect(screen.getByTestId("submit-payment")).toBeDisabled();
    await user.press(screen.getByTestId("utr-instead"));
    await user.type(screen.getByTestId("utr"), "1234");
    expect(screen.getByTestId("submit-payment")).toBeDisabled();
    expect(screen.getByText("4 of 12 digits")).toBeOnTheScreen();
    await user.type(screen.getByTestId("utr"), "56789012");
    expect(screen.getByTestId("submit-payment")).not.toBeDisabled();
  });

  it("adds the screenshot and sends it with the claim; Remove opens the UTR box", async () => {
    const user = userEvent.setup();
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("ive-paid"));
    await user.press(screen.getByTestId("how-phonepe"));
    await user.press(screen.getByTestId("proof-add"));
    expect(mockProof.uploadProof).toHaveBeenCalledWith("file:///picked.png", "t1", undefined);
    expect(await screen.findByText("Screenshot added")).toBeOnTheScreen();
    expect(screen.queryByTestId("proof-needed")).toBeNull();

    await user.press(screen.getByTestId("proof-remove"));
    expect(mockProof.discardProof).toHaveBeenCalledWith(PROOF);
    expect(screen.getByTestId("utr")).toBeOnTheScreen();
    expect(screen.getByTestId("submit-payment")).toBeDisabled();

    await user.press(screen.getByTestId("proof-add"));
    await screen.findByText("Screenshot added");
    fireEvent(screen.getByTestId("submit-payment"), "accessibilityAction", { nativeEvent: { actionName: "activate" } });
    expect(mockActions.claimPayment).toHaveBeenCalledWith({ teamId: "t1", amount: "1105", how: "phonepe", utr: "", proof: PROOF });
  });

  it("shows the upload's refusal in the website's words", async () => {
    const user = userEvent.setup();
    mockProof.uploadProof.mockResolvedValue({ error: "Pick a PNG or JPG screenshot." });
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("ive-paid"));
    await user.press(screen.getByTestId("how-gpay"));
    await user.press(screen.getByTestId("proof-add"));
    expect(await screen.findByText("Pick a PNG or JPG screenshot.")).toBeOnTheScreen();
    expect(screen.getByTestId("submit-payment")).toBeDisabled();
  });

  it("Your payments: View screenshot, and Change while In Review (at most 3 changes)", async () => {
    const user = userEvent.setup();
    const d = payData();
    d.mine = [
      payment({ id: "a", proof_added_at: "2026-12-05T10:00:00Z", proof_changes: 0 }),
      payment({ id: "b", status: "confirmed", proof_added_at: "2026-11-01T10:00:00Z", proof_deleted_at: "2026-12-02T10:00:00Z" }),
      payment({ id: "c", proof_added_at: "2026-12-05T10:00:00Z", proof_changes: 3 }),
      payment({ id: "d", proof_added_at: null }),
    ];
    mockLoad.pay.mockResolvedValue(d);
    await renderScreen(<PayScreen />);
    const proofs = await screen.findAllByTestId("my-proof");
    expect(proofs).toHaveLength(4);
    expect(within(proofs[0]).getByText("Change screenshot")).toBeOnTheScreen();
    expect(within(proofs[1]).getByText("Screenshot deleted after 30 days")).toBeOnTheScreen();
    expect(within(proofs[2]).queryByText("Change screenshot")).toBeNull();
    expect(within(proofs[3]).getByText("Add screenshot")).toBeOnTheScreen();

    await user.press(within(proofs[0]).getByTestId("proof-view"));
    expect(mockProof.proofLink).toHaveBeenCalledWith("a");
    expect(await screen.findByTestId("proof-full")).toBeOnTheScreen();
    await user.press(screen.getByTestId("proof-close"));

    await user.press(within(proofs[0]).getByText("Change screenshot"));
    expect(mockProof.replaceProof).toHaveBeenCalledWith("a", PROOF);
  });

  it("pays by UPI, then submits the UTR for review and shows the receipt", async () => {
    const user = userEvent.setup();
    const d = payData();
    mockLoad.pay.mockResolvedValue(d);
    await renderScreen(<PayScreen />);
    expect(await screen.findByText("To Amandeep Singh, captain")).toBeOnTheScreen();
    expect(screen.getByText("am•••@okhdfc")).toBeOnTheScreen();
    await user.press(screen.getByTestId("ive-paid"));
    // Not ready until it says how and the 12-digit UTR.
    expect(screen.getByTestId("submit-payment")).toBeDisabled();
    await user.press(screen.getByTestId("how-phonepe"));
    await user.press(screen.getByTestId("utr-instead"));
    await user.type(screen.getByTestId("utr"), "1234 5678 9012");
    d.mine = [payment({ id: "new", amount_paise: 110500, pay_app: "phonepe", pay_ref: "CS-DB559E" })];
    fireEvent(screen.getByTestId("submit-payment"), "accessibilityAction", { nativeEvent: { actionName: "activate" } });
    expect(mockActions.claimPayment).toHaveBeenCalledWith({ teamId: "t1", amount: "1105", how: "phonepe", utr: "123456789012", proof: null });
    expect(await screen.findByTestId("payment-steps", {}, { timeout: 3000 })).toBeOnTheScreen();
    expect(screen.getByText("Your payment time is locked.")).toBeOnTheScreen();
    expect(within(screen.getByTestId("receipt")).getByText("CS-DB559E")).toBeOnTheScreen();
  });

  it("cash needs no UTR; a part payment says what's left", async () => {
    const user = userEvent.setup();
    mockLoad.pay.mockResolvedValue(payData());
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("amount-part"));
    await user.type(screen.getByTestId("pay-amount-input"), "500");
    expect(screen.getByText("You'll still owe ₹605 after this.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("ive-paid"));
    await user.press(screen.getByTestId("how-cash"));
    expect(screen.getByTestId("submit-payment")).not.toBeDisabled();
  });

  it("the collector has nothing to pay", async () => {
    mockLoad.pay.mockResolvedValue({ ...payData(), iCollect: true, pos: { ...payData().pos, toPay: 0, holding: 250000 } });
    await renderScreen(<PayScreen />);
    expect(await screen.findByText("Team money you're holding")).toBeOnTheScreen();
    expect(screen.queryByTestId("submit-payment")).toBeNull();
  });
});

const teamPay = (o: Record<string, unknown> = {}) => ({
  team, allowed: true, adminOnly: false, admin: false, reverseUntil: new Map<string, string>(), disputeMatches: new Map(), myId: "cap", collector: "cap",
  roster: [{ player_id: "p1", full_name: "Rahul Sharma", avatar_url: null }, { player_id: "p2", full_name: "Dev Patel", avatar_url: null }],
  payments: [payment({ id: "c1" }), payment({ id: "h1", status: "confirmed", player_id: "p2", pay_app: "cash", method: "cash", utr: null, claimed_by_player: false })],
  holding: 120000, owing: [{ player_id: "p2", full_name: "Dev Patel", net_paise: 40000, held_paise: 0, member_status: "active" }], owed: [], holders: [],
  cashFrom: [{ player_id: "p2", full_name: "Dev Patel", net_paise: 40000, held_paise: 0, member_status: "active" }],
  notReceived: new Map([["p1", 1]]), payBackUpi: {}, disputes: [], proofThumbs: new Map<string, string>(), openDues: [] as Record<string, unknown>[],
  takenBack: new Map<string, number>(), owedBack: [] as Record<string, unknown>[], paidFor: new Map<string, { opponent: string | null; match_date: string }[]>(), reverseOpen: true, advanceOpen: false, ...o,
});

describe("Take it back (4ac)", () => {
  it("on the Pay screen: asks first, takes it back, and the screen refreshes", async () => {
    const user = userEvent.setup();
    mockLoad.pay.mockResolvedValue({ ...payData(), mine: [payment({ id: "c9", amount_paise: 30000 })] });
    await renderScreen(<PayScreen />);
    await user.press(await screen.findByTestId("take-back-c9"));
    expect(Alert.alert).toHaveBeenCalledWith("Take it back",
      "Take back this ₹300 payment? It leaves In Review and your captain is told. If you've paid, send it again with the right details.", expect.anything());
    expect(mockActions.takeBackPayment).toHaveBeenCalledWith("c9");
    await waitFor(() => expect(refreshTeam).toHaveBeenCalledWith("t1", ["pay", "t1"]));
  });

  it("only on his own UPI or cash payment while In Review; a taken-back one says Taken back on the Payments tab", async () => {
    mockLoad.tab.mockResolvedValue({
      teams: [team], managed: [], owing: [], owe: 0, toConfirm: new Map(), paidFor: new Map(), waivers: [], openMatches: new Map(), sameName: new Map(),
      mine: [payment({ id: "a1" }), payment({ id: "a2", claimed_by_player: false }), payment({ id: "a3", status: "confirmed" }),
        payment({ id: "a4", status: "rejected", reject_kind: "withdrawn" })],
    });
    await renderScreen(<PaymentsTab />);
    expect(await screen.findByTestId("take-back-a1")).toBeOnTheScreen();
    expect(screen.queryByTestId("take-back-a2")).toBeNull();
    expect(screen.queryByTestId("take-back-a3")).toBeNull();
    expect(screen.getByText("Taken back")).toBeOnTheScreen();
  });
});

/** The team Payments screen's tabs (Review, Pay Back, Record), as on the website. */
async function openTab(id: "review" | "pay-back" | "record") {
  await userEvent.setup().press(await screen.findByTestId(`tab-${id}`));
}

describe("A team's Payments", () => {
  it("lists the team's money disputes for the captain and treasurer", async () => {
    mockLoad.team.mockResolvedValue(teamPay({ disputes: [{
      id: "d1", target_kind: "payment", reason: "paid_not_counted", note: "Paid on Sunday", status: "looking", resolution: null,
      created_at: "2026-11-30T05:00:00Z", closed_at: null, reporter_name: "Dev Patel", label: "₹400 payment, 29 Nov",
    }] }));
    await renderScreen(<TeamPayments />);
    expect(await screen.findByText("Disputes")).toBeOnTheScreen();
    const d = screen.getByTestId("dispute-d1");
    expect(within(d).getByText("Dev Patel reported, 30 Nov")).toBeOnTheScreen();
    expect(within(d).getByText("“I paid, but it isn't counted”")).toBeOnTheScreen();
    expect(within(d).getByText("“Paid on Sunday”")).toBeOnTheScreen();
    expect(within(d).getByText("CricSplit is checking")).toBeOnTheScreen();
    expect(within(d).getByText("No decision yet")).toBeOnTheScreen();
    expect(within(d).getByText("Nothing changes until we decide")).toBeOnTheScreen();
  });

  it("no Disputes section when there are none", async () => {
    mockLoad.team.mockResolvedValue(teamPay());
    await renderScreen(<TeamPayments />);
    await screen.findByTestId("tab-record");
    expect(screen.queryByText("Disputes")).toBeNull();
  });

  it("approves a payment (through our server, so the player is told)", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay());
    await renderScreen(<TeamPayments />);
    const card = await screen.findByTestId("review-c1");
    expect(within(card).getByText("1 earlier payment not received")).toBeOnTheScreen();
    await user.press(within(card).getByTestId("approve"));
    expect(mockActions.confirmPayment).toHaveBeenCalledWith("c1", undefined);
    // Shown at once, before the team's numbers finish refreshing.
    expect(await within(screen.getByTestId("review-c1")).findByText(/^Approved\./)).toBeOnTheScreen();
  });

  it("shows the player's screenshot next to Approve, full screen on tap; No screenshot otherwise (section T)", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay({
      payments: [
        payment({ id: "c1", proof_added_at: "2026-12-05T10:00:00Z", proof_changes: 1 }),
        payment({ id: "c2", player_id: "p2", proof_added_at: null }),
        payment({ id: "h1", status: "confirmed", proof_added_at: "2026-12-01T10:00:00Z" }),
      ],
      proofThumbs: new Map([["c1", "https://x.supabase.co/signed/thumb.jpg"]]),
    }));
    await renderScreen(<TeamPayments />);
    const card = await screen.findByTestId("review-c1");
    expect(within(card).getByRole("button", { name: /^Payment screenshot from / })).toBeOnTheScreen();
    expect(within(card).getByText(PROOF_TEXT.changed)).toBeOnTheScreen();
    expect(within(screen.getByTestId("review-c2")).getByTestId("no-proof")).toHaveTextContent("No screenshot");
    await user.press(within(card).getByRole("button", { name: /^Payment screenshot from / }));
    expect(mockProof.proofLink).toHaveBeenCalledWith("c1");
    expect(await screen.findByTestId("proof-full")).toBeOnTheScreen();
    await user.press(screen.getByTestId("proof-close"));
    expect(screen.getByTestId("history-proof-h1")).toBeOnTheScreen();
  });

  it("'Not received' needs a reason", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay());
    await renderScreen(<TeamPayments />);
    const card = await screen.findByTestId("review-c1");
    await user.press(within(card).getByTestId("not-received"));
    await user.press(within(card).getByTestId("reject-send"));
    expect(within(card).getByText("Add a short reason.")).toBeOnTheScreen();
    await user.type(within(card).getByTestId("reject-reason"), "Not in my account");
    await user.press(within(card).getByTestId("reject-send"));
    expect(mockActions.rejectPayment).toHaveBeenCalledWith("c1", "Not in my account", true);
  });

  it("records cash from a player who owes", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay());
    await renderScreen(<TeamPayments />);
    await openTab("record");
    await user.press(await screen.findByTestId("cash-player"));
    await user.press(screen.getByText("Dev Patel, owes ₹400"));
    await user.type(screen.getByTestId("cash-amount"), "400");
    await user.press(screen.getByTestId("cash-save"));
    // "Check before you record" (T2): nothing saves until it's confirmed.
    expect(mockActions.recordPayment).not.toHaveBeenCalled();
    expect(screen.getByTestId("record-check-summary")).toHaveTextContent("₹400 from Dev Patel, paid by cash.");
    expect(screen.getByText("This is approved straight away and comes off what Dev owes. Are the player, amount and method right?")).toBeOnTheScreen();
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockActions.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ teamId: "t1", playerId: "p2", direction: "in", method: "cash", amount: "400", proof: null }));
    expect(await screen.findByText("Payment recorded.")).toBeOnTheScreen();
    expect(screen.queryByTestId("record-check")).toBeNull();
    // Saved, said at once (APP-ROUND 38), and the form is empty so it can't be recorded twice.
    const done = screen.getByTestId("done-box");
    expect(within(done).getByText("Payment Recorded")).toBeOnTheScreen();
    expect(within(done).getByText("₹400 from Dev Patel")).toBeOnTheScreen();
    expect(screen.getByTestId("cash-amount")).toHaveDisplayValue("");
  });

  it("UPI with the player's screenshot; picking another player drops it; Go back saves nothing (T2)", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay({ cashFrom: [
      { player_id: "p2", full_name: "Dev Patel", net_paise: 40000, held_paise: 0, member_status: "active" },
      { player_id: "p1", full_name: "Rahul Sharma", net_paise: 90000, held_paise: 0, member_status: "active" },
    ] }));
    await renderScreen(<TeamPayments />);
    await openTab("record");
    await user.press(await screen.findByTestId("record-how-upi"));
    expect(screen.getByText("Pick the player first to add their payment screenshot (optional).")).toBeOnTheScreen();
    await user.press(screen.getByTestId("cash-player"));
    await user.press(screen.getByText("Dev Patel, owes ₹400"));
    await user.press(screen.getByText("Add payment screenshot (optional)"));
    expect(mockProof.uploadProof).toHaveBeenCalledWith("file:///picked.png", "t1", "p2");
    await screen.findByText("Screenshot added");
    await user.press(screen.getByTestId("cash-player"));
    await user.press(screen.getAllByText(/^Rahul Sharma/).at(-1)!);
    expect(mockProof.discardProof).toHaveBeenCalledWith(PROOF);
    await user.press(screen.getByText("Add payment screenshot (optional)"));
    await screen.findByText("Screenshot added");
    await user.type(screen.getByTestId("cash-amount"), "500");
    await user.press(screen.getByTestId("cash-save"));
    expect(screen.getByTestId("record-check-summary")).toHaveTextContent("₹500 from Rahul Sharma, paid by UPI, screenshot added.");
    // c1 (₹500 from Rahul) is waiting for approval: probably the same money.
    expect(screen.getByTestId("record-check-warning")).toHaveTextContent(/Rahul already submitted ₹500 that's waiting for approval/);
    await user.press(screen.getByTestId("record-check-back"));
    expect(mockActions.recordPayment).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("cash-save"));
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockActions.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ playerId: "p1", method: "upi", amount: "500", proof: PROOF }));
  });

  it("the same payment used twice: a warning before recording, and in Review; it can still be recorded (2 Jan 2027)", async () => {
    const user = userEvent.setup();
    const doubt = { kind: "picture", player_id: "p2", full_name: "Ammy Singh", amount_paise: 100, paid_at: "2027-01-02T04:12:00Z" };
    mockLoad.team.mockResolvedValue({ ...teamPay({ cashFrom: [{ player_id: "p1", full_name: "Rahul Sharma", net_paise: 90000, held_paise: 0, member_status: "active" }] }),
      doubts: [{ ...doubt, payment_id: "c1" }] });
    mockActions.recordDoubts.mockResolvedValue([doubt]);
    await renderScreen(<TeamPayments />);
    expect(await screen.findByTestId("payment-doubt")).toHaveTextContent("This looks like the screenshot used for Ammy Singh's payment (₹1, 2 Jan). Check that your bank shows both before you approve.");
    await openTab("record");
    await user.press(await screen.findByTestId("record-how-upi"));
    await user.press(screen.getByTestId("cash-player"));
    await user.press(screen.getAllByText(/^Rahul Sharma/).at(-1)!);
    await user.press(screen.getByText("Add payment screenshot (optional)"));
    await screen.findByText("Screenshot added");
    await user.type(screen.getByTestId("cash-amount"), "70");
    await user.press(screen.getByTestId("cash-save"));
    expect(mockActions.recordDoubts).toHaveBeenCalledWith("t1", "p1", PROOF, "");
    expect(await screen.findByTestId("record-check-warning")).toHaveTextContent(/^This looks like the screenshot used for Ammy Singh's payment/);
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockActions.recordPayment).toHaveBeenCalledTimes(1);
  });

  it("For which match? narrows the players, fills in what's left, and says where the money goes (T3)", async () => {
    const user = userEvent.setup();
    const dues = [
      { player_id: "p2", match_id: "m2", opponent: "ABC XI", match_date: "2026-12-04", ord: 2, amt: 20000, left_paise: 20000, review_paise: 0 },
      { player_id: "p2", match_id: "m1", opponent: "Royal Strikers", match_date: "2026-11-28", ord: 1, amt: 20000, left_paise: 20000, review_paise: 0 },
      { player_id: "p1", match_id: "m1", opponent: "Royal Strikers", match_date: "2026-11-28", ord: 1, amt: 30000, left_paise: 30000, review_paise: 0 },
    ];
    mockLoad.team.mockResolvedValue(teamPay({ openDues: dues, cashFrom: [
      { player_id: "p2", full_name: "Dev Patel", net_paise: 40000, held_paise: 0, member_status: "active" },
      { player_id: "p1", full_name: "Rahul Sharma", net_paise: 30000, held_paise: 0, member_status: "active" },
    ] }));
    await renderScreen(<TeamPayments />);
    await openTab("record");
    await user.press(await screen.findByTestId("record-match"));
    expect(screen.getAllByText("Any match (clears the oldest first)").length).toBeGreaterThan(0);
    expect(screen.getByText("vs Royal Strikers, 28 Nov | ₹500 left (2 players)")).toBeOnTheScreen();
    await user.press(screen.getByText("vs ABC XI, 4 Dec | ₹200 left (1 player)"));
    await user.press(screen.getByTestId("cash-player"));
    expect(screen.queryByText("Rahul Sharma, owes ₹300")).toBeNull();
    await user.press(screen.getByText("Dev Patel, owes ₹200 for this match"));
    expect(screen.getByTestId("cash-amount").props.value).toBe("200");
    await user.press(screen.getByTestId("cash-save"));
    expect(screen.getByTestId("counts-for")).toHaveTextContent("Counts for: vs Royal Strikers, 28 Nov (₹200).");
    expect(screen.getByTestId("record-check-warning")).toHaveTextContent(
      "Dev also owes for older matches, so this clears vs Royal Strikers, 28 Nov first. vs ABC XI, 4 Dec will still show ₹200 left.");
  });

  it("records a UPI payment with optional details (Record a payment, Cash | UPI)", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay());
    await renderScreen(<TeamPayments />);
    await openTab("record");
    expect(await screen.findByText("For cash, or UPI a player sent you directly.")).toBeOnTheScreen();
    expect(screen.getByTestId("record-cash")).toBeOnTheScreen();
    expect(screen.queryByTestId("record-upi-details")).toBeNull();
    await user.press(screen.getByTestId("cash-player"));
    await user.press(screen.getByText("Dev Patel, owes ₹400"));
    await user.type(screen.getByTestId("cash-amount"), "400");
    await user.press(screen.getByTestId("record-how-upi"));
    await user.type(screen.getByTestId("record-upi-details"), "Google Pay 412345678901");
    await user.press(screen.getByText("Record payment"));
    expect(screen.getByTestId("record-check-summary")).toHaveTextContent("₹400 from Dev Patel, paid by UPI, no screenshot.");
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockActions.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ direction: "in", method: "upi", amount: "400", note: "Google Pay 412345678901", proof: null }));
  });

  it("Pay players back: UPI needs the screenshot (it goes to the player), then the check; the other-amount form too (4v)", async () => {
    const user = userEvent.setup();
    const owedRow = { player_id: "p2", full_name: "Dev Patel", net_paise: -20000, held_paise: 0, member_status: "active" };
    mockLoad.team.mockResolvedValue(teamPay({ owed: [owedRow], payBackUpi: { p2: "dev@okaxis" },
      owedBack: [{ player_id: "p2", match_id: "m1", opponent: "Royal Strikers", match_date: "2026-11-04", owed_paise: 20000 }] }));
    await renderScreen(<TeamPayments />);
    await openTab("pay-back");
    const card = await screen.findByTestId("payback-p2");
    expect(within(card).getByTestId("payback-screenshot-hint")).toHaveTextContent("Needed to mark it paid by UPI. It will also be sent to Dev on WhatsApp.");
    expect(within(card).getByTestId("payback-upi")).toBeDisabled();
    await user.press(within(card).getByText("Add UPI screenshot"));
    expect(mockProof.uploadProof).toHaveBeenCalledWith("file:///picked.png", "t1", "p2");
    await within(card).findByText("Screenshot added");
    await user.press(within(card).getByTestId("payback-upi"));
    expect(screen.getByTestId("record-check-summary")).toHaveTextContent("₹200 paid back to Dev Patel by UPI, screenshot added (it goes to Dev on WhatsApp).");
    expect(screen.getByText("It's saved straight away. Are the player, amount and method right?")).toBeOnTheScreen();
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockActions.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ playerId: "p2", direction: "out", method: "upi", amount: "200.00", proof: PROOF }));

    await user.press(screen.getByTestId("other-refund-head"));
    await user.press(screen.getByTestId("refund-player"));
    await user.press(screen.getByText("Dev Patel, team owes ₹200"));
    await user.type(screen.getByTestId("refund-amount"), "150");
    await user.press(screen.getByTestId("refund-how-cash"));
    await user.press(screen.getByTestId("refund-save"));
    expect(screen.getByTestId("record-check-summary")).toHaveTextContent("₹150 paid back to Dev Patel by cash.");
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockActions.recordPayment).toHaveBeenLastCalledWith(expect.objectContaining({ direction: "out", method: "cash", amount: "150", proof: null }));
  });

  it("Pay back waits until the team money in hand covers it; From my own pocket pays early (4w)", async () => {
    const user = userEvent.setup();
    const owedRow = { player_id: "p2", full_name: "Dev Patel", net_paise: -20000, held_paise: 0, member_status: "active" };
    mockLoad.team.mockResolvedValue(teamPay({ owed: [owedRow], holding: 5000, payBackUpi: { p2: "dev@okaxis" } }));
    await renderScreen(<TeamPayments />);
    await openTab("pay-back");
    const wait = await screen.findByTestId("payback-waiting");
    expect(within(wait).getByTestId("payback-disabled")).toBeDisabled();
    expect(within(wait).getByText("Team money in hand: ₹50 of the ₹200 needed. Pay back once the others pay.")).toBeOnTheScreen();
    expect(screen.queryByTestId("payback-p2")).toBeNull();
    await user.press(within(wait).getByTestId("own-pocket"));
    expect(screen.getByText("Pay Dev ₹200 from your own money now? The team pays you back as players pay.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("own-pocket-yes"));
    expect(await screen.findByTestId("payback-p2")).toBeOnTheScreen();
  });

  it("the admin can't approve or record", async () => {
    mockLoad.team.mockResolvedValue(teamPay({ adminOnly: true, myId: "adm" }));
    await renderScreen(<TeamPayments />);
    expect(await screen.findByText(/You're viewing as admin/)).toBeOnTheScreen();
    expect(screen.queryByTestId("approve")).toBeNull();
    expect(screen.queryByTestId("record-cash")).toBeNull();
  });

  it("Reverse freezes 3 weeks after the match", async () => {
    mockLoad.team.mockResolvedValue(teamPay({ reverseUntil: new Map([["h1", "2020-01-01T00:00:00Z"]]) }));
    await renderScreen(<TeamPayments />);
    expect(await screen.findByTestId("reverse-locked")).toBeOnTheScreen();
  });

  it("History: the match each payment was for, 10 at a time, and Reverse only while captains may (4y)", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 12 }, (_, k) => payment({ id: `h${k}`, status: "confirmed", player_id: "p2", method: "cash", pay_app: "cash", utr: null, claimed_by_player: false }));
    mockLoad.team.mockResolvedValue(teamPay({ payments: many, reverseOpen: false,
      paidFor: new Map([["h0", [{ opponent: "Royal Strikers", match_date: "2026-11-04" }]]]) }));
    await renderScreen(<TeamPayments />);
    expect(await screen.findByTestId("history-for")).toHaveTextContent("For vs Royal Strikers, 4 Nov");
    expect(screen.queryByTestId("reverse")).toBeNull();
    expect(screen.queryByTestId("history-name-h10")).toBeNull();
    await user.press(screen.getByTestId("history-more"));
    expect(screen.getByTestId("history-name-h11")).toBeOnTheScreen();
    expect(screen.queryByTestId("history-more")).toBeNull();
  });

  it("approve as cash when he said UPI; the taken-back count (4aa, 4ad)", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay({ takenBack: new Map([["p1", 2]]) }));
    await renderScreen(<TeamPayments />);
    const card = await screen.findByTestId("review-c1");
    expect(within(card).getByTestId("taken-back-count")).toHaveTextContent("Took back 2 payments in the last 30 days");
    await user.press(within(card).getByText("Paid in cash instead?"));
    expect(within(card).getByText(/^Rahul said Google Pay\. If you got the money in cash, approve it that way/)).toBeOnTheScreen();
    await user.press(within(card).getByTestId("approve-as"));
    expect(mockActions.confirmPayment).toHaveBeenCalledWith("c1", "cash");
  });

  it("a card he took back just before the tap: the message, and the list reloads so it goes (4ad)", async () => {
    const user = userEvent.setup();
    mockLoad.team.mockResolvedValue(teamPay());
    await renderScreen(<TeamPayments />);
    await screen.findByTestId("review-c1");
    mockActions.confirmPayment.mockResolvedValueOnce({ error: "Rahul took this payment back, so there's nothing to approve." });
    await user.press(within(screen.getByTestId("review-c1")).getByTestId("approve"));
    expect(Alert.alert).toHaveBeenCalledWith("Couldn't do that", "Rahul took this payment back, so there's nothing to approve.");
    // The list reloads, so the card goes.
    await waitFor(() => expect(refreshTeam).toHaveBeenCalledWith("t1", ["tp", "t1"]));
  });

  it("Record a payment: money In Review counts as paid; Approve it instead; part In Review says what's left (4aa)", async () => {
    mockLoad.team.mockResolvedValue(teamPay({
      owing: [{ player_id: "p1", full_name: "Rahul Sharma", net_paise: 50000, held_paise: 0, member_status: "active" },
        { player_id: "p2", full_name: "Dev Patel", net_paise: 40000, held_paise: 0, member_status: "active" }],
      cashFrom: [{ player_id: "p1", full_name: "Rahul Sharma", net_paise: 50000, held_paise: 0, member_status: "active" },
        { player_id: "p2", full_name: "Dev Patel", net_paise: 40000, held_paise: 0, member_status: "active" }],
      payments: [payment({ id: "c1" }), payment({ id: "c2", player_id: "p2", amount_paise: 10000 })],
    }));
    const user = userEvent.setup();
    await renderScreen(<TeamPayments />);
    await openTab("record");
    const list = await screen.findByTestId("record-in-review");
    expect(within(list).getByText("₹500 In Review. Paid you another way? You can approve it as that.")).toBeOnTheScreen();
    expect(within(list).queryByText("Dev Patel")).toBeNull();
    await user.press(within(list).getByTestId("approve-instead-p1"));
    // Over to Review, at his payment.
    expect(await screen.findByTestId("review-c1")).toBeOnTheScreen();
    await openTab("record");
    await user.press(screen.getByTestId("cash-player"));
    expect(screen.getByText("Dev Patel, owes ₹300 more (₹100 In Review)")).toBeOnTheScreen();
    expect(screen.queryByText(/^Rahul Sharma, owes/)).toBeNull();
  });

  it("everyone owing has it all In Review: only that list, no Nobody-owes note (4aa)", async () => {
    mockLoad.team.mockResolvedValue(teamPay({
      owing: [{ player_id: "p1", full_name: "Rahul Sharma", net_paise: 50000, held_paise: 0, member_status: "active" }],
      cashFrom: [{ player_id: "p1", full_name: "Rahul Sharma", net_paise: 50000, held_paise: 0, member_status: "active" }],
    }));
    await renderScreen(<TeamPayments />);
    await openTab("record");
    expect(await screen.findByTestId("record-in-review")).toBeOnTheScreen();
    expect(screen.queryByTestId("record-none")).toBeNull();
    expect(screen.queryByTestId("cash-player")).toBeNull();
  });

  it("History: a payment he took back says Taken back, with no Undo (4ac)", async () => {
    mockLoad.team.mockResolvedValue(teamPay({ payments: [payment({ id: "w1", status: "rejected", reject_kind: "withdrawn", rejected_at: new Date().toISOString() })] }));
    await renderScreen(<TeamPayments />);
    expect(await screen.findByText("Taken back")).toBeOnTheScreen();
    expect(screen.queryByText(/^Undo/)).toBeNull();
  });

  it("the admin can always Reverse", async () => {
    mockLoad.team.mockResolvedValue(teamPay({ adminOnly: true, admin: true, myId: "adm", reverseOpen: false }));
    await renderScreen(<TeamPayments />);
    expect(await screen.findByTestId("reverse")).toBeOnTheScreen();
  });

  it("Record a payment: only players who owe, or a note when nobody does (4z)", async () => {
    mockLoad.team.mockResolvedValue(teamPay({ owing: [], cashFrom: [{ player_id: "p2", full_name: "Dev Patel", net_paise: 0, held_paise: 0, member_status: "active" }] }));
    await renderScreen(<TeamPayments />);
    await openTab("record");
    const none = await screen.findByTestId("record-none");
    expect(within(none).getByText("Nobody owes the team anything right now.")).toBeOnTheScreen();
    expect(screen.queryByTestId("record-cash")).toBeNull();
  });

  it("tapping a name shows the player's Form card; former players stay plain text (4z)", async () => {
    const user = userEvent.setup();
    mockLoad.card.mockResolvedValue({ full_name: "Dev Patel", avatar_url: null, player_types: ["batter"], pay_grade: "A", dues_count: 6,
      on_time_pct: 83, avg_days_to_pay: 1.5, streak: 3 });
    mockLoad.team.mockResolvedValue(teamPay({ payments: [...teamPay().payments, payment({ id: "gone", status: "confirmed", player_id: "left" })] }));
    await renderScreen(<TeamPayments />);
    await user.press(await screen.findByTestId("history-name-h1"));
    expect(mockLoad.card).toHaveBeenCalledWith("t1", "p2");
    const card = await screen.findByTestId("player-card");
    expect(within(card).getByText("Last 3 matches paid on time")).toBeOnTheScreen();
    expect(within(card).getByText("83%")).toBeOnTheScreen();
    expect(within(card).queryByText(/@|\+91/)).toBeNull();
    await user.press(screen.getByTestId("player-card-close"));
    await user.press(screen.getByTestId("history-name-gone"));
    expect(mockLoad.card).toHaveBeenCalledTimes(1);
  });

  it("players are sent to their own Pay screen", async () => {
    mockLoad.team.mockResolvedValue({ team, allowed: false });
    await renderScreen(<TeamPayments />);
    expect(await screen.findByTestId("redirect")).toHaveTextContent("/team/t1/pay");
  });
});

describe("The Payments tab", () => {
  it("shows what's left to pay per team and the teams I collect for", async () => {
    const user = userEvent.setup();
    mockLoad.tab.mockResolvedValue({
      teams: [team], managed: [team], owing: [{ team_id: "t2", team_name: "Weekend Warriors", owe: 70000 }], owe: 70000,
      toConfirm: new Map([["t1", 2]]), mine: [payment({ id: "m1", status: "confirmed" })],
      paidFor: new Map([["m1", [{ opponent: "Royal Strikers", match_date: "2026-11-04" }]]]), waivers: [],
      openMatches: new Map([["t2", [{ match_id: "x", opponent: "Wipro", match_date: "2026-12-20", left_paise: 70000 }]]]), sameName: new Map(),
    });
    await renderScreen(<PaymentsTab />);
    expect(await screen.findByText("2 In Review")).toBeOnTheScreen();
    expect(screen.getByTestId("to-pay-for")).toHaveTextContent("vs Wipro, 20 Dec");
    // Which match each payment paid for (W1 item 4).
    expect(screen.getByText("For Royal Strikers | 4 Nov")).toBeOnTheScreen();
    await user.press(screen.getByTestId("pay-t2"));
    expect(router.push).toHaveBeenCalledWith("/team/t2/pay");
    await user.press(screen.getByTestId("collect-t1"));
    expect(router.push).toHaveBeenCalledWith("/team/t1/payments");
  });

  it("lists waived and reduced fees among Your payments, newest first, opening the match (4p)", async () => {
    const user = userEvent.setup();
    mockLoad.tab.mockResolvedValue({
      teams: [team], managed: [], owing: [], owe: 0, toConfirm: new Map(), paidFor: new Map(), openMatches: new Map(), sameName: new Map(),
      mine: [payment({ id: "m1", status: "confirmed", paid_at: "2026-11-01T10:00:00Z" })],
      waivers: [{ match_id: "mw", team_id: "t1", team_name: "Office XI", match_date: "2026-12-06", title: "vs XPL 11", at: "2026-12-06T10:00:00Z",
        kind: "waived", saved_paise: 50000, reason: "Injured" }],
    });
    await renderScreen(<PaymentsTab />);
    const row = await screen.findByTestId("waiver-row");
    expect(within(row).getByText("Fee waived, vs XPL 11, 6 Dec")).toBeOnTheScreen();
    expect(within(row).getByText("Reason: Injured")).toBeOnTheScreen();
    expect(within(row).getByText("₹500")).toBeOnTheScreen();
    await user.press(row);
    expect(router.push).toHaveBeenCalledWith("/match/mw");
  });
});
