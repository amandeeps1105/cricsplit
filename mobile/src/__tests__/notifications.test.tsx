/**
 * Notifications (W2): announcements not seen yet sit on top under From CricSplit; once seen they join Earlier by date.
 * Opening the screen marks them seen, on this phone (the bell) and in the database (every device).
 */
import { screen, within } from "@testing-library/react-native";
import Notifications from "@/app/notifications";
import { renderScreen } from "../../test/render";

const mockLoad = jest.fn();
jest.mock("@/lib/data", () => ({ loadNotifications: () => mockLoad(), loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null) }));
const mockEverywhere = jest.fn(async (_upto: string) => ({ ok: true }));
jest.mock("@/lib/actions", () => ({ markAllRead: jest.fn(), openNotification: jest.fn(), markAnnouncementsSeenEverywhere: (x: string) => mockEverywhere(x) }));
jest.mock("@/lib/links", () => ({ openSite: jest.fn() }));
const mockSeen = jest.fn(async (_newest: string | null) => {});
jest.mock("@/lib/seen", () => ({ markAnnouncementsSeen: (x: string | null) => mockSeen(x) }));

const item = (o: Record<string, unknown>) => ({ id: "n1", kind: "payment_approved", title: "Payment approved", body: "₹500, Sky Hawks", created_at: "2026-12-02T10:00:00Z", read_at: null, ...o });
const news = (o: Record<string, unknown>) => ({ id: "a1", title: "New: Pay by QR", body: "Save the QR, scan it in your UPI app.", created_at: "2026-12-03T10:00:00Z", showing: true, seen: false, ...o });

describe("Notifications", () => {
  it("an announcement not seen yet comes first, under From CricSplit, and opening marks it seen", async () => {
    mockLoad.mockResolvedValue({ items: [item({})], announcements: [news({})] });
    await renderScreen(<Notifications />);
    const titles = (await screen.findAllByRole("header")).map((h) => h.props.children).filter((t) => typeof t === "string");
    expect(titles.indexOf("From CricSplit")).toBeLessThan(titles.indexOf("New"));
    expect(screen.getByLabelText("New from CricSplit")).toBeOnTheScreen();
    expect(within(screen.getByLabelText("New from CricSplit")).getByText("New: Pay by QR")).toBeOnTheScreen();
    expect(screen.getByText("Now")).toBeOnTheScreen();
    expect(mockSeen).toHaveBeenCalledWith("2026-12-03T10:00:00Z");
    expect(mockEverywhere).toHaveBeenCalledWith("2026-12-03T10:00:00Z");
  });

  it("seen announcements join Earlier, by date, among the read notifications", async () => {
    mockLoad.mockResolvedValue({
      items: [item({ id: "n1", read_at: "2026-12-02T11:00:00Z", created_at: "2026-12-02T10:00:00Z" }), item({ id: "n2", title: "Older one", read_at: "2026-12-01T11:00:00Z", created_at: "2026-11-30T10:00:00Z" })],
      announcements: [news({ seen: true, showing: false, created_at: "2026-12-01T10:00:00Z", title: "Terms updated" })],
    });
    await renderScreen(<Notifications />);
    const earlier = await screen.findByLabelText("Earlier notifications");
    expect(screen.queryByLabelText("New from CricSplit")).toBeNull();
    const order = within(earlier).getAllByText(/Payment approved|Terms updated|Older one/).map((t) => t.props.children);
    expect(order).toEqual(["Payment approved", "Terms updated", "Older one"]);
  });
});
