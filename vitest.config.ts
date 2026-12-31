import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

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
    include: ["{app,lib}/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      // Lists every source file, so that untested ones show as 0% instead of being left out.
      include: ["{app,lib,scripts}/**/*.{ts,tsx}"],
      reporter: ["text", "html", "lcov"],
    },
  },
});
