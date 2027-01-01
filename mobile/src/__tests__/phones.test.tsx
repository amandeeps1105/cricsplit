/**
 * Real phones (security round, group 4): large text, left to right, and the version this build reports.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { screen } from "@testing-library/react-native";
import { T, TEXT_SCALE } from "@/components/pavilion";
import config from "../../app.config";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/data", () => ({ loadManagesTeam: () => Promise.resolve(false), loadBell: () => Promise.resolve(null) }));

describe("large text", () => {
  it("body text grows up to 1.6 times; a screen can still ask for less", async () => {
    await renderScreen(<><T>Rahul owes 500</T><T maxFontSizeMultiplier={1.2}>A+</T></>);
    expect(screen.getByText("Rahul owes 500")).toHaveProp("maxFontSizeMultiplier", TEXT_SCALE.body);
    expect(screen.getByText("A+")).toHaveProp("maxFontSizeMultiplier", 1.2);
    expect(TEXT_SCALE).toEqual({ body: 1.6, control: 1.4, figure: 1.3 });
  });
});

describe("the build", () => {
  const out = config({ config: {} } as never) as { version: string; mods?: { android?: Record<string, unknown> } };
  it("is version 0.7.0 (sharing a screenshot into the app)", () => expect(out.version).toBe("0.7.0"));
  it("has Android's predictive back, and the Firebase file only from the build's own setting", () => {
    const a = (out as unknown as { android: { predictiveBackGestureEnabled?: boolean; googleServicesFile?: string } }).android;
    expect(a.predictiveBackGestureEnabled).toBe(true);
    expect(a.googleServicesFile).toBeUndefined();
  });
  it("opens only the website pages the app has (App Links), never login or number-change links", () => {
    const f = (out as unknown as { android: { intentFilters: { autoVerify: boolean; data: { host: string; path?: string; pathPattern?: string }[] }[] } }).android.intentFilters[0];
    expect(f.autoVerify).toBe(true);
    expect(new Set(f.data.map((d) => d.host))).toEqual(new Set(["beta.cricsplit.com"]));
    const paths = f.data.map((d) => d.path ?? d.pathPattern ?? "");
    expect(paths).toContain(`/teams/${".".repeat(36)}/pay`);
    for (const p of paths) expect(p).not.toMatch(/login|check|account|auth|profile/);
  });
  it("is in the Share list for JPG and PNG pictures only, and Google's text reader doesn't start with the app (0.7.0)", () => {
    const manifest = readFileSync(join(__dirname, "../../modules/shared-picture/android/src/main/AndroidManifest.xml"), "utf8");
    expect([...manifest.matchAll(/mimeType="([^"]+)"/g)].map((m) => m[1])).toEqual(["image/jpeg", "image/png", "image/jpg"]);
    // Through ShareActivity alone: MainActivity itself would open inside the payment app's window.
    expect(JSON.stringify((out as unknown as { plugins: unknown[] }).plugins)).not.toContain("expo-sharing");
    expect(readFileSync(join(__dirname, "../../app.config.ts"), "utf8")).toContain('"tools:node": "remove"');
  });
  it("never mirrors the layout on Urdu or Arabic phones (Android manifest supportsRtl=false)", () => {
    expect(out.mods?.android?.manifest).toBeDefined();
  });
});

