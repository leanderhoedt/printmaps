import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Approved design prototypes, brand tooling and review evidence are not application code.
    "docs/**",
    "playwright-report/**",
    "test-results/**",
  ]),
  {
    // Every toast goes through lib/toast.tsx so it inherits COMPONENT-STATES §6 (5s, errors persist, roles).
    files: ["**/*.{ts,tsx}"],
    ignores: ["components/ui/sonner.tsx", "lib/toast.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "sonner",
              message: 'Import { toast } from "@/lib/toast": it applies the brand toast rules.',
            },
          ],
        },
      ],
    },
  },
])

export default eslintConfig
