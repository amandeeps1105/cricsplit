import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { APP_INFO } from "@shared/app";
import { CONFIG } from "./config";

/** Opens a page of the website (Terms, Privacy, everything not in the app yet) in the phone's browser. */
export function openSite(path: string) {
  return WebBrowser.openBrowserAsync(`${CONFIG.site}${path}`).catch(() => Linking.openURL(`${CONFIG.site}${path}`));
}

export function emailSupport() {
  return Linking.openURL(`mailto:${APP_INFO.supportEmail}`);
}
