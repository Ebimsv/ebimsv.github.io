import js from "@eslint/js";
import tsParser from "@typescript-eslint/parser";
import astro from "eslint-plugin-astro";

export default [
  { ignores: ["dist/**", "dist-release/**", ".astro/**", "public/**"] },
  js.configs.recommended,
  ...astro.configs.recommended,
  {
    files: ["**/*.astro"],
    languageOptions: { parserOptions: { parser: tsParser } },
    rules: { "no-undef": "off" },
  },
  {
    files: ["**/*.ts"],
    languageOptions: { parser: tsParser },
    rules: { "no-undef": "off" },
  },
];
