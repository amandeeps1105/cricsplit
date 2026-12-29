import { screen, userEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert } from "react-native";
import DeleteAccount from "@/app/account/delete";
import ChangeNumber from "@/app/account/number";
import Help from "@/app/help";
import { renderScreen } from "../../test/render";

const mockActions = {
  requestNumberChange: jest.fn(), cancelNumberChange: jest.fn(), sendNewNumberCode: jest.fn(), confirmNewNumber: jest.fn(),
  deleteMyAccount: jest.fn(), cancelDeletion: jest.fn(), sendConfirmCode: jest.fn(), checkConfirmCode: jest.fn(),
};
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/links", () => ({ openSite: jest.fn(), emailSupport: jest.fn() }));
const mockSignOut = jest.fn();
jest.mock("@/lib/session", () => ({ useAppSession: () => ({ signOut: mockSignOut, refresh: jest.fn(async () => {}) }) }));
const mockLoad = { number: jest.fn(), deletion: jest.fn() };
jest.mock("@/lib/data", () => ({
  loadNumberChange: () => mockLoad.number(), loadDeletionCheck: () => mockLoad.deletion(),
  loadProfile: () => Promise.resolve({ avatar_url: null }), loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null),
}));

const email = { state: "verified" as const, email: "aman@example.com", trusted_from: "2026-01-01T00:00:00Z" };
beforeEach(() => {
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("Change your number", () => {
  it("needs a verified email first", async () => {
    mockLoad.number.mockResolvedValue({ phone: "919205701105", state: { email: { state: "none", email: null, trusted_from: null }, deletion_pending: false, next_allowed: null, request: null } });
    await renderScreen(<ChangeNumber />);
    expect(await screen.findByText(/first add & verify your email/)).toBeOnTheScreen();
    expect(screen.queryByTestId("number-request")).toBeNull();
  });

  it("emails the link, then sends a code to the new number and changes it", async () => {
    const user = userEvent.setup();
    mockLoad.number.mockResolvedValue({ phone: "919205701105", state: { email, deletion_pending: false, next_allowed: null, request: null } });
    await renderScreen(<ChangeNumber />);
    await user.type(await screen.findByTestId("new-phone"), "9876543210");
    await user.press(screen.getByTestId("number-request"));
    expect(mockActions.requestNumberChange).toHaveBeenCalledWith("9876543210");
  });

  it("after the email link: code to the new number, then done", async () => {
    const user = userEvent.setup();
    mockLoad.number.mockResolvedValue({ phone: "919205701105", state: { email, deletion_pending: false, next_allowed: null,
      request: { target: "919876543210", confirmed: true, code_until: null, link_until: "2099-01-01T00:00:00Z" } } });
    await renderScreen(<ChangeNumber />);
    await user.press(await screen.findByTestId("number-send-code"));
    expect(mockActions.sendNewNumberCode).toHaveBeenCalledWith("919876543210");
    await user.type(screen.getByTestId("number-code"), "123456");
    await user.press(screen.getByTestId("number-confirm"));
    expect(mockActions.confirmNewNumber).toHaveBeenCalledWith("919876543210", "123456");
    expect(router.back).toHaveBeenCalled();
  });
});

const check = (o: Record<string, unknown> = {}) => ({
  login_phone: "919205701105", requested_at: null, confirmed_until: null, captain_of: [], teams: [], ...o,
});

describe("Delete your account", () => {
  it("captains hand over captaincy first", async () => {
    mockLoad.deletion.mockResolvedValue(check({ captain_of: [{ team_id: "t1", name: "Office XI" }] }));
    await renderScreen(<DeleteAccount />);
    expect(await screen.findByText("First hand over captaincy of:")).toBeOnTheScreen();
    expect(screen.queryByTestId("delete-confirm")).toBeNull();
  });

  it("a fresh WhatsApp code, then the box, then delete; signs out when it's done", async () => {
    const user = userEvent.setup();
    mockLoad.deletion.mockResolvedValue(check());
    mockActions.deleteMyAccount.mockResolvedValue({ deleted: true });
    await renderScreen(<DeleteAccount />);
    expect(await screen.findByText("This number can't sign up again for 30 days after you delete, and a number can be deleted at most twice in 12 months."))
      .toBeOnTheScreen();
    await user.press(await screen.findByTestId("confirm-send"));
    await user.type(screen.getByTestId("confirm-code"), "123456");
    await user.press(screen.getByTestId("confirm-check"));
    await user.press(await screen.findByTestId("delete-confirm"));
    expect(screen.getByText("Tick the box to confirm.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("delete-tick"));
    await user.press(screen.getByTestId("delete-confirm"));
    expect(mockActions.deleteMyAccount).toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalled();
  });

  it("someone who still owes requests it, and can keep the account", async () => {
    const user = userEvent.setup();
    mockLoad.deletion.mockResolvedValue(check({ requested_at: "2026-11-20T10:00:00Z", teams: [{ team_id: "t1", name: "Office XI", balance: 50000, held: 0, net: 50000 }] }));
    await renderScreen(<DeleteAccount />);
    expect(await screen.findByText(/Deletion requested on/)).toBeOnTheScreen();
    await user.press(screen.getByTestId("keep-account"));
    expect(mockActions.cancelDeletion).toHaveBeenCalled();
  });
});

describe("Help", () => {
  it("shows the guide and the same questions as the website", async () => {
    const user = userEvent.setup();
    await renderScreen(<Help />);
    expect(screen.getByText("How It Works")).toBeOnTheScreen();
    await user.press(screen.getByText("FAQs"));
    await user.press(screen.getByText("Where do I find the UTR?"));
    expect(screen.getByText(/12-digit number called UPI reference/)).toBeOnTheScreen();
  });
});
