import { render, screen, userEvent } from "@testing-library/react-native";
import { LOGIN_TEXT, SIGNUPS_PAUSED } from "@shared/login";
import Login from "@/app/login";
import { setSplashState } from "@/lib/splash";

const mockAuth = { signInWithOtp: jest.fn(), verifyOtp: jest.fn() };
const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { auth: { signInWithOtp: (...a: unknown[]) => mockAuth.signInWithOtp(...a), verifyOtp: (...a: unknown[]) => mockAuth.verifyOtp(...a) }, rpc: (...a: unknown[]) => mockRpc(...a) } }));

beforeEach(() => {
  setSplashState("done");
  delete (globalThis as { mockBotCheckReply?: string }).mockBotCheckReply;
  mockAuth.signInWithOtp.mockReset().mockResolvedValue({ error: null });
  mockAuth.verifyOtp.mockReset().mockResolvedValue({ error: null });
  mockRpc.mockReset().mockResolvedValue({ data: true, error: null });
});

async function enterNumber(number: string) {
  const user = userEvent.setup();
  await render(<Login />);
  await user.type(screen.getByLabelText("Mobile number"), number);
  await user.press(screen.getByRole("button", { name: "Send code on WhatsApp" }));
  return user;
}

describe("Login", () => {
  it("the number box doesn't open the keyboard by itself on first render", async () => {
    await render(<Login />);
    expect(screen.getByLabelText("Mobile number").props.autoFocus).toBeFalsy();
  });

  it("Send code is off until a number is typed", async () => {
    await render(<Login />);
    expect(screen.getByRole("button", { name: "Send code on WhatsApp" })).toBeDisabled();
  });

  it("a short number is refused without asking Supabase", async () => {
    await enterNumber("98765");
    expect(await screen.findByText(LOGIN_TEXT.badNumber)).toBeOnTheScreen();
    expect(mockAuth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("10 digits means +91; then the code screen with the WhatsApp note", async () => {
    await enterNumber("98765 43210");
    expect(mockAuth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210" });
    expect(await screen.findByLabelText("Enter the code sent to +91 9876543210")).toBeOnTheScreen();
    expect(screen.getByText(/It's on WhatsApp from CricSplit \(\+91 92057 01105\)/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: /Resend in \d+s/ })).toBeDisabled();
  });

  it("bot check switched off: no answer is sent, and the check isn't shown", async () => {
    await enterNumber("9876543210");
    expect(mockAuth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210" });
    expect(screen.queryByTestId("bot-check")).toBeNull();
  });

  it("bot check on: its answer goes with the code request, and a fresh one is fetched", async () => {
    (globalThis as { mockBotCheckReply?: string }).mockBotCheckReply = JSON.stringify({ token: "tok-1" });
    await enterNumber("9876543210");
    expect(mockAuth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210", options: { captchaToken: "tok-1" } });
    expect(screen.getByTestId("bot-check")).toBeOnTheScreen();
  });

  it("bot check failed: Supabase refuses and the player is told", async () => {
    (globalThis as { mockBotCheckReply?: string }).mockBotCheckReply = JSON.stringify({ token: null });
    mockAuth.signInWithOtp.mockResolvedValue({ error: { status: 400, message: "captcha protection: request disallowed" } });
    await enterNumber("9876543210");
    expect(mockAuth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210", options: { captchaToken: "" } });
    expect(await screen.findByText(LOGIN_TEXT.botCheck)).toBeOnTheScreen();
  });

  it("too many attempts", async () => {
    mockAuth.signInWithOtp.mockResolvedValue({ error: { status: 429, message: "rate" } });
    await enterNumber("9876543210");
    expect(await screen.findByText(LOGIN_TEXT.tooMany)).toBeOnTheScreen();
  });

  it("sign-ups paused (asks signups_open)", async () => {
    mockAuth.signInWithOtp.mockResolvedValue({ error: { status: 500, message: "Database error saving new user" } });
    mockRpc.mockResolvedValue({ data: false, error: null });
    await enterNumber("9876543210");
    expect(await screen.findByText(SIGNUPS_PAUSED)).toBeOnTheScreen();
    expect(mockRpc).toHaveBeenCalledWith("signups_open");
  });

  it("a number on a 7-day hold", async () => {
    mockAuth.signInWithOtp.mockResolvedValue({ error: { status: 500, message: "Database error saving new user" } });
    await enterNumber("9876543210");
    expect(await screen.findByText(LOGIN_TEXT.held)).toBeOnTheScreen();
  });

  it("wrong code, then the right one", async () => {
    const user = await enterNumber("9876543210");
    const code = await screen.findByLabelText(/Enter the code sent to/);
    expect(screen.getByRole("button", { name: "Log in" })).toBeDisabled();
    mockAuth.verifyOtp.mockResolvedValueOnce({ error: { message: "Token has expired or is invalid" } });
    await user.type(code, "111111");
    await user.press(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText(LOGIN_TEXT.wrongCode)).toBeOnTheScreen();
    await user.clear(code);
    await user.type(code, "123456");
    await user.press(screen.getByRole("button", { name: "Log in" }));
    expect(mockAuth.verifyOtp).toHaveBeenLastCalledWith({ phone: "+919876543210", token: "123456", type: "sms" });
  });

  it("Change number goes back", async () => {
    const user = await enterNumber("9876543210");
    await user.press(await screen.findByRole("button", { name: "Change number" }));
    expect(screen.getByLabelText("Mobile number")).toBeOnTheScreen();
  });
});
