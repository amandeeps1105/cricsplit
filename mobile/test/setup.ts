// Jest setup for the mobile tests: fake phone storage, fonts and browser.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/lib/sentry", () => ({ SENTRY_ON: false, initSentry: () => {}, Sentry: { wrap: (c: unknown) => c } }));
