import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { screen, userEvent } from "@testing-library/react-native";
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

  it("shows terms one per line with the closing note", async () => {
    const user = userEvent.setup();
    await renderScreen(<InfoTip id="stages" label="Draft, Collecting, Settled and Archived" />);
    await user.press(screen.getByLabelText("What is Draft, Collecting, Settled and Archived?"));
    expect(await screen.findByText("Draft:")).toBeOnTheScreen();
    expect(screen.getByText(TIPS.stages.note)).toBeOnTheScreen();
  });
});
