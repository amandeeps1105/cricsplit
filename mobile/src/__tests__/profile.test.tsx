import { router } from "expo-router";
import { act, fireEvent, screen, userEvent } from "@testing-library/react-native";
import Profile from "@/app/(tabs)/profile";
import { renderScreen } from "../../test/render";

const mockActions = { setPushGroup: jest.fn(async () => ({ ok: true })), saveProfile: jest.fn(), sendConfirmCode: jest.fn(), checkConfirmCode: jest.fn(), uploadAvatar: jest.fn(), removeAvatar: jest.fn(), setEmail: jest.fn() };
jest.mock("@/lib/actions", () => new Proxy({}, { get: (_t, k: string) => (...a: unknown[]) => (mockActions as Record<string, jest.Mock>)[k](...a) }));
jest.mock("@/lib/links", () => ({ openSite: jest.fn(), emailSupport: jest.fn() }));
jest.mock("@/lib/session", () => ({ useAppSession: () => ({ signOut: jest.fn(), refresh: jest.fn(async () => {}) }) }));
const mockProfile = jest.fn();
jest.mock("@/lib/data", () => ({ loadProfile: () => mockProfile(), loadEmailVerify: () => Promise.resolve(true), loadPushOff: async () => ["cricsplit"] }));

const profile = (upi: string | null) => ({
  id: "me", full_name: "Amandeep Singh", avatar_url: null, player_types: ["bowler"], pay_grade: "A+", dues_count: 7, on_time_pct: 100,
  avg_days_to_pay: 0.4, deletion_requested_at: null, upi_full: upi, upi_masked: upi ? "am••••@okaxis" : null, phone: "919205701105",
  email: null, email_confirmed: false, streak: 4, upi: { code_needed: !!upi, confirmed: false },
  email_pending: null as string | null, email_trust: {} as { fresh?: boolean },
});

beforeEach(() => {
  for (const f of Object.values(mockActions)) f.mockReset().mockResolvedValue({ ok: true });
});

describe("Profile", () => {
  it("Notifications: four groups to switch, Account safety always on (0.6.0)", async () => {
    const user = userEvent.setup();
    mockProfile.mockResolvedValue(profile("am@okhdfc"));
    await renderScreen(<Profile />);
    await user.press(await screen.findByTestId("fold-push-head"));
    expect(await screen.findByTestId("push-payments")).toHaveProp("value", true);
    expect(screen.getByTestId("push-cricsplit")).toHaveProp("value", false);
    expect(screen.getByTestId("push-account")).toHaveProp("disabled", true);
    await act(async () => { fireEvent(screen.getByTestId("push-payments"), "valueChange", false); });
    expect(mockActions.setPushGroup).toHaveBeenCalledWith("payments", false);
  });

  it("shows the Form card", async () => {
    mockProfile.mockResolvedValue(profile(null));
    await renderScreen(<Profile />);
    // On the photo: Form (a link to What Form Means), the streak, and the record on the strip.
    expect(await screen.findByText("Last 4 matches paid on time")).toBeOnTheScreen();
    expect(screen.getByText("100%")).toBeOnTheScreen();
    expect(screen.getByText("Same day")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("form-link"));
    expect(await screen.findByTestId("form-list")).toBeOnTheScreen();
  });

  it("Log Out and Delete Account are behind the three dots", async () => {
    mockProfile.mockResolvedValue(profile(null));
    await renderScreen(<Profile />);
    const more = await screen.findByTestId("more-menu");
    expect(screen.queryByTestId("log-out")).toBeNull();
    await fireEvent.press(more);
    expect(await screen.findByTestId("log-out")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("delete-account"));
    expect(router.push).toHaveBeenCalledWith("/account/delete");
  });

  it("Light/Dark: the pill moves the moment it's tapped, before the new colours redraw (owner, 17 Dec)", async () => {
    mockProfile.mockResolvedValue(profile(null));
    await renderScreen(<Profile />);
    await fireEvent.press(await screen.findByTestId("fold-appearance-head"));
    await fireEvent.press(await screen.findByTestId("theme-dark"));
    expect(screen.getByTestId("theme-dark").props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(screen.getByTestId("theme-auto").props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(screen.getByText("Always dark. Saved on this device.")).toBeOnTheScreen();
  });

  it("a first UPI ID saves straight away, through our server", async () => {
    const user = userEvent.setup();
    mockProfile.mockResolvedValue(profile(null));
    await renderScreen(<Profile />);
    await fireEvent.press(await screen.findByTestId("fold-details-head"));
    await user.type(await screen.findByLabelText("UPI ID"), "aman@okaxis");
    expect(screen.queryByTestId("confirm-its-you")).not.toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Save changes" }));
    expect(mockActions.saveProfile).toHaveBeenCalledWith({ fullName: "Amandeep Singh", upiId: "aman@okaxis", playerTypes: ["bowler"] });
    expect(await screen.findByText("Saved.")).toBeOnTheScreen();
  });

  it("changing a saved UPI ID needs a WhatsApp code first, sent with the bot check answer (4p)", async () => {
    const user = userEvent.setup();
    (globalThis as { mockBotCheckReply?: string }).mockBotCheckReply = JSON.stringify({ token: "tok-1" });
    mockProfile.mockResolvedValue(profile("aman@okaxis"));
    await renderScreen(<Profile />);
    await fireEvent.press(await screen.findByTestId("fold-details-head"));
    const field = await screen.findByLabelText("UPI ID");
    await user.clear(field);
    await user.type(field, "other@okicici");
    expect(screen.getByText(/Changing your UPI ID needs a WhatsApp code/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await user.press(screen.getByRole("button", { name: "Send code on WhatsApp" }));
    expect(mockActions.sendConfirmCode).toHaveBeenCalledWith("919205701105", "tok-1");
    delete (globalThis as { mockBotCheckReply?: string }).mockBotCheckReply;
    await user.type(await screen.findByLabelText("Enter the code to change your UPI ID"), "123456");
    await user.press(screen.getByRole("button", { name: "Confirm" }));
    expect(mockActions.checkConfirmCode).toHaveBeenCalledWith("919205701105", "123456");
    expect(await screen.findByText("Confirmed it's you. Save within 10 minutes.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("a case-only change isn't a change", async () => {
    const user = userEvent.setup();
    mockProfile.mockResolvedValue(profile("aman@okaxis"));
    await renderScreen(<Profile />);
    await fireEvent.press(await screen.findByTestId("fold-details-head"));
    const field = await screen.findByLabelText("UPI ID");
    await user.clear(field);
    await user.type(field, "Aman@OKAXIS");
    expect(screen.queryByTestId("confirm-its-you")).not.toBeOnTheScreen();
  });

  it("adding an email needs a WhatsApp code first, then sends the link", async () => {
    const user = userEvent.setup();
    mockProfile.mockResolvedValue(profile(null));
    await renderScreen(<Profile />);
    await fireEvent.press(await screen.findByTestId("fold-login-head"));
    await user.press(await screen.findByTestId("email-edit"));
    expect(screen.getByText(/Adding your email needs a WhatsApp code first/)).toBeOnTheScreen();
    await user.press(screen.getByTestId("confirm-send"));
    expect(mockActions.sendConfirmCode).toHaveBeenCalledWith("919205701105", undefined);
    await user.type(screen.getByTestId("confirm-code"), "123456");
    await user.press(screen.getByTestId("confirm-check"));
    await user.type(await screen.findByTestId("new-email"), "aman@example.com");
    await user.press(screen.getByTestId("email-send"));
    expect(mockActions.setEmail).toHaveBeenCalledWith("aman@example.com", null);
  });
});
