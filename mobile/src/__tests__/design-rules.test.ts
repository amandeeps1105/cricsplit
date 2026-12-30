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
