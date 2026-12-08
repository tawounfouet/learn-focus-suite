import { asRole, expect, ROUTES, test } from "./fixtures";

const WIDTHS = [360, 390, 768, 1024, 1440];

// D3 + D4 : chaque route s'affiche sans erreur console, avec un seul h1, sans défilement horizontal.
for (const route of ROUTES) {
  test(`${route.path} (${route.role}) s'affiche proprement à toutes les largeurs`, async ({
    page,
    consoleErrors,
  }) => {
    await asRole(page, route.role);
    await page.goto(route.path);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(route.h1);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `défilement horizontal à ${width} px`).toBeLessThanOrEqual(0);
    }
    expect(consoleErrors).toEqual([]);
  });
}

test("les anciennes URL de la maquette redirigent", async ({ page }) => {
  await asRole(page, "learner");
  await page.goto("/course/python-data-science");
  await expect(page).toHaveURL(/\/courses\/python-data-science$/);
  await page.goto("/lesson/python-data-science");
  await expect(page).toHaveURL(/\/courses\/python-data-science\/learn\/python-data-science-m2-l3$/);
});

test("un cours inexistant affiche une page dédiée, pas le premier cours", async ({ page }) => {
  await asRole(page, "learner");
  await page.goto("/courses/cours-fantome");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page introuvable");
  await expect(page.getByText("Cours introuvable.")).toBeVisible();
});
