import { appLinkTarget } from "@/lib/bell-link";
import { CONFIG } from "@/lib/config";

/**
 * Links that open the app from outside: a website link (e.g. from WhatsApp) becomes the same
 * screen in the app. The gate in _layout.tsx still decides: logged out → Login first.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return appLinkTarget(path, CONFIG.site) ?? path;
}
