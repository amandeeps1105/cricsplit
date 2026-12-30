/** Rules the owner's phone taught us (30 Dec 2026), checked over the source so no new screen breaks them. */
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? (f === "__tests__" ? [] : files(p)) : p.endsWith(".tsx") ? [p] : [];
});
const SRC = join(__dirname, "..");

it("a screen that ends in a photo page or sheet runs to the very bottom (no blank strip after it)", () => {
  const bad = files(join(SRC, "app")).filter((f) => {
    const s = readFileSync(f, "utf8");
    return s.split("<PavilionScreen").slice(1).some((part) => {
      const own = part.split("</PavilionScreen>")[0];
      return /<GroundSheet|<PhotoPage/.test(own) && !own.startsWith(" flush");
    });
  });
  expect(bad).toEqual([]);
});

it("see-through glass never uses Android's elevation (it shows through as an octagon)", () => {
  for (const f of ["components/ground.tsx", "components/pavilion.tsx"]) {
    const s = readFileSync(join(SRC, f), "utf8");
    for (const name of ["skyBtn", "skyPill", "board"]) {
      const m = new RegExp(`\\n  ${name}: \\{[^}]*\\}`).exec(s);
      if (m) expect(m[0]).not.toContain("elevation");
    }
  }
});

it("an open section's content adds no space of its own at the edges (Fold gives it; it was there twice)", () => {
  const bad = files(SRC).flatMap((f) => readFileSync(f, "utf8").split(/<Fold\s/).slice(1).filter((part) => {
    const [head] = part.split(/\n\s*</);
    const first = part.slice(head.length).trimStart().split("\n")[0];
    return !/\srows>/.test(head) && /^<View style=\{\{[^}]*padding(Horizontal|)?:/.test(first);
  }).map(() => f));
  expect(bad).toEqual([]);
});

it("no screen uses the old top or the old dark card (the look before Under Lights)", () => {
  const old = [...files(join(SRC, "app")), join(SRC, "components/UpdateRequired.tsx"), join(SRC, "components/PlayerCard.tsx")]
    .filter((f) => /<(HeroHeader|ObsCard)\b/.test(readFileSync(f, "utf8")));
  expect(old).toEqual([]);
});

it("every button shows when it's pressed: Press, or its own look (owner, 30 Dec 2026)", () => {
  // Backdrops, the tab bar's and the sliding tabs' own movement, and the action behind a swiped row.
  const own = ["Popover.tsx", "Sheet.tsx", "Splash.tsx", "SwipeRow.tsx", "TabBar.tsx", "Press.tsx"];
  const bad = files(SRC).filter((f) => !own.some((o) => f.endsWith(o))).flatMap((f) => readFileSync(f, "utf8").split(/<Pressable\b/).slice(1)
    .filter((part) => !/pressed|absoluteFill|accessibilityRole=\{kind\}/.test(part.slice(0, 900))).map((part) => `${f}: ${part.slice(0, 60)}`));
  expect(bad).toEqual([]);
});
