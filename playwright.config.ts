import fs from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const preinstalledShell =
  "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    launchOptions: fs.existsSync(preinstalledShell)
      ? { executablePath: preinstalledShell }
      : undefined,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
