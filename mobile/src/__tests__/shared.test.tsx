/** The Shared Screenshot screen (0.7.0) and Record a Payment opened with one: every case in the owner's plan, section 4. */
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { redirectSystemPath } from "@/app/+native-intent";
import SharedScreen from "@/app/shared";
import TeamPayments from "@/app/team/[id]/payments";
import { renderScreen } from "../../test/render";

type S = Record<string, unknown> & { status: string };
let mockNow: S;
const mockListeners = new Set<() => void>();
const mockSet = (s: S) => { mockNow = s; mockListeners.forEach((l) => l()); };
const mockShared = { finishShared: jest.fn(), handOver: jest.fn(), leftSharedScreen: jest.fn(), sendShared: jest.fn(), receiveShared: jest.fn(), returnToSender: jest.fn() };
jest.mock("@/lib/shared-picture", () => ({
  useShared: () => require("react").useSyncExternalStore((l: () => void) => { mockListeners.add(l); return () => mockListeners.delete(l); }, () => mockNow),
  isShareLink: (p: string) => p.includes("://expo-sharing"),
  finishShared: (...a: unknown[]) => mockShared.finishShared(...a), handOver: (...a: unknown[]) => mockShared.handOver(...a),
  leftSharedScreen: (...a: unknown[]) => mockShared.leftSharedScreen(...a), sendShared: (...a: unknown[]) => mockShared.sendShared(...a),
  receiveShared: () => mockShared.receiveShared(), returnToSender: () => mockShared.returnToSender(),
}));
const mockActions = { claimPayment: jest.fn(), recordPayment: jest.fn(), recordDoubts: jest.fn() };
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/query", () => ({
  keys: { teamPayments: (id: string) => ["tp", id], paymentsTab: ["pt"], bell: ["bell"], managesTeam: ["m"] }, refreshTeam: jest.fn(), queryClient: { setQueryData: jest.fn() },
}));
jest.mock("@/lib/proof", () => ({ uploadProof: jest.fn(), discardProof: jest.fn(), pickFromGallery: jest.fn(), proofLink: jest.fn(), proofLinks: jest.fn(), replaceProof: jest.fn() }));
const mockLoad = { tab: jest.fn(), team: jest.fn() };
jest.mock("@/lib/data", () => ({
  loadPaymentsTab: () => mockLoad.tab(), loadTeamPayments: () => mockLoad.team(), loadBell: () => Promise.resolve(null), loadManagesTeam: () => Promise.resolve(false),
}));

const plays = (id: string, name: string) => ({ id, name, captain_id: "cap", treasurer_id: null, closed_at: null, role: "player" });
const runs = (id: string, name: string, o = {}) => ({ id, name, captain_id: "me", treasurer_id: null, closed_at: null, role: "captain", ...o });
const tab = (o: Record<string, unknown> = {}) => ({
  myId: "me", teams: [plays("t1", "Office XI")], managed: [] as unknown[], owing: [{ team_id: "t1", team_name: "Office XI", owe: 50000 }], owe: 50000, mine: [] as unknown[], ...o,
});
const pic = (o = {}) => ({ status: "picture", id: 7, uri: "file:///cache/shared-picture/7.png", more: 0, read: null, ...o });
const slide = async () => {
  const s = screen.getByTestId("submit-payment");
  await act(async () => { await require("@testing-library/react-native").fireEvent(s, "accessibilityAction", { nativeEvent: { actionName: "activate" } }); });
};

beforeEach(() => {
  mockNow = pic();
  for (const f of Object.values(mockShared)) f.mockReset();
  mockShared.sendShared.mockResolvedValue({ path: "P" });
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  mockActions.recordDoubts.mockResolvedValue([]);
  mockLoad.tab.mockReset().mockResolvedValue(tab());
  (router.replace as jest.Mock).mockClear();
  (router.back as jest.Mock).mockClear();
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
});

it("a share opens the Shared Screenshot screen and is taken at once, logged in or not", () => {
  expect(redirectSystemPath({ path: "cricsplitbeta://expo-sharing", initial: true })).toBe("/shared");
  expect(mockShared.receiveShared).toHaveBeenCalledTimes(1);
});

describe("the player", () => {
  it("starts with what he owes, asks for the UPI app, and submits for review with the picture", async () => {
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    expect(await screen.findByTestId("shared-amount")).toHaveDisplayValue("500");
    expect(screen.queryByTestId("how-cash")).toBeNull();
    expect(screen.getByTestId("submit-payment")).toBeDisabled();
    await user.press(screen.getByTestId("how-cred"));
    await slide();
    expect(mockShared.sendShared).toHaveBeenCalledWith("t1");
    expect(mockActions.claimPayment).toHaveBeenCalledWith({ teamId: "t1", amount: "500", how: "cred", utr: "", proof: "P" });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/team/t1/pay?sent=1"));
    expect(mockShared.finishShared).toHaveBeenCalledWith(7, true);
  });
  it("fills in a smaller amount and the UTR from the picture, and says so", async () => {
    mockNow = pic({ read: { amounts: [25000], utr: "412345678901" } });
    await renderScreen(<SharedScreen />);
    expect(await screen.findByTestId("shared-amount")).toHaveDisplayValue("250");
    expect(screen.getByTestId("utr")).toHaveDisplayValue("412345678901");
    expect(screen.getByTestId("read-note")).toBeOnTheScreen();
    expect(screen.getByText("You'll still owe ₹250 after this.")).toBeOnTheScreen();
  });
  it("only the UTR could be read: says the amount is what's owed, not what the picture shows", async () => {
    mockNow = pic({ read: { amounts: [], utr: "412345678901" } });
    await renderScreen(<SharedScreen />);
    expect(await screen.findByTestId("shared-amount")).toHaveDisplayValue("500");
    expect(screen.getByTestId("read-note")).toHaveTextContent("We couldn't read the amount, so this is what's owed. Please check it. The UTR is from your picture.");
  });
  it("keeps what he owes when the picture shows more, and asks him to check", async () => {
    mockNow = pic({ read: { amounts: [60000], utr: null } });
    await renderScreen(<SharedScreen />);
    expect(await screen.findByTestId("shared-amount")).toHaveDisplayValue("500");
    expect(screen.getByTestId("read-differs")).toHaveTextContent("The picture seems to show ₹600. Please check the amount.");
  });
  it("owes in two teams: he picks one, and the amount changes with it", async () => {
    mockLoad.tab.mockResolvedValue(tab({ owing: [{ team_id: "t1", team_name: "Office XI", owe: 50000 }, { team_id: "t2", team_name: "Sky Hawks", owe: 30000 }] }));
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("shared-team"));
    await user.press(screen.getByText("Sky Hawks, you owe ₹300"));
    expect(screen.getByTestId("shared-amount")).toHaveDisplayValue("300");
    await user.press(screen.getByTestId("shared-team"));
    await user.press(screen.getByText("Office XI, you owe ₹500"));
    expect(screen.getByTestId("shared-amount")).toHaveDisplayValue("500");
  });
  it("owes nothing: says so, with nothing to submit", async () => {
    mockLoad.tab.mockResolvedValue(tab({ owing: [] }));
    await renderScreen(<SharedScreen />);
    expect(await screen.findByText("You don't owe anything right now.")).toBeOnTheScreen();
    expect(screen.queryByTestId("submit-payment")).toBeNull();
  });
  it("all of it In Review already: says so, and nothing is added", async () => {
    mockLoad.tab.mockResolvedValue(tab({ owing: [], mine: [{ status: "claimed", direction: "in", amount_paise: 50000 }] }));
    await renderScreen(<SharedScreen />);
    expect(await screen.findByText("All you owe is already In Review (₹500), so nothing was added.")).toBeOnTheScreen();
  });
  it.each(["You can't pay more than you owe.", "This screenshot was already used for another payment."])("refused (%s): the reason shows and the picture stays", async (error) => {
    mockActions.claimPayment.mockResolvedValue({ error });
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("how-gpay"));
    await slide();
    expect(await screen.findByText(error)).toBeOnTheScreen();
    expect(screen.getByTestId("shared-picture")).toBeOnTheScreen();
    expect(mockShared.finishShared).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
  it("no signal while sending: nothing is submitted and he can try again", async () => {
    mockShared.sendShared.mockResolvedValueOnce({ error: "You're offline, so this wasn't saved." });
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("how-gpay"));
    await slide();
    expect(await screen.findByText("You're offline, so this wasn't saved.")).toBeOnTheScreen();
    expect(mockActions.claimPayment).not.toHaveBeenCalled();
    await slide();
    expect(mockActions.claimPayment).toHaveBeenCalledTimes(1);
  });
  it("no signal while opening: the picture stays, with Try Again", async () => {
    mockLoad.tab.mockRejectedValueOnce(new Error("offline"));
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("shared-retry"));
    expect(await screen.findByTestId("shared-amount")).toBeOnTheScreen();
  });
  it("a wrong picture: Remove", async () => {
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("shared-remove"));
    expect(mockShared.finishShared).toHaveBeenCalledWith(7);
    await act(async () => mockSet({ status: "none" }));
    expect(screen.getByTestId("redirect")).toHaveTextContent("/home");
  });
  it("several pictures: says it takes one at a time", async () => {
    mockNow = pic({ more: 2 });
    await renderScreen(<SharedScreen />);
    expect(await screen.findByTestId("shared-more")).toHaveTextContent(/^One at a time: this is the first of the 3 pictures/);
  });
  it("not a picture: says what to share", async () => {
    mockNow = { status: "problem", id: 7, text: "Share a screenshot (a JPG or PNG picture)." };
    await renderScreen(<SharedScreen />);
    expect(screen.getByText("Share a screenshot (a JPG or PNG picture).")).toBeOnTheScreen();
  });
  it("Back goes to the app he shared from, never to CricSplit's last screen; opened by the share itself, CricSplit rests on Home", async () => {
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("back"));
    expect(mockShared.returnToSender).toHaveBeenCalledTimes(1);
    expect(router.back).toHaveBeenCalledTimes(1);
    (router.canGoBack as jest.Mock).mockReturnValueOnce(false);
    await user.press(screen.getByTestId("back"));
    expect(router.replace).toHaveBeenCalledWith("/home");
  });
  it("leaving the screen lets go of the picture", async () => {
    const r = await renderScreen(<SharedScreen />);
    await screen.findByTestId("shared-amount");
    await act(async () => { await r.unmount(); });
    expect(mockShared.leftSharedScreen).toHaveBeenCalledWith(7);
  });
});

describe("the captain or treasurer", () => {
  it("one team and nothing to pay himself: straight to Record a Payment", async () => {
    mockLoad.tab.mockResolvedValue(tab({ teams: [runs("t5", "My XI")], managed: [runs("t5", "My XI")], owing: [] }));
    await renderScreen(<SharedScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/team/t5/payments?shared=7"));
    expect(mockShared.handOver).toHaveBeenCalledWith(7);
  });
  it("a player in one team who collects for others is asked first, then picks the team", async () => {
    const mine = [runs("t5", "My XI"), runs("t6", "Sunday XI"), runs("t7", "Closed XI", { closed_at: "2026-12-01" })];
    mockLoad.tab.mockResolvedValue(tab({ teams: [plays("t1", "Office XI"), ...mine], managed: mine }));
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    expect(await screen.findByTestId("shared-mine")).toBeOnTheScreen();
    expect(screen.queryByTestId("shared-amount")).toBeNull();
    await user.press(screen.getByTestId("shared-player"));
    expect(screen.queryByText("Closed XI")).toBeNull();
    await user.press(screen.getByTestId("shared-team-t6"));
    expect(router.replace).toHaveBeenCalledWith("/team/t6/payments?shared=7");
  });
  it("My Payment from the same question", async () => {
    mockLoad.tab.mockResolvedValue(tab({ teams: [plays("t1", "Office XI"), runs("t5", "My XI")], managed: [runs("t5", "My XI")] }));
    const user = userEvent.setup();
    await renderScreen(<SharedScreen />);
    await user.press(await screen.findByTestId("shared-mine"));
    expect(screen.getByTestId("shared-amount")).toHaveDisplayValue("500");
  });
});

describe("Record a Payment with a shared screenshot", () => {
  const row = (id: string, name: string, net: number) => ({ player_id: id, full_name: name, net_paise: net, held_paise: 0, member_status: "active" });
  const teamData = () => ({
    team: { ...runs("t5", "My XI"), logo_url: null }, allowed: true, admin: false, adminOnly: false, collector: "me", myId: "me", holding: 0, owed: [], holders: [],
    cashFrom: [row("p1", "Rahul Sharma", 50000), row("p2", "Dev Patel", 30000)], owing: [row("p1", "Rahul Sharma", 50000), row("p2", "Dev Patel", 30000)],
    roster: [], payments: [], proofThumbs: new Map(), notReceived: new Map(), takenBack: new Map(), disputes: [], disputeMatches: [], openDues: [], owedBack: [],
    paidFor: new Map(), reverseUntil: new Map(), reverseOpen: false, advanceOpen: false, payBackUpi: {},
  });
  beforeEach(() => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: "t5", shared: "7" });
    mockLoad.team.mockReset().mockResolvedValue(teamData());
  });
  it("opens on Record with the picture attached; the amount is what the player owes; checked first, then recorded", async () => {
    mockNow = pic({ read: { amounts: [], utr: "412345678901" } });
    const user = userEvent.setup();
    await renderScreen(<TeamPayments />);
    expect(await screen.findByTestId("shared-picture")).toBeOnTheScreen();
    await user.press(screen.getByTestId("cash-player"));
    await user.press(screen.getByText("Rahul Sharma, owes ₹500"));
    expect(screen.getByTestId("cash-amount")).toHaveDisplayValue("500");
    expect(screen.getByTestId("record-upi-details")).toHaveDisplayValue("412345678901");
    expect(mockShared.sendShared).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("cash-save"));
    // It goes up first, so the check can say whether it was used before (2 Jan 2027); nothing is recorded yet.
    expect(await screen.findByText(/screenshot added/)).toBeOnTheScreen();
    expect(mockActions.recordDoubts).toHaveBeenCalledWith("t5", "p1", "P", "412345678901");
    expect(mockActions.recordPayment).not.toHaveBeenCalled();
    await user.press(screen.getByTestId("record-check-yes"));
    expect(mockShared.sendShared).toHaveBeenCalledWith("t5", "p1");
    expect(mockActions.recordPayment).toHaveBeenCalledWith(expect.objectContaining({ teamId: "t5", playerId: "p1", method: "upi", amount: "500", proof: "P", note: "412345678901" }));
    await waitFor(() => expect(mockShared.finishShared).toHaveBeenCalledWith(7, true));
  });
  it("another player: his own amount, with a word when the picture shows something else", async () => {
    mockNow = pic({ read: { amounts: [50000], utr: null } });
    const user = userEvent.setup();
    await renderScreen(<TeamPayments />);
    await user.press(await screen.findByTestId("cash-player"));
    await user.press(screen.getByText("Dev Patel, owes ₹300"));
    expect(screen.getByTestId("cash-amount")).toHaveDisplayValue("300");
    expect(screen.getByTestId("read-differs")).toHaveTextContent(/₹500/);
  });
  it("the picture didn't go up: nothing is recorded, and the reason shows", async () => {
    mockShared.sendShared.mockResolvedValue({ error: "The screenshot didn't upload." });
    const user = userEvent.setup();
    await renderScreen(<TeamPayments />);
    await user.press(await screen.findByTestId("cash-player"));
    await user.press(screen.getByText("Rahul Sharma, owes ₹500"));
    await user.press(screen.getByTestId("cash-save"));
    expect(screen.queryByTestId("record-check-yes")).toBeNull();
    expect(await screen.findByText("The screenshot didn't upload.")).toBeOnTheScreen();
    expect(mockActions.recordPayment).not.toHaveBeenCalled();
    expect(mockShared.finishShared).not.toHaveBeenCalled();
  });
  it("Back with the picture still there: to WhatsApp; once it's recorded or removed, the normal Back", async () => {
    const user = userEvent.setup();
    await renderScreen(<TeamPayments />);
    await screen.findByTestId("shared-picture");
    await user.press(screen.getByTestId("back"));
    expect(mockShared.returnToSender).toHaveBeenCalledTimes(1);
    await act(async () => mockSet({ status: "none" }));
    await user.press(screen.getByTestId("back"));
    expect(mockShared.returnToSender).toHaveBeenCalledTimes(1);
  });
  it("leaving Payments lets go of the picture", async () => {
    const r = await renderScreen(<TeamPayments />);
    await screen.findByTestId("shared-picture");
    await act(async () => { await r.unmount(); });
    expect(mockShared.finishShared).toHaveBeenCalledWith(7);
  });
});
