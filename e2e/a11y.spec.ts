import AxeBuilder from "@axe-core/playwright";
import { asRole, expect, ROUTES, test } from "./fixtures";

// D5 : aucune violation axe « serious » ou « critical », en thème clair et sombre.
for (const theme of ["light", "dark"] as const) {
  for (const route of ROUTES) {
    test(`a11y ${theme} ${route.path} (${route.role})`, async ({ page }) => {
      await asRole(page, route.role);
      await page.addInitScript((t) => localStorage.setItem("learnhub-demo:theme", t), theme);
      await page.goto(route.path);
      await expect(page.locator("h1")).toHaveText(route.h1);
      await page.waitForTimeout(400);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const blocking = results.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map(
          (v) =>
            `${v.id} (${v.impact}) : ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(" "))
              .join(" | ")}`,
        );
      expect(blocking).toEqual([]);
    });
  }
}
