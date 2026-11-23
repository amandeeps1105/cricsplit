export interface ActionResult {
  error?: string;
  ok?: boolean;
}

/** Database errors are written for people; shared with the mobile app. */
export { friendly } from "@shared/errors";
