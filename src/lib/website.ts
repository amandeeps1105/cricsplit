/**
 * The public pages have two looks (owner, 31 Dec 2026): the app's own, for logged-in players anywhere and for every phone, and the
 * website's (src/app/site, src/components/site), for logged-out visitors on a computer or tablet. Same address, same words.
 * The middleware shows the website's by handing the request to /site/…; the address in the browser doesn't change.
 */
const PAGES = ["/help", "/terms", "/privacy", "/licences", "/login", "/email-confirmed", "/account/confirm-change"];

/** Phones say "Mobile" in their name; so do older iPads, which get the website's look all the same. */
export const isPhone = (userAgent: string | null) => /Mobi/i.test(userAgent ?? "") && !/iPad/.test(userAgent ?? "");

/** Where the website's version of a page is, or null when there is none or the visitor is on a phone. Only ask for someone logged out. */
export function websitePath(path: string, userAgent: string | null): string | null {
  if (isPhone(userAgent)) return null;
  return PAGES.includes(path) || /^\/(check|join)\/[^/]+$/.test(path) ? `/site${path}` : null;
}
