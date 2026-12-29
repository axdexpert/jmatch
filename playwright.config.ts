import { defineConfig } from "@playwright/test";
import { portFor, WORKERS } from "./e2e/servers";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: WORKERS,
  timeout: 20_000,
  use: { viewport: { width: 1440, height: 900 }, trace: "retain-on-failure" },
  webServer: Array.from({ length: WORKERS }, (_, worker) => ({
    command: "pnpm start",
    url: `http://127.0.0.1:${portFor(worker)}/api/jobs`,
    env: { PORT: String(portFor(worker)), DELAY_MS: "600", QA_TOOLS: "1" },
  })),
});
