// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  // Apostrophes in plain English copy ("don't", "you're") are fine in JSX (same as the website).
  { rules: { "react/no-unescaped-entities": "off" } },
  { files: ["test/**", "**/*.test.ts", "**/*.test.tsx"], languageOptions: { globals: { describe: "readonly", it: "readonly", test: "readonly", expect: "readonly", beforeEach: "readonly", afterEach: "readonly", beforeAll: "readonly", afterAll: "readonly", jest: "readonly" } },
    rules: { "@typescript-eslint/no-require-imports": "off" } },
  // The browser-preview tools run in Node.
  { files: ["preview/**"], languageOptions: { globals: { Buffer: "readonly", process: "readonly" } } },
  // preview/ is a dev tool run with the website's packages (playwright, sharp): see preview/README.md.
  { ignores: ["dist/*", ".expo/*", "node_modules/*", "preview/*"] },
]);
