// Jest setup for the mobile tests: fake phone storage, fonts and browser.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/lib/sentry", () => ({ SENTRY_ON: false, initSentry: () => {}, Sentry: { wrap: (c: unknown) => c } }));
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
  return { router, useRouter: () => router, useLocalSearchParams: jest.fn(() => ({})), useSegments: () => [] };
});
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: "jpeg" } }));
jest.mock("@expo/vector-icons/Ionicons", () => {
  const { Text } = require("react-native");
  return function Ionicons({ name }: { name: string }) { return <Text>{`[${name}]`}</Text>; };
});
