/**
 * The login check (security round, group 2) and the hold strip (group 3a), in the app's session
 * (src/lib/session.tsx): right after logging in and each time the app comes back to the front.
 */
import { act, render, screen } from "@testing-library/react-native";
import { AppState, Text } from "react-native";
import { HoldStrip } from "@/components/HoldStrip";
import { SessionProvider, useAppSession } from "@/lib/session";

const mockApi = jest.fn();
const mockRpc = jest.fn();
const mockSignOut = jest.fn();
jest.mock("@/lib/api", () => ({ api: (...a: unknown[]) => mockApi(...a) }));
jest.mock("@/lib/config", () => ({ CONFIG: { platform: "android", version: "1.0.0", site: "https://beta.cricsplit.com" } }));
jest.mock("@/lib/supabase", () => {
  const session = { user: { id: "u1" }, access_token: "t" };
  const table = { select: () => table, eq: () => table, maybeSingle: async () => ({ data: null, error: null }),
    single: async () => ({ data: { id: "p1", full_name: "Amandeep Singh", pay_grade: null, history_consent_at: "2026-11-01" } }) };
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        signOut: (...a: unknown[]) => mockSignOut(...a),
      },
      from: () => table,
      rpc: (...a: unknown[]) => mockRpc(...a),
    },
  };
});

let appStateListener: ((s: string) => void) | null = null;
beforeEach(() => {
  mockApi.mockReset().mockResolvedValue({ ended: false, check: null });
  mockSignOut.mockReset().mockResolvedValue({ error: null });
  mockRpc.mockReset().mockImplementation(async (fn: string) => {
    if (fn === "me") return { data: "p1" };
    if (fn === "my_standing") return { data: [] };
    return { data: [] };
  });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e, fn) => {
    appStateListener = fn as (s: string) => void;
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
});

function Show() {
  const s = useAppSession();
  return <Text testID="gate">{`${s.gate} ${s.emailCheck ?? "-"}`}</Text>;
}
const renderSession = () => render(<SessionProvider><Show /><HoldStrip /></SessionProvider>);

describe("the login check", () => {
  it("runs right away, and the player carries on", async () => {
    await renderSession();
    expect(await screen.findByText("home -")).toBeOnTheScreen();
    expect(mockApi).toHaveBeenCalledWith("/api/v1/account/session", { method: "POST" });
    expect(mockRpc).toHaveBeenCalledWith("touch_last_seen");
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("a login that has ended (another phone, 'log out the others', a ban) signs out on this phone only", async () => {
    mockApi.mockResolvedValue({ ended: true });
    await renderSession();
    await act(async () => {});
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("a login the server no longer accepts (401) signs out too, with no message", async () => {
    mockApi.mockResolvedValue({ error: "Please log in again.", status: 401 });
    await renderSession();
    await act(async () => {});
    expect(mockSignOut).toHaveBeenCalled();
  });

  it("no internet never locks anyone out", async () => {
    mockApi.mockResolvedValue({ error: "You're offline, so this wasn't saved. Check your internet and try again." });
    await renderSession();
    expect(await screen.findByText("home -")).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("a number unused for 6 months goes to the email code first", async () => {
    mockApi.mockResolvedValue({ ended: false, check: "dormant" });
    mockRpc.mockImplementation(async (fn: string) => ({ data: fn === "me" ? null : [] }));
    await renderSession();
    expect(await screen.findByText("email-check dormant")).toBeOnTheScreen();
  });

  it("an admin's login is told to ask for the email code before the admin screens", async () => {
    mockApi.mockResolvedValue({ ended: false, check: "admin" });
    await renderSession();
    expect(await screen.findByText("home admin")).toBeOnTheScreen();
  });

  it("checks again when the app comes back to the front", async () => {
    await renderSession();
    await screen.findByText("home -");
    mockApi.mockResolvedValue({ ended: true });
    await act(async () => { appStateListener?.("active"); });
    expect(mockApi).toHaveBeenCalledTimes(2);
    expect(mockSignOut).toHaveBeenCalled();
  });
});

describe("the hold strip", () => {
  it("shows while CricSplit has the account on hold, with the website's words", async () => {
    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === "me") return { data: "p1" };
      if (fn === "my_standing") return { data: [{ state: "held", until: "2026-12-17T10:00:00Z" }] };
      return { data: [] };
    });
    await renderSession();
    expect(await screen.findByTestId("hold-strip")).toBeOnTheScreen();
    expect(screen.getByText(/Your account is on hold until 17 Dec 2026\. You can still see your teams and pay what you owe\. To appeal, email/))
      .toBeOnTheScreen();
  });

  it("isn't there otherwise", async () => {
    await renderSession();
    await screen.findByText("home -");
    expect(screen.queryByTestId("hold-strip")).toBeNull();
  });
});
