import "server-only";
import { cache } from "react";

/** One note per page being made (React keeps it for that request only; elsewhere, e.g. in a save, it's a new one each time). */
const page = cache(() => ({ unanswered: false }));

/** The database didn't answer, or broke, while this page was being made. */
export function noteUnanswered() {
  page().unanswered = true;
}

/**
 * Call before a page shows what it loaded (owner, 28 Dec 2026). If the database didn't answer, the person gets "Something Went
 * Wrong" with Try Again, never a made-up "₹0", "No teams yet" or a trip to the login page.
 */
export function mustAnswer() {
  if (page().unanswered) throw new Error("The database didn't answer, so this page can't be shown");
}
