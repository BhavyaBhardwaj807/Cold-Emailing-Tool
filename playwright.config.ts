import { defineConfig } from "@playwright/test";
const baseURL = "http://localhost:3000";
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL },
  webServer: {
    command: "pnpm dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
