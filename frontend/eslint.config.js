import js from "@eslint/js";
import globals from "globals";
import hooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const reactPlugin = require("eslint-plugin-react");
export default defineConfig([
  { ignores: ["dist/**", ".wrangler/**"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,mjs,jsx}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ["src/**/*.jsx"],
    plugins: { "react-hooks": hooks, react: reactPlugin },
    rules: {
      "react/jsx-uses-vars": "error",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
]);
