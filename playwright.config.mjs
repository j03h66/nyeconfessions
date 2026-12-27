import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.mjs",
  timeout: 60_000,
  workers: 4,
  reporter: "line",
  webServer: { command: "node dev/serve.mjs", port: 4173, reuseExistingServer: true },
  use: { baseURL: "http://localhost:4173" },
  projects: [
    { name: "chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "safari", use: { ...devices["Desktop Safari"] } }
  ]
});
