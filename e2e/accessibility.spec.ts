import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

for (const path of [
  "/matches",
  "/matches/a1",
  "/matches/a2?tab=resume",
  "/tracker",
  "/tracker?layout=board",
  "/tracker/h2",
  "/insights",
  "/profile",
  "/alerts",
  "/qa",
]) {
  for (const theme of ["light", "dark"] as const) {
    test(`${path} has no accessibility problems a tool can find, ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((choice) => localStorage.setItem("twoux-theme", choice), theme);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(theme);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const found = violations
        // TwoUX's saved views are tabs that name a panel which isn't there. To be fixed in TwoUX, so only that is let through.
        .map(({ id, nodes }) => ({
          id,
          nodes: nodes.filter(({ html }) => !(id === "aria-valid-attr-value" && html.includes('role="tab"') && /trigger-/.test(html))),
        }))
        .filter(({ nodes }) => nodes.length > 0);
      expect(found.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
}
