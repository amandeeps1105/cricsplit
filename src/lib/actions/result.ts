export interface ActionResult {
  error?: string;
  ok?: boolean;
  /** Someone else changed it first (e.g. the player took his payment back): show this and refresh the page. */
  gone?: string;
}

/** Database errors are written for people; shared with the mobile app. */
export { friendly } from "@shared/errors";
