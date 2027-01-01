import { appLinkTarget } from "@/lib/bell-link";
import { CONFIG } from "@/lib/config";
import { isShareLink, receiveShared } from "@/lib/shared-picture";

/**
 * Links that open the app from outside: a website link (e.g. from WhatsApp) becomes the same
 * screen in the app. The gate in _layout.tsx still decides: logged out → Login first.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  // A screenshot shared from another app: taken at once, even before the login, and it waits there.
  if (isShareLink(path)) {
    void receiveShared();
    return "/shared";
  }
  return appLinkTarget(path, CONFIG.site) ?? path;
}
