export interface ActionResult {
  error?: string;
  ok?: boolean;
  /** Saved: show it on the button, then open this page (ActionForm). No revalidatePath with it: that would replace the page before the tick is seen. */
  to?: string;
  /** Someone else changed it first (e.g. the player took his payment back): show this and refresh the page. */
  gone?: string;
}

/** Database errors are written for people; shared with the mobile app. */
export { friendly } from "@shared/errors";
