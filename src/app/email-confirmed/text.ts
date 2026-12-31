/** What the page after an email link says, by how it went. */
export const TEXT: Record<string, { title: string; body: string; ok: boolean }> = {
  confirmed: {
    ok: true,
    title: "Thank You for Confirming",
    body: "Your email has been changed. You'll see the new one in your Profile the next time you open CricSplit.",
  },
  half: {
    ok: true,
    title: "Thank You for Confirming",
    body: "One more step: tap the link we sent to your other email. Your email will change as soon as both links are confirmed.",
  },
  done: {
    ok: true,
    title: "Thank You",
    body: "If you just confirmed your email, you're done. Open CricSplit and check your Profile: the new email shows there once the change is complete.",
  },
  expired: {
    ok: false,
    title: "This Link Has Expired",
    body: "It's more than an hour old, or a newer link replaced it. Open CricSplit, go to Profile and tap “Send the links again”, then use the new links within an hour.",
  },
  failed: {
    ok: false,
    title: "This Link Didn't Work",
    body: "Open CricSplit, go to Profile and tap “Send the links again”, then use the new links within an hour.",
  },
};
