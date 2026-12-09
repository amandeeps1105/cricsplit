import { expect, makeTeam, newPerson, test, uid } from "./helpers";

/** 9 Dec 2026: iPhones zoom in (and stay zoomed) when you tap a box writing under 16px. On a phone every box writes at 16px. */

const smallBoxes = (page: import("@playwright/test").Page) => page.evaluate(() =>
  [...document.querySelectorAll<HTMLElement>("input, textarea, select")]
    .filter((el) => !["checkbox", "radio", "range", "file", "hidden"].includes((el as HTMLInputElement).type))
    .map((el) => ({ name: el.getAttribute("name") ?? el.getAttribute("placeholder") ?? el.tagName, px: parseFloat(getComputedStyle(el).fontSize) }))
    .filter((b) => b.px < 16));

test("no text box on a phone writes under 16px, so the iPhone never zooms in", async ({ as }) => {
  // Any box, even one styled small, is 16px on a phone.
  const anon = await as(null);
  await anon.goto("/login");
  await anon.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend",
      '<input id="t1" class="text-sm"><textarea id="t2" class="text-xs"></textarea><select id="t3" class="text-sm"><option>a</option></select>');
  });
  expect(await smallBoxes(anon)).toEqual([]);

  // Real screens with boxes: the team payments page (where Reverse's reason box opens) and the match costs editor.
  const cap = newPerson("Zoom Cap " + uid());
  const { team } = await makeTeam(cap, "Zoom XI " + uid());
  const c = await as(cap);
  for (const path of [`/teams/${team}/payments`, `/teams/${team}`, "/profile"]) {
    await c.goto(path);
    expect(await smallBoxes(c), path).toEqual([]);
  }
});
