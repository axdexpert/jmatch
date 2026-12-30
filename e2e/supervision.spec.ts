import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const panel = (page: Page) => page.getByRole("complementary", { name: "Job details" });
const column = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`^${name}`) });

async function disagree(page: Page, reason: string, note: string) {
  await panel(page).getByRole("button", { name: "Disagree" }).click();
  await panel(page).getByRole("radio", { name: "Apply" }).click();
  await panel(page).getByLabel("What did it get wrong?").click();
  await page.getByRole("option", { name: reason }).click();
  await panel(page).getByRole("textbox").fill(note);
  await panel(page).getByRole("button", { name: "Save your advice" }).click();
}

test("disagreeing moves the job, keeps the assistant's advice, and can be undone", async ({ page }) => {
  await page.goto("/matches/a4?view=all");
  await expect(panel(page).getByText("Assistant: Skip")).toBeVisible();
  await disagree(page, "The company", "They also make a payments product.");
  await expect(page.getByText("UX designer: advice is now Apply")).toBeVisible();
  await expect(panel(page).getByText("You: Apply")).toBeVisible();
  await expect(panel(page).getByText("Assistant: Skip")).toBeVisible();
  // The score is the assistant's, so it doesn't move.
  await expect(panel(page).getByTitle("Apply")).toContainText("51");
  await expect(page.getByRole("table").getByRole("rowheader", { name: /^Skip/ })).toHaveCount(0);

  await panel(page).getByRole("tab", { name: "Tracking" }).click();
  await expect(panel(page).getByText("Changed the advice to Apply")).toBeVisible();
  await expect(panel(page).getByText("The company. They also make a payments product.")).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(panel(page).getByText("Changed the advice to Apply")).toBeHidden();
});

test("the assistant's advice can be taken back, and the record says both", async ({ page }) => {
  await page.goto("/matches/a4?view=all");
  await disagree(page, "The pay", "");
  await panel(page).getByRole("button", { name: "Edit" }).click();
  await panel(page).getByRole("button", { name: "Use the assistant’s" }).click();
  await expect(panel(page).getByText("You: Apply")).toBeHidden();
  await panel(page).getByRole("tab", { name: "Tracking" }).click();
  await expect(panel(page).getByText("Went back to the assistant’s advice")).toBeVisible();
  await expect(panel(page).getByText("Changed the advice to Apply")).toBeVisible();
});

test("a disagreement needs a reason someone chose", async ({ page }) => {
  await page.goto("/matches/a4?view=all");
  await panel(page).getByRole("button", { name: "Disagree" }).click();
  await panel(page).getByRole("button", { name: "Save your advice" }).click();
  await expect(panel(page).getByRole("alert")).toHaveText("Choose what it got wrong.");
});

test("a refused disagreement says so and keeps what was typed", async ({ page, request }) => {
  await page.goto("/matches/a4?view=all");
  await expect(panel(page).getByText("Assistant: Skip")).toBeVisible();
  await request.put("/api/qa", { data: { slowMs: 0, refuseNext: true } });
  await disagree(page, "Something else", "I know the founder.");
  await expect(panel(page).getByText("Turned down on purpose, from the QA page.")).toBeVisible();
  await expect(panel(page).getByRole("textbox")).toHaveValue("I know the founder.");
});

test("dragging a card changes its status, and a link opens the board", async ({ page }) => {
  await page.goto("/tracker");
  await page.getByRole("radio", { name: "Board" }).click();
  await expect(page).toHaveURL(/layout=board/);
  const card = column(page, "Applied").getByRole("article").filter({ hasText: "Mosaic Desk" });
  const from = await card.getByRole("button", { name: /^Drag/ }).boundingBox();
  const to = await column(page, "Interview").boundingBox();
  if (!from || !to) throw new Error("Nothing to drag");
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 120, { steps: 8 });
  await page.mouse.up();
  await expect(column(page, "Interview").getByText("Mosaic Desk")).toBeVisible();
  await expect(page.getByText("Product designer: Interview")).toBeVisible();
  await page.reload();
  await expect(column(page, "Interview").getByText("Mosaic Desk")).toBeVisible();
  await page.getByRole("radio", { name: "List" }).click();
  await expect(page.getByRole("table")).toBeVisible();
});

test("a card moves from the keyboard and from its menu", async ({ page }) => {
  await page.goto("/tracker?layout=board");
  const drag = page.getByRole("button", { name: "Drag Product designer at Mosaic Desk" });
  await drag.focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Applied, column 1 of 5")).toBeAttached();
  // dnd-kit measures the columns first. No person is faster than that.
  await page.waitForTimeout(100);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Interview, column 2 of 5")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(column(page, "Interview").getByText("Mosaic Desk")).toBeVisible();

  await page.getByRole("button", { name: "Move Product designer at Mosaic Desk" }).click();
  await page.getByRole("menuitem", { name: "Offer" }).click();
  await expect(column(page, "Offer").getByText("Mosaic Desk")).toBeVisible();
});

test("a move the server refuses puts the card back", async ({ page, request }) => {
  await page.goto("/tracker?layout=board");
  await expect(column(page, "Applied").getByText("Mosaic Desk")).toBeVisible();
  await request.put("/api/qa", { data: { slowMs: 0, refuseNext: true } });
  await page.getByRole("button", { name: "Move Product designer at Mosaic Desk" }).click();
  await page.getByRole("menuitem", { name: "Offer" }).click();
  await expect(page.getByText("Turned down on purpose, from the QA page.")).toBeVisible();
  await expect(column(page, "Applied").getByText("Mosaic Desk")).toBeVisible();
});

test("the open job's card is in full view beside its panel", async ({ page }) => {
  await page.goto("/tracker/h2?layout=board");
  await expect(panel(page)).toBeVisible();
  const menu = page.getByRole("button", { name: "Move Lead UX designer at Fieldnote Energy" });
  await expect(menu).toBeInViewport({ ratio: 1 });
});
