import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.E2E_PORT || "3100";
// "localhost", not "127.0.0.1": Next.js 16 blocks cross-origin dev-server
// requests (including the HMR websocket) by host unless it's in
// allowedDevOrigins, and only "localhost" is allowed by default. Hitting
// the IP literal instead silently breaks client hydration — every
// onClick stops firing with no console error — which is exactly what cost
// real debugging time while building this suite.
const BASE_URL = `http://localhost:${PORT}`;

// Disposable LOCAL Postgres test database — see tests/README.md. Must never
// be a real Neon production/preview connection string.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || "postgres://him_test:him_test_pw@127.0.0.1:5432/him_crm_test";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false, // all specs share one database; avoid cross-test interference
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  timeout: 30000,
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--no-sandbox"] } },
    },
  ],
  webServer: {
    command: `npm run dev -- -p ${PORT}`,
    url: BASE_URL,
    timeout: 120000,
    reuseExistingServer: !process.env.CI,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      // Make sure no real Neon/Vercel connection details leak in from the
      // ambient environment and get preferred over DATABASE_URL.
      DATABASE_URL_UNPOOLED: "",
      POSTGRES_URL: "",
      POSTGRES_PRISMA_URL: "",
      POSTGRES_URL_NON_POOLING: "",
      OWNER_EMAIL: "owner@test.local",
      OWNER_PASSWORD: "owner-test-password-1",
      SESSION_SECRET: "e2e-test-session-secret",
      // Deliberately unset so any accidental attachment-upload attempt
      // fails loudly instead of silently talking to a real Blob store.
      BLOB_READ_WRITE_TOKEN: "",
      PORT,
    },
  },
});
