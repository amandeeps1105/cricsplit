/**
 * Day/Night of the public front page only (owner, 31 Dec 2026). Its own name on the device and its own mark on <html>
 * (`data-front="night"`): the portal's Light/Dark (`cs-theme`, `data-theme`) never reads it, nor the other way round.
 * The layout's inline script sets the mark before the first paint, so a saved Night never flashes Day.
 */
const KEY = "cs-front-mode";

export const isNight = () => document.documentElement.dataset.front === "night";

function mark(night: boolean) {
  if (night) document.documentElement.dataset.front = "night"; else delete document.documentElement.dataset.front;
}

/** The choice saved on this device; Day until someone chooses Night. */
export function applySavedMode() {
  try { mark(localStorage.getItem(KEY) === "night"); } catch { /* storage blocked: Day */ }
}

export function chooseMode(night: boolean) {
  mark(night);
  try { localStorage.setItem(KEY, night ? "night" : "day"); } catch { /* it still works for this visit */ }
}
