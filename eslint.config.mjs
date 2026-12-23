import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // Apostrophes in plain English copy ("don't", "you're") are fine in JSX.
    rules: { "react/no-unescaped-entities": "off" },
  },
  {
    // Browser tests: Playwright's fixture function is called `use`, which isn't a React hook.
    files: ["e2e/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  {
    // The test stand-in server is plain Node (CommonJS).
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    ignores: [
      "e2e/.run/**",
      // The saved design: reference only.
      "docs/**",
      // The mobile app has its own lint (mobile/eslint.config.js).
      "mobile/**",
      "playwright-report/**",
      "test-results/**",
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
