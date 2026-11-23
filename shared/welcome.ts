import { UPI_PATTERN } from "./profile";

/** The Welcome step's checks (the database checks again). Returns the message to show, or null if fine. */
export function welcomeError(input: { name: string; upi: string; consent: boolean }): string | null {
  const name = input.name.trim();
  const upi = input.upi.trim();
  if (name.length < 1 || name.length > 80) return "Enter your name (up to 80 characters).";
  if (upi && !UPI_PATTERN.test(upi)) return "That UPI ID doesn't look right. It should look like name@okaxis.";
  if (!input.consent) return "Please tick the box to continue.";
  return null;
}

export const WELCOME_SAVE_FAILED = "We couldn't save your details. Please try again.";
