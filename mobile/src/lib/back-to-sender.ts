import { router } from "expo-router";
import { useCallback, useEffect } from "react";
import { BackHandler } from "react-native";
import { returnToSender } from "./shared-picture";

/**
 * Back on a screen opened by sharing a picture: back to the app he shared it from (Google Pay, WhatsApp), not to whatever CricSplit
 * showed last (owner, 1 Jan 2027). CricSplit itself goes back to where it was, and the picture is dropped as the screen closes.
 * For the phone's own Back as well as the arrow.
 */
export function useBackToSender(on: boolean) {
  const back = useCallback(() => {
    returnToSender();
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  }, []);
  useEffect(() => {
    if (!on) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { back(); return true; });
    return () => sub.remove();
  }, [on, back]);
  return back;
}
