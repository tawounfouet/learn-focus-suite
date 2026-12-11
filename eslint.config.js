import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "coverage",
      "playwright-report",
      "test-results",
      "dist-artifact",
      "dist-live",
      "backend",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      "jsx-a11y": jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // Typographie française : espaces insécables voulues dans les textes (« Bonjour ! », « 75 % »).
      "no-irregular-whitespace": [
        "error",
        { skipStrings: true, skipTemplates: true, skipJSXText: true, skipRegExps: true },
      ],
    },
  },
  {
    // Tests Playwright : `use` est la fonction des fixtures, pas un hook React.
    files: ["e2e/**/*.ts"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  {
    // Composants shadcn/ui générés, fournisseurs de contexte et leurs hooks : ils exportent aussi
    // des constantes et des hooks à côté des composants (sans impact hors rechargement à chaud).
    files: [
      "src/components/ui/**/*.{ts,tsx}",
      "src/session/**/*.tsx",
      "src/components/layout/**/*.tsx",
      "src/app/**/*.tsx",
    ],
    rules: { "react-refresh/only-export-components": "off" },
  },
);
