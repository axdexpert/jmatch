import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const jobLink = (page: Page, name: string) => page.getByRole("table").getByRole("link", { name, exact: true });
const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name });
const cut = (request: APIRequestContext, seconds: number) => request.post("/api/qa/drop", { data: { seconds } });
const bringIn = (request: APIRequestContext, jobs: number, perSecond: number) =>
  request.post("/api/qa/load", { data: { jobs, perSecond } });
const scrolled = (page: Page) => page.getByRole("main").evaluate((main) => main.scrollTop);

test("a decision in one tab shows in the other", async ({ page }) => {
  await page.goto("/matches");
  const other = await page.context().newPage();
  await other.goto("/matches");
  await expect(jobLink(other, "Senior product designer")).toBeVisible();
  await page.getByRole("button", { name: "Actions for Senior product designer at Ledgerly" }).click();
  await page.getByRole("menuitem", { name: "Mark applied" }).click();
  await expect(jobLink(other, "Senior product designer")).toHaveCount(0);
  await expect(other.getByRole("link", { name: /^Tracker/ })).toContainText("13");
});

test("what happened during a break is caught up on", async ({ page, request }) => {
  await page.goto("/matches");
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
  await cut(request, 0);
  await request.post("/api/jobs/decide", { data: { ids: ["a1"], status: "applied" } });
  await expect(jobLink(page, "Senior product designer")).toHaveCount(0);
  await expect(page.getByText("Live updates are paused")).toBeHidden();
});

test("a longer break is said, and more than can be replayed is loaded again", async ({ page, request }) => {
  await page.goto("/matches?view=all");
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
  await cut(request, 5);
  await bringIn(request, 800, 1000);
  await expect(page.getByText("Live updates are paused")).toBeVisible();
  await expect(tab(page, /^All/)).toContainText("805", { timeout: 15_000 });
  await expect(page.getByText("Live updates are paused")).toBeHidden();
});

test("thousands of jobs come in, and only the rows on screen are drawn", async ({ page, request }) => {
  await page.goto("/matches?view=all");
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
  await bringIn(request, 2000, 1000);
  await expect(page.getByText(/^Scored [\d,]+ of 2,000$/)).toBeVisible();
  await expect(tab(page, /^All/)).toContainText("2005", { timeout: 10_000 });
  await expect(page.getByRole("table")).toHaveAttribute("aria-rowcount", "2010");
  expect(await page.getByRole("table").getByRole("row").count()).toBeLessThan(60);

  // The end of the list can be reached.
  await page.getByRole("main").evaluate((main) => main.scrollTo(0, main.scrollHeight));
  await expect(page.locator('tr[aria-rowindex="2010"]')).toBeVisible();
});

test("the row being read stays where it is while jobs come in above it", async ({ page, request }) => {
  await bringIn(request, 300, 1000);
  await page.goto("/matches?view=all");
  await expect(tab(page, /^All/)).toContainText("305");
  await page.getByRole("main").evaluate((main) => main.scrollTo(0, 4000));
  await expect.poll(() => scrolled(page)).toBeGreaterThan(3000);
  await page.waitForTimeout(300);
  // Measured inside the page at every frame, so nothing is missed and no row is read while it is being replaced.
  await page.evaluate(() => {
    // The first row that isn't under the header is the one that is held.
    const covered = document.querySelector("thead")?.getBoundingClientRect().bottom ?? 0;
    const rows = [...document.querySelectorAll<HTMLElement>("tbody a[href]")];
    const href = rows.find((a) => a.getBoundingClientRect().top > covered)?.getAttribute("href");
    const top = () => document.querySelector(`tbody a[href="${href}"]`)?.getBoundingClientRect().top ?? Number.NaN;
    const start = top();
    const seen = { frames: 0, gone: 0, furthest: 0 };
    Object.assign(window, { seen });
    const look = () => {
      const moved = Math.abs(top() - start);
      seen.frames++;
      if (Number.isNaN(moved)) seen.gone++;
      else seen.furthest = Math.max(seen.furthest, moved);
      requestAnimationFrame(look);
    };
    look();
  });
  const from = await scrolled(page);
  await bringIn(request, 1000, 500);
  await expect(tab(page, /^All/)).toContainText("1305", { timeout: 10_000 });
  expect(await scrolled(page)).toBeGreaterThan(from + 1000);
  const seen = await page.evaluate(() => (window as unknown as { seen: Record<"frames" | "gone" | "furthest", number> }).seen);
  expect(seen.frames).toBeGreaterThan(20);
  expect(seen.gone).toBe(0);
  expect(seen.furthest).toBeLessThanOrEqual(2);
});

test("the open job stays open while the list moves around it", async ({ page, request }) => {
  await page.goto("/matches/a4?view=all");
  const heading = page.getByRole("complementary", { name: "Job details" }).getByRole("heading").first();
  const title = await heading.textContent();
  await bringIn(request, 500, 500);
  await expect(tab(page, /^All/)).toContainText("505");
  await expect(page).toHaveURL(/\/matches\/a4/);
  await expect(heading).toHaveText(title ?? "");
});

test("the arrows reach rows that weren't drawn, and stay with the job as jobs come in", async ({ page, request }) => {
  await bringIn(request, 200, 1000);
  await page.goto("/matches?view=all");
  await expect(tab(page, /^All/)).toContainText("205");
  await page.keyboard.press("j");
  for (let i = 0; i < 40; i++) await page.keyboard.press("j");
  const focused = page.locator("tr[data-focused]");
  await expect(focused).toBeInViewport();
  const name = await focused.getByRole("link").getAttribute("href");
  await bringIn(request, 200, 1000);
  await expect(tab(page, /^All/)).toContainText("405");
  await expect(focused.getByRole("link")).toHaveAttribute("href", name ?? "");
});

test("the QA page refuses a change, and the job goes back", async ({ page }) => {
  await page.goto("/qa");
  await page.getByRole("switch", { name: "Refuse the next change" }).click();
  await expect(page.getByRole("switch", { name: "Refuse the next change" })).toBeChecked();
  await page.getByRole("link", { name: /^Matches/ }).click();
  await page.getByRole("button", { name: "Actions for Senior product designer at Ledgerly" }).click();
  await page.getByRole("menuitem", { name: "Not applying" }).click();
  await expect(page.getByText("Turned down on purpose, from the QA page.")).toBeVisible();
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
});
