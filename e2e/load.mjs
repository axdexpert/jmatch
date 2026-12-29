/**
 * How the page holds up while jobs pour in: pnpm load
 * Uses the production build, types in the search box and scrolls meanwhile, and prints what a person would notice.
 */
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const PORT = 8840;
const URL = `http://127.0.0.1:${PORT}`;
const RUNS = [
  { jobs: 2000, perSecond: 200 },
  { jobs: 2000, perSecond: 500 },
  { jobs: 5000, perSecond: 1000 },
];
const post = (path, body) =>
  fetch(URL + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
const at = (values, share) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * share) - 1)] ?? 0;

const server = spawn("pnpm", ["--filter", "@job-match/server", "exec", "tsx", "src/index.ts"], {
  env: { ...process.env, PORT: String(PORT), QA_TOOLS: "1", DELAY_MS: "600" },
  stdio: "ignore",
  detached: true,
});
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(`${URL}/api/jobs`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i > 50) throw new Error("The server didn't start.");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const browser = await chromium.launch();
  const table = [];
  for (const slowdown of [1, 4]) {
    for (const { jobs, perSecond } of RUNS) {
      await post("/api/workspace/sample");
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(`${URL}/matches?view=all`);
      await page.getByRole("table").getByRole("link").first().waitFor();
      const devtools = await page.context().newCDPSession(page);
      await devtools.send("Emulation.setCPUThrottlingRate", { rate: slowdown });
      await page.evaluate(() => {
        const seen = { updates: [], frames: [], typing: [], rows: 0 };
        window.seen = seen;
        new PerformanceObserver((list) => {
          for (const { duration } of list.getEntriesByName("live-update")) seen.updates.push(duration);
        }).observe({ entryTypes: ["measure"] });
        let last = performance.now();
        const frame = (now) => {
          seen.frames.push(now - last);
          seen.rows = Math.max(seen.rows, document.querySelectorAll("tbody tr").length);
          last = now;
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
        // From the key going down to the letter being drawn.
        document.addEventListener(
          "keydown",
          () => {
            const start = performance.now();
            requestAnimationFrame(() => setTimeout(() => seen.typing.push(performance.now() - start)));
          },
          true,
        );
      });
      await post("/api/qa/load", { jobs, perSecond });
      const search = page.getByRole("searchbox").first();
      const over = async () => !(await (await fetch(`${URL}/api/jobs`)).json()).search.running;
      for (let i = 0; i === 0 || !(await over()); i++) {
        await search.pressSequentially("design", { delay: 60 });
        await search.fill("");
        await page.mouse.move(700, 500);
        await page.mouse.wheel(0, i % 2 ? -1500 : 1500);
        await page.waitForTimeout(150);
      }
      await page.getByRole("tab", { name: new RegExp(`^All.*${jobs + 5}`) }).waitFor({ timeout: 10_000 });
      const { updates, frames, typing, rows } = await page.evaluate(() => window.seen);
      table.push({
        "jobs × per second": `${jobs} × ${perSecond}`,
        CPU: slowdown === 1 ? "full" : `${slowdown}× slower`,
        "score to screen, p95 ms": Math.round(at(updates, 0.95)),
        "typing, p95 ms": Math.round(at(typing, 0.95)),
        "longest frame ms": Math.round(Math.max(...frames)),
        "frames over 50 ms": `${((frames.filter((ms) => ms > 50).length / frames.length) * 100).toFixed(1)}%`,
        "most rows drawn": rows,
      });
      await page.close();
    }
  }
  await browser.close();
  console.table(table);
} finally {
  process.kill(-server.pid);
}
