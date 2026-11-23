import { render, screen, userEvent } from "@testing-library/react-native";
import { WELCOME_SAVE_FAILED } from "@shared/welcome";
import Welcome from "@/app/welcome";

const mockRpc = jest.fn();
const mockRefresh = jest.fn();
jest.mock("@/lib/supabase", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock("@/lib/session", () => ({
  useAppSession: () => ({ me: { id: "p1", fullName: "Player", grade: null, consented: false, upi: null }, refresh: mockRefresh }),
}));

beforeEach(() => {
  mockRpc.mockReset().mockResolvedValue({ data: [], error: null });
  mockRefresh.mockReset().mockResolvedValue(undefined);
});

describe("Welcome", () => {
  it("needs a name, a valid UPI ID if given, and the tick", async () => {
    const user = userEvent.setup();
    await render(<Welcome />);
    await user.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter your name (up to 80 characters).")).toBeOnTheScreen();
    await user.type(screen.getByLabelText("Your name"), "Asha Verma");
    await user.type(screen.getByLabelText("UPI ID"), "asha");
    await user.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/doesn't look right/)).toBeOnTheScreen();
    await user.clear(screen.getByLabelText("UPI ID"));
    await user.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Please tick the box to continue.")).toBeOnTheScreen();
    expect(mockRpc).not.toHaveBeenCalledWith("update_my_profile", expect.anything());
  });

  it("saves, accepts, then refreshes (the layout opens Home)", async () => {
    const user = userEvent.setup();
    await render(<Welcome />);
    await user.type(screen.getByLabelText("Your name"), "Asha Verma");
    await user.press(screen.getByRole("checkbox"));
    expect(screen.getByRole("checkbox")).toBeChecked();
    await user.press(screen.getByRole("button", { name: "Continue" }));
    expect(mockRpc).toHaveBeenCalledWith("update_my_profile", { p_full_name: "Asha Verma", p_upi_id: "" });
    expect(mockRpc).toHaveBeenCalledWith("accept_history_visibility");
    expect(mockRefresh).toHaveBeenCalled();
  });

  it("a database refusal shows the website's message", async () => {
    mockRpc.mockImplementation(async (fn: string) => (fn === "update_my_profile" ? { error: { message: "x" } } : { data: [], error: null }));
    const user = userEvent.setup();
    await render(<Welcome />);
    await user.type(screen.getByLabelText("Your name"), "Asha");
    await user.press(screen.getByRole("checkbox"));
    await user.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(WELCOME_SAVE_FAILED)).toBeOnTheScreen();
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
