/**
 * Account safety screens (security round, group 2): Confirm it's you by email (a number unused for
 * 6 months), Your logins, and the delete screen's sign-up-again rule. Same words as the website.
 */
import { screen, userEvent } from "@testing-library/react-native";
import EmailCheck from "@/app/email-check";
import Logins from "@/app/account/logins";
import { renderScreen } from "../../test/render";

const mockActions = { sendMyEmailCode: jest.fn(), checkMyEmailCode: jest.fn(), logOutOthers: jest.fn() };
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
const mockSession = { emailChecked: jest.fn(async () => {}), signOut: jest.fn() };
jest.mock("@/lib/session", () => ({ useAppSession: () => mockSession }));
const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock("@/lib/data", () => ({ loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null) }));

const login = (o: Record<string, unknown>) => ({ kind: "app", label: "OnePlus 12", created_at: "2026-12-01T05:00:00Z", last_active_at: "2026-12-03T05:00:00Z", this_one: true, ...o });

beforeEach(() => {
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
  mockSession.emailChecked.mockClear();
  mockSession.signOut.mockClear();
  mockRpc.mockReset();
});

describe("Confirm it's you (number unused for 6 months)", () => {
  it("emails a code to the saved email, then lets the player in", async () => {
    const user = userEvent.setup();
    mockRpc.mockResolvedValue({ data: { needed: "dormant", email: "am•••@gmail.com" } });
    await renderScreen(<EmailCheck />);
    expect(await screen.findByText(/This number hasn't been used on CricSplit for over 6 months/)).toBeOnTheScreen();
    expect(await screen.findByText("am•••@gmail.com")).toBeOnTheScreen();
    await user.press(screen.getByTestId("email-code-send"));
    expect(mockActions.sendMyEmailCode).toHaveBeenCalled();
    await user.type(screen.getByTestId("email-code"), "654321");
    await user.press(screen.getByTestId("email-code-confirm"));
    expect(mockActions.checkMyEmailCode).toHaveBeenCalledWith("654321");
    expect(mockSession.emailChecked).toHaveBeenCalled();
  });

  it("a wrong code says so and keeps the player here", async () => {
    const user = userEvent.setup();
    mockRpc.mockResolvedValue({ data: { needed: "dormant", email: "am•••@gmail.com" } });
    mockActions.checkMyEmailCode.mockResolvedValue({ error: "That code didn't work. Check it, or ask for a new one." });
    await renderScreen(<EmailCheck />);
    await user.press(await screen.findByTestId("email-code-send"));
    await user.type(screen.getByTestId("email-code"), "000000");
    await user.press(screen.getByTestId("email-code-confirm"));
    expect(await screen.findByText("That code didn't work. Check it, or ask for a new one.")).toBeOnTheScreen();
    expect(mockSession.emailChecked).not.toHaveBeenCalled();
  });

  it("no confirmed email: says to email support; Log out works", async () => {
    const user = userEvent.setup();
    mockRpc.mockResolvedValue({ data: { needed: "dormant", email: null } });
    await renderScreen(<EmailCheck />);
    expect(await screen.findByText("This account has no confirmed email. Email hello@cricsplit.com and we'll help.")).toBeOnTheScreen();
    await user.press(screen.getByTestId("log-out"));
    expect(mockSession.signOut).toHaveBeenCalled();
  });
});

describe("Your logins", () => {
  it("lists the logins and ends the other browser; this phone stays logged in", async () => {
    const user = userEvent.setup();
    mockRpc.mockResolvedValue({ data: [login({}), login({ kind: "web", label: "Chrome on Windows", this_one: false })] });
    await renderScreen(<Logins />);
    expect(await screen.findByText("App: OnePlus 12")).toBeOnTheScreen();
    expect(screen.getByText(" (this one)")).toBeOnTheScreen();
    expect(screen.getByText("Browser: Chrome on Windows")).toBeOnTheScreen();
    await user.press(screen.getByTestId("log-out-others-ask"));
    mockRpc.mockResolvedValue({ data: [login({})] });
    await user.press(screen.getByText("Yes, log out the other browser"));
    expect(mockActions.logOutOthers).toHaveBeenCalled();
    expect(await screen.findByText("Done. You're still logged in here.")).toBeOnTheScreen();
    expect(mockSession.signOut).not.toHaveBeenCalled();
    expect(screen.queryByTestId("log-out-others")).toBeNull();
  });

  it("no button when this is the only login", async () => {
    mockRpc.mockResolvedValue({ data: [login({})] });
    await renderScreen(<Logins />);
    await screen.findByText("App: OnePlus 12");
    expect(screen.queryByTestId("log-out-others")).toBeNull();
  });

  it("names several other logins together", async () => {
    mockRpc.mockResolvedValue({ data: [login({}), login({ kind: "web", this_one: false }), login({ kind: null, label: "Unknown", this_one: false })] });
    await renderScreen(<Logins />);
    expect((await screen.findAllByText("Log out your other logins")).length).toBeGreaterThan(0);
  });
});
