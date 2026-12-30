import { defineConfig, devices } from "@playwright/test";
import { portFor, WORKERS } from "./e2e/servers";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: WORKERS,
  timeout: 20_000,
  use: { viewport: { width: 1440, height: 900 }, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", testIgnore: "phone.spec.ts" },
    { name: "webkit", testIgnore: "phone.spec.ts", use: { browserName: "webkit" } },
    { name: "phone", testMatch: ["phone.spec.ts", "accessibility.spec.ts"], use: { ...devices["iPhone 15"] } },
  ],
  webServer: Array.from({ length: WORKERS }, (_, worker) => ({
    command: "pnpm start",
    url: `http://127.0.0.1:${portFor(worker)}/api/jobs`,
    env: { PORT: String(portFor(worker)), DELAY_MS: "600", QA_TOOLS: "1" },
  })),
});
