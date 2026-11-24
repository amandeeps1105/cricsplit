import { screen, userEvent } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { PRIVACY, TERMS } from "@shared/legal";
import Legal from "@/app/legal/[doc]";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/session", () => ({ useAppSession: () => ({ gate: "home" }) }));
jest.mock("@/lib/data", () => ({ loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null) }));
jest.mock("@/lib/links", () => ({ openSite: jest.fn() }));

describe("Privacy notice and Terms in the app", () => {
  it("shows the website's Privacy notice, every section", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ doc: "privacy" });
    await renderScreen(<Legal />);
    for (const s of PRIVACY.sections) expect(screen.getByText(s.title)).toBeOnTheScreen();
    expect(screen.getByText(/Last updated 23 November 2026/)).toBeOnTheScreen();
  });

  it("links from the Privacy notice to the Terms inside the app", async () => {
    const user = userEvent.setup();
    (useLocalSearchParams as jest.Mock).mockReturnValue({ doc: "privacy" });
    await renderScreen(<Legal />);
    await user.press(screen.getAllByText("Terms of Service").find((x) => x.props.accessibilityRole === "link")!);
    expect(router.push).toHaveBeenCalledWith("/legal/terms");
  });

  it("shows the Terms of Service", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ doc: "terms" });
    await renderScreen(<Legal />);
    for (const s of TERMS.sections) expect(screen.getByText(s.title)).toBeOnTheScreen();
  });
});
