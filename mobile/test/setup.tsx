// Jest setup for the mobile tests: fake phone storage, fonts and browser.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/lib/sentry", () => ({ SENTRY_ON: false, initSentry: () => {}, Sentry: { wrap: (c: unknown) => c } }));
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), canGoBack: jest.fn(() => true) };
  const { Text } = require("react-native");
  // <Redirect> shows where it would go, so a test can check it.
  const Redirect = ({ href }: { href: string }) => <Text testID="redirect">{href}</Text>;
  return { router, Redirect, useRouter: () => router, useLocalSearchParams: jest.fn(() => ({})), useSegments: () => [] };
});
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: "jpeg" } }));

// Safe areas: the library's own test values (no native module in jest).
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

jest.mock("@react-native-community/datetimepicker", () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));

// Speed timings only go to the database from the admin's phone; never in tests.
jest.mock("@/lib/speed", () => ({ useScreenTiming: () => {}, noteTap: () => {}, resetSpeed: () => {}, logTiming: () => {}, APP_STARTED_AT: 0 }));
