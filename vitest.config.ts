import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path("."),
      // Next.js provides this package when it builds. Tests need a stand-in.
      "server-only": path("node_modules/next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["{app,lib}/**/*.test.{ts,tsx}", "proxy.test.ts"],
    setupFiles: ["vitest.setup.ts"],
    // These need a database: npm run test:db.
    exclude: [...configDefaults.exclude, "**/*.db.test.ts"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      // Lists every source file, so that untested ones show as 0% instead of being left out.
      include: ["{app,lib,scripts}/**/*.{ts,tsx}", "proxy.ts"],
      // Each run would count the test files of the other as source files.
      exclude: ["**/*.test.{ts,tsx}"],
      reporter: ["text", "html", "lcov"],
    },
  },
});
