export interface ActionResult {
  error?: string;
  ok?: boolean;
}

/** Database errors are written for people (see the migration); fall back to a generic message. */
export function friendly(error: { message?: string; code?: string } | null): string {
  const m = error?.message ?? "";
  if (!m || /violates|syntax|relation|column|function .* does not exist|JWT/i.test(m)) {
    return "Something went wrong. Please try again.";
  }
  return m.charAt(0).toUpperCase() + m.slice(1).replace(/\.?$/, ".");
}
