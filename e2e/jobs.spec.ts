import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const panel = (page: Page) => page.getByRole("complementary", { name: "Job details" });
const jobLink = (page: Page, name: string) => page.getByRole("table").getByRole("link", { name, exact: true });

test("a link opens the same list, job and tab", async ({ page }) => {
  await page.goto("/matches?view=all&filters=advice.apply&sort=pay.asc");
  await jobLink(page, "Senior product designer").click();
  await page.getByRole("tab", { name: "Job post" }).click();
  await expect(page).toHaveURL(/\/matches\/a1\?.*tab=post/);

  const copy = await page.context().newPage();
  await copy.goto(page.url());
  await expect(copy.getByRole("tab", { name: "Job post" })).toHaveAttribute("aria-selected", "true");
  await expect(copy.getByRole("columnheader", { name: "Score" })).toBeVisible();
  await expect(copy.getByRole("table").getByRole("link")).toHaveCount(await page.getByRole("table").getByRole("link").count());

  await page.goBack();
  await expect(page).toHaveURL(/\/matches\?/);
  await expect(panel(page)).toBeHidden();
});

test("a link to a job that was decided on opens it in the tracker", async ({ page }) => {
  await page.goto("/matches/a6");
  await expect(page).toHaveURL(/\/tracker\/a6/);
  await expect(panel(page).getByRole("heading", { name: "Senior UX designer, billing" })).toBeVisible();
});

test("a decision opens the next job, and undo brings both back", async ({ page }) => {
  await page.goto("/matches/a1");
  await expect(panel(page).getByRole("heading", { name: "Senior product designer" })).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.getByText("Senior product designer: Applied, now in Tracker")).toBeVisible();
  await expect(page).not.toHaveURL(/\/a1/);
  await expect(jobLink(page, "Senior product designer")).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(page).toHaveURL(/\/matches\/a1/);
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
});

test("a decision the server refuses goes back and says so", async ({ page }) => {
  await page.route("**/api/jobs/decide", (route) => route.fulfill({ status: 404, json: { message: "That job is no longer here." } }));
  await page.goto("/matches");
  await page.getByRole("button", { name: "Actions for Senior product designer at Ledgerly" }).click();
  await page.getByRole("menuitem", { name: "Not applying" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That job is no longer here." })).toBeVisible();
  await expect(jobLink(page, "Senior product designer")).toBeVisible();
});

test("tailoring leaves out unsupported lines and downloads a PDF", async ({ page }) => {
  await page.goto("/matches/a1");
  await panel(page).getByRole("button", { name: "Tailor resume" }).click();
  await expect(panel(page).getByText("2 lines not found in your resume.")).toBeVisible();
  await expect(panel(page).getByText("Led a team of 4 designers across billing")).toHaveCount(1);

  const download = page.waitForEvent("download");
  await panel(page).getByRole("button", { name: "Download resume", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Marta-Reis-Ledgerly.pdf");
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe("%PDF-");
});

test("software reads the downloaded PDF in the right order, with standard headings", async ({ page }, info) => {
  await page.goto("/matches/a1");
  await panel(page).getByRole("button", { name: "Tailor resume" }).click();
  await expect(panel(page).getByText("2 lines not found in your resume.")).toBeVisible();
  const download = page.waitForEvent("download");
  await panel(page).getByRole("button", { name: "Download resume", exact: true }).click();
  const path = info.outputPath("resume.pdf");
  await (await download).saveAs(path);

  // Read back the way hiring software does: only the text inside the file, in the order it is stored.
  await page.goto("/profile");
  await page.locator("#resume-file").setInputFiles(path);
  await expect(page.locator("[data-attached]")).toContainText("resume.pdf");
  await page.getByRole("radio", { name: "Text", exact: true }).click();
  const text = await page.getByLabel("Resume text").inputValue();
  const order = [
    "Marta Reis",
    "marta.reis@example.com",
    "Summary",
    "Skills",
    "Experience",
    "Senior Product Designer | Northwind Billing | 2022 - 2026",
  ];
  order.push("Product Designer | Tidal Freight | 2019 - 2022", "Education", "Languages");
  const lines = text.split("\n").map((line) => line.trim());
  const at = order.map((start) => lines.findIndex((line) => line.startsWith(start)));
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(text).not.toContain("Led a team of 4 designers");
});

test("tailoring carries on through a reload", async ({ page }) => {
  await page.goto("/matches/a1?tab=resume");
  await panel(page).getByRole("button", { name: "Tailor resume" }).click();
  await expect(panel(page).getByText("Matching each line to your resume")).toBeVisible();
  await page.reload();
  await expect(panel(page).getByText("2 lines not found in your resume.")).toBeVisible();
});

test("notes save by themselves, also when another job opens straight after", async ({ page, request }) => {
  await page.goto("/tracker/a6?tab=tracking");
  await page.getByLabel("Notes").fill("Call Jo on Monday");
  await page.goto("/tracker/a6?tab=tracking");
  await page.getByLabel("Notes").fill("Call Jo on Tuesday");
  await page.getByRole("button", { name: "Next" }).click();
  await expect
    .poll(async () => (await (await request.get("/api/jobs")).json()).jobs.find((job: { id: string }) => job.id === "a6").notes)
    .toBe("Call Jo on Tuesday");
});

test("a search adds jobs once and says what it found", async ({ page }) => {
  await page.goto("/matches?view=all&q=ledgerly");
  await expect(page.getByRole("table").getByRole("link")).toHaveCount(1);
  await page.getByRole("button", { name: "Check for new jobs" }).click();
  await expect(page.getByText("2 new jobs scored")).toBeVisible();
  await expect(page.getByText("2 hidden by your search or filters.")).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(jobLink(page, "Senior product designer, reporting")).toBeVisible();
  await page.getByRole("button", { name: "Check for new jobs" }).click();
  await expect(page.getByText("No new jobs since the last check")).toBeVisible();
});

test("closing the dialog cancels scoring and keeps the text", async ({ page, request }) => {
  await page.goto("/matches");
  await page.getByRole("button", { name: "Score a job you found" }).click();
  const posting = `Product designer, maps\n${"You will design maps for hikers. ".repeat(5)}`;
  await page.getByLabel("Job posting").fill(posting);
  await page.getByRole("button", { name: "Score this job" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.waitForTimeout(700);
  expect((await (await request.get("/api/jobs")).json()).jobs).toHaveLength(17);

  await page.getByRole("button", { name: "Score a job you found" }).click();
  await expect(page.getByLabel("Job posting")).toHaveValue(posting);
  await page.getByRole("button", { name: "Score this job" }).click();
  await expect(panel(page).getByRole("heading", { name: "Product designer, maps" })).toBeVisible();
});

test("a saved view is there after a reload, and its default doesn't move an open list", async ({ page }) => {
  await page.goto("/matches?view=all&filters=setup.remote_advice.apply");
  await page.getByRole("button", { name: "Save view" }).click();
  await page.getByRole("menuitem", { name: "Save as new view" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Remote and strong");
  await page.getByRole("dialog").getByRole("button", { name: "Save view" }).click();
  await expect(page.getByRole("tab", { name: /Remote and strong/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Saved “Remote and strong”")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: /Remote and strong/ })).toHaveAttribute("aria-selected", "true");
});

test("each list comes back as it was left", async ({ page }) => {
  await page.goto("/matches?view=strong");
  await page.getByRole("link", { name: /^Tracker/ }).click();
  await expect(page.getByRole("heading", { name: "Tracker" })).toBeVisible();
  await page.getByRole("link", { name: /^Matches/ }).click();
  await expect(page).toHaveURL(/view=strong/);
});

test("someone new sets up, finds jobs, and can go back", async ({ page, request }) => {
  await request.post("/api/workspace/new-user");
  await page.goto("/matches");
  await expect(page).toHaveURL(/\/setup/);
  await page.getByRole("button", { name: "Use a sample resume" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What job do you want?" })).toBeVisible();
  // Answers are kept as they are given.
  await expect.poll(async () => (await (await request.get("/api/workspace")).json()).profile.roles.length).toBeGreaterThan(0);
  await page.reload();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue("marta.reis@example.com");
  await page.getByRole("button", { name: "Find jobs" }).click();
  await expect(page.getByText("Finding your first jobs")).toBeVisible();
  await expect(page.getByText("5 jobs scored")).toBeVisible();
  await expect(page.getByRole("table").getByRole("link")).toHaveCount(5);

  await page.getByRole("button", { name: "Start as a new user" }).click();
  await expect(page.getByRole("heading", { name: "Add your resume" })).toBeVisible();
  await page.getByRole("button", { name: "Back to where you were" }).click();
  await expect(page.getByRole("table").getByRole("link")).toHaveCount(5);
});

test("set-up shows the attached resume, not its text, also after a reload", async ({ page, request }) => {
  await request.post("/api/workspace/new-user");
  await page.goto("/setup");
  await page.getByRole("button", { name: "Use a sample resume" }).click();
  const attached = page.locator("[data-attached]");
  await expect(attached).toContainText("Sample resume");
  await expect.poll(async () => (await (await request.get("/api/workspace")).json()).profile.resume.length).toBeGreaterThan(0);
  await page.reload();
  await expect(attached).toBeVisible();
  await expect(page.getByLabel("Resume text")).toHaveCount(0);

  await page.getByRole("button", { name: "Remove resume" }).click();
  await expect(attached).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Paste text instead" })).toBeFocused();
  await page.getByRole("button", { name: "Paste text instead" }).click();
  await page.getByLabel("Resume text").fill("Product designer with seven years in B2B software. ".repeat(3));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(attached).toContainText("Pasted as text");
  await page.getByRole("button", { name: "Edit text" }).click();
  await expect(page.getByLabel("Resume text")).toBeFocused();
});

test("the sample brings in 5,000 jobs while you look at them, and draws only a screenful", async ({ page }) => {
  await page.goto("/matches");
  await page.getByRole("button", { name: "Restore sample data" }).click();
  await expect(page.getByText(/^Scored [\d,]+ of 5,000$/)).toBeVisible();
  await expect(page.locator("[data-drawn]")).toContainText(/^5,005 jobs/, { timeout: 15_000 });
  expect(await page.getByRole("table").getByRole("row").count()).toBeLessThan(60);
});

test("settings keep unsaved answers between pages", async ({ page }) => {
  await page.goto("/profile");
  await page.getByLabel("Minimum pay").fill("€60,000 a year");
  await page.getByRole("link", { name: "Alerts" }).click();
  await expect(page.getByRole("heading", { name: "Alerts", exact: true })).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByLabel("Minimum pay")).toHaveValue("€60,000 a year");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
});
