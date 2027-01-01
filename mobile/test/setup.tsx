// Jest setup for the mobile tests: fake phone storage, fonts and browser.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@react-native-community/netinfo", () => require("@react-native-community/netinfo/jest/netinfo-mock.js"));
jest.mock("expo-blur", () => {
  const { View } = jest.requireActual("react-native");
  return { BlurView: View, BlurTargetView: View };
});
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/lib/sentry", () => ({ SENTRY_ON: false, initSentry: () => {}, Sentry: { wrap: (c: unknown) => c, captureException: jest.fn() } }));
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), canGoBack: jest.fn(() => true) };
  const { Text } = require("react-native");
  // <Redirect> shows where it would go, so a test can check it.
  const Redirect = ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>;
  // A screen counts as in view once it's shown (the tab bar's Android blur target, PavilionScreen).
  const useFocusEffect = (cb: () => void | (() => void)) => require("react").useEffect(cb, [cb]);
  return { router, Redirect, useRouter: () => router, useLocalSearchParams: jest.fn(() => ({})), useSegments: () => [], usePathname: () => "/", useFocusEffect };
});
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: "jpeg" } }));

// Safe areas: the library's own test values (no native module in jest).
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

jest.mock("@react-native-community/datetimepicker", () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));

// Speed timings only go to the database from the admin's phone; never in tests.
jest.mock("@/lib/speed", () => ({ useScreenTiming: () => {}, noteTap: () => {}, resetSpeed: () => {}, logTiming: () => {}, APP_STARTED_AT: 0 }));

// The login bot check's web page: by default it reports "switched off" as soon as it
// loads. A test can set globalThis.mockBotCheckReply to hand back a token instead.
jest.mock("react-native-webview", () => {
  const { useEffect } = require("react");
  const { View } = require("react-native");
  const WebView = ({ onMessage }: { onMessage?: (e: { nativeEvent: { data: string } }) => void }) => {
    useEffect(() => {
      const reply = (globalThis as { mockBotCheckReply?: string }).mockBotCheckReply ?? JSON.stringify({ off: true });
      onMessage?.({ nativeEvent: { data: reply } });
    }, [onMessage]);
    return <View testID="webview" />;
  };
  return { WebView };
});

// Paying by QR: the QR is drawn as a plain view (its link kept on testID-able props), the picture
// capture hands back a file, and saving to Photos is granted unless a test says otherwise.
jest.mock("react-native-qrcode-svg", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: ({ value }: { value: string }) => <View testID="qr-code" accessibilityHint={value} /> };
});
jest.mock("react-native-view-shot", () => ({ captureRef: jest.fn(() => Promise.resolve("file:///tmp/qr.png")) }));
jest.mock("expo-media-library", () => ({
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true })),
  Asset: { create: jest.fn(() => Promise.resolve({})) },
}));

// Button taps vibrate lightly on phones; in tests they just record the call.
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));

// Push notifications (0.6.0): no phone here. Nothing is allowed, nothing is sent.
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[test]" })),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponseAsync: jest.fn(async () => {}),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
