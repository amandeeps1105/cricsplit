import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fireEvent, screen, userEvent } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { TIPS } from "@shared/tips";
import { InfoTip } from "@/components/InfoTip";
import { renderScreen } from "../../test/render";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

describe("ⓘ tips", () => {
  it("every tip on the website is in the app too", () => {
    // Screens and the shared components they use (e.g. the ⓘ in CostEditor).
    const app = [...files(path.join(__dirname, "..", "app")), ...files(path.join(__dirname, "..", "components"))]
      .map((f) => readFileSync(f, "utf8")).join("\n");
    // Not an ⓘ any more on the website either: Form became the "What Form Means" section on Profile (owner, 26 Dec 2026).
    const gone = new Set(["form"]);
    for (const id of Object.keys(TIPS).filter((k) => !gone.has(k))) expect(app).toContain(`<InfoTip id="${id}"`);
  });

  it("opens the website's words, and closes again", async () => {
    const user = userEvent.setup();
    await renderScreen(<InfoTip id="utr" label="the UTR" />);
    await user.press(screen.getByLabelText("What is the UTR?"));
    expect(await screen.findByText(TIPS.utr)).toBeOnTheScreen();
    await user.press(screen.getByLabelText("Close"));
    expect(screen.queryByText(TIPS.utr)).toBeNull();
  });

  it("low on the screen it opens above the ⓘ, all of it in sight", async () => {
    const { height } = Dimensions.get("window");
    await renderScreen(<InfoTip id="stages" label="the stages" />);
    const tapped = { nativeEvent: { pageX: 200, pageY: height - 100, locationX: 10, locationY: 10 } };
    await fireEvent.press(screen.getByLabelText("What is the stages?"), tapped);
    const note = await screen.findByTestId("tip-note-stages");
    const laid = { nativeEvent: { layout: { x: 0, y: 0, width: 288, height: 240 } } };
    await fireEvent(screen.getByText("Draft:"), "layout", laid);
    const { top } = StyleSheet.flatten(screen.getByTestId("tip-note-stages").props.style);
    expect(note).toBeOnTheScreen();
    expect(top + 242).toBeLessThanOrEqual(height - 110);
    expect(top).toBeGreaterThan(0);
  });

  it("shows terms one per line with the closing note", async () => {
    const user = userEvent.setup();
    await renderScreen(<InfoTip id="stages" label="Draft, Collecting, Settled and Archived" />);
    await user.press(screen.getByLabelText("What is Draft, Collecting, Settled and Archived?"));
    expect(await screen.findByText("Draft:")).toBeOnTheScreen();
    expect(screen.getByText(TIPS.stages.note)).toBeOnTheScreen();
  });
});
