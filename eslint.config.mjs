import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  { ignores: [".next/**", "node_modules/**", "data/**", "coverage/**", "site/**", ".codegraph/**", ".tmp/**", "research/**"] },
  ...nextVitals,
  ...nextTypescript,
  {
    name: "pot/no-fixture-fallback-in-src",
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/fixtures/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/fixtures/*", "**/fixtures/*"],
              message: "Production code must never import demo/synthetic fixtures; missing live data must remain degraded or empty.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "pot/source-adapters-use-shared-http",
    files: ["src/lib/sources/**/*.{ts,tsx}"],
    ignores: ["src/lib/sources/http.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message: "Source adapters must use the shared HTTP helper in src/lib/sources/http.ts (User-Agent, retry/backoff, raw excerpts).",
        },
      ],
    },
  },
  {
    name: "pot/ui-layering-boundaries",
    files: ["src/app/**/page.tsx", "src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "pg", message: "UI pages and components must not import Postgres drivers directly." },
            { name: "fs", message: "UI pages and components must not read the filesystem directly; use src/lib helpers." },
            { name: "node:fs", message: "UI pages and components must not read the filesystem directly; use src/lib helpers." },
            { name: "fs/promises", message: "UI pages and components must not read the filesystem directly; use src/lib helpers." },
            { name: "node:fs/promises", message: "UI pages and components must not read the filesystem directly; use src/lib helpers." },
            { name: "child_process", message: "UI pages and components must not spawn child processes." },
            { name: "node:child_process", message: "UI pages and components must not spawn child processes." },
            { name: "@/lib/db/client", message: "UI pages and components must not access the DB client directly." },
            { name: "@/lib/db/postgresStore", message: "UI pages and components must not write to Postgres directly." },
            { name: "@/lib/db/researchStore", message: "UI pages and components must not access low-level research store internals directly." },
            { name: "@/lib/db/postgresPull", message: "UI pages and components must not pull from Postgres directly." },
            { name: "@/lib/sources/poe2scout", message: "UI pages and components must not import raw source adapters." },
            { name: "@/lib/sources/poeNinja", message: "UI pages and components must not import raw source adapters." },
            { name: "@/lib/sources/poe2db", message: "UI pages and components must not import raw source adapters." },
            { name: "@/lib/sources/http", message: "UI pages and components must not call source HTTP helpers directly." },
            { name: "@/lib/strategies/triangularArbitrage", message: "Strategy math belongs in src/lib/strategies, not UI pages/components." },
            { name: "@/lib/strategies/recipe3to1", message: "Strategy math belongs in src/lib/strategies, not UI pages/components." },
            { name: "@/lib/strategies/crossCurrencyFlip", message: "Strategy math belongs in src/lib/strategies, not UI pages/components." },
            { name: "@/lib/market/wear", message: "Fee and wear math belongs in src/lib/market, not UI pages/components." },
          ],
          patterns: [
            {
              group: ["@/lib/fixtures/*", "**/fixtures/*"],
              message: "Production code must never import demo/synthetic fixtures.",
            },
            {
              group: ["@/lib/prediction/*"],
              message: "Prediction math belongs in src/lib/prediction, not UI pages/components.",
            },
          ],
        },
      ],
    },
  },
  {
    name: "pot/no-local-db-in-production-refresh-routes",
    files: ["src/app/api/cron/**/*.{ts,tsx}", "src/app/api/refresh/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.object.name='process'][object.property.name='env'][property.name='POT_LOCAL_DATABASE_URL']",
          message: "Production refresh/cron routes must never read POT_LOCAL_DATABASE_URL.",
        },
        {
          selector: "Literal[value='POT_LOCAL_DATABASE_URL']",
          message: "Production refresh/cron routes must never reference POT_LOCAL_DATABASE_URL.",
        },
      ],
    },
  },
  {
    name: "pot/no-private-game-credentials-or-public-secrets",
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/POESESSID/i]",
          message: "Never embed or reference POESESSID or private game session cookies.",
        },
        {
          selector: "Identifier[name=/^POESESSID$/i]",
          message: "Never embed or reference POESESSID or private game session cookies.",
        },
        {
          selector: "MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/^NEXT_PUBLIC_.*(SECRET|TOKEN|DATABASE_URL|PASSWORD)/i]",
          message: "Secrets, tokens, and database URLs must never be exposed via NEXT_PUBLIC_* variables.",
        },
      ],
    },
  },
];

export default eslintConfig;
