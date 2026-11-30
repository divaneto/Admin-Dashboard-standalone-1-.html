import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    setupFiles: ["tests/setup/testEnv.ts"],
    hookTimeout: 20000,
    testTimeout: 20000,
    // Integration tests share one Postgres test database and must not run
    // their DB-mutating cases concurrently against it (truncation between
    // tests would race). Unit tests are pure and unaffected either way.
    fileParallelism: false,
  },
});
