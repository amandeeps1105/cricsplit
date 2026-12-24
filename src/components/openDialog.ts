/**
 * Opens a pop-up or sheet with the pop-up itself selected. Left alone, the browser selects the first line in it and may draw the
 * keyboard outline around it, which looked like a border (owner, 24 Dec 2026). Tab still goes to the first line, with its outline.
 * Give the <dialog> `tabIndex={-1}` and `outline-none`.
 */
export function openDialog(d: HTMLDialogElement | null) {
  if (!d || d.open) return;
  d.showModal();
  d.focus({ preventScroll: true });
}
