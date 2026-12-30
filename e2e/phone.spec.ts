import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Runs at iPhone size with touch, in Safari's engine. See playwright.config.ts. */
const panel = (page: Page) => page.getByRole("dialog", { name: "Job details" });
const jobLink = (page: Page, name: string) => page.getByRole("table").getByRole("link", { name, exact: true });

test("no page is wider than the screen", async ({ page }) => {
  for (const path of [
    "/matches",
    "/matches/a1",
    "/tracker",
    "/tracker?layout=board",
    "/insights",
    "/profile",
    "/alerts",
    "/setup",
    "/setup?step=2",
    "/setup?step=3",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1, h2").first()).toBeVisible();
    const extra = await page.evaluate(() =>
      [document.documentElement, document.querySelector("main")].map((e) => (e ? e.scrollWidth - e.clientWidth : 0)),
    );
    expect(extra, path).toEqual([0, 0]);
  }
});

test("someone new sets up by touch and gets jobs", async ({ page, request }) => {
  await request.post("/api/workspace/new-user");
  await page.goto("/matches");
  await page.getByRole("button", { name: "Use a sample resume" }).tap();
  await page.getByRole("button", { name: "Continue" }).tap();
  await expect(page.getByRole("heading", { name: "What job do you want?" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).tap();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue("marta.reis@example.com");
  await page.getByRole("button", { name: "Find jobs" }).tap();
  await expect(page.getByRole("table").getByRole("link")).toHaveCount(5);
});

test("a job fills the screen, and closing it gives the list back", async ({ page }) => {
  await page.goto("/matches");
  await jobLink(page, "Senior product designer").tap();
  await expect(panel(page)).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  await expect.poll(async () => (await panel(page).boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(width - 2);
  for (const name of ["Not applying", "Tailor resume"]) {
    await expect(panel(page).getByRole("button", { name })).toBeInViewport({ ratio: 1 });
  }
  // The page under it can't take focus, so a keyboard or a screen reader can't end up there.
  const takesFocus = () =>
    page
      .locator("main a[href], main button")
      .evaluateAll((all) => all.filter((e) => ((e as HTMLElement).focus(), document.activeElement === e)).length);
  expect(await takesFocus()).toBe(0);
  await panel(page).getByRole("button", { name: "Close job details" }).tap();
  await expect(panel(page)).toHaveCount(0);
  await expect(jobLink(page, "Senior product designer")).toBeInViewport();
  expect(await takesFocus()).toBeGreaterThan(0);
});

test("a decision can be undone", async ({ page }) => {
  await page.goto("/matches/a1");
  await panel(page).getByRole("button", { name: "Not applying" }).tap();
  await page.getByRole("button", { name: "Undo" }).tap();
  await page.goto("/matches");
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
});

test("a resume is tailored and downloaded", async ({ page }) => {
  await page.goto("/matches/a1");
  await panel(page).getByRole("button", { name: "Tailor resume" }).tap();
  await expect(panel(page).getByText("2 lines not found in your resume.")).toBeVisible();
  const download = page.waitForEvent("download");
  await panel(page).getByRole("button", { name: "Download resume", exact: true }).tap();
  expect((await download).suggestedFilename()).toBe("Marta-Reis-Ledgerly.pdf");
});

test("the menu opens the other pages", async ({ page }) => {
  await page.goto("/matches");
  for (const name of ["Insights", "Alerts"]) {
    await page.getByRole("button", { name: "Open navigation" }).tap();
    await page.getByRole("link", { name }).tap();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    // The menu closes, so the page can be used straight away.
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("a card moves from its menu", async ({ page }) => {
  await page.goto("/tracker?layout=board");
  await page.getByRole("button", { name: "Move Product designer at Mosaic Desk" }).tap();
  await page.getByRole("menuitem", { name: "Interview" }).tap();
  await expect(page.getByText("Product designer: Interview")).toBeVisible();
});

test("a long list draws only a screenful", async ({ page, request }) => {
  await page.goto("/matches?view=all");
  await request.post("/api/qa/load", { data: { jobs: 2000, perSecond: 1000 } });
  await expect(page.getByRole("tab", { name: /^All/ })).toContainText("2005", { timeout: 10_000 });
  expect(await page.getByRole("table").getByRole("row").count()).toBeLessThan(60);
  await page.getByRole("main").evaluate((main) => main.scrollTo(0, main.scrollHeight));
  await expect(page.locator('tr[aria-rowindex="2010"]')).toBeVisible();
});
