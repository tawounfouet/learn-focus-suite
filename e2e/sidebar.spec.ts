import { asRole, expect, test } from "./fixtures";

test("barre latérale repliée : liens stylés, état actif, infobulle et raccourci Ctrl + B", async ({
  page,
  consoleErrors,
}) => {
  await asRole(page, "admin");
  await page.setViewportSize({ width: 960, height: 760 });
  await page.goto("/admin");
  const sidebar = page.getByRole("complementary", { name: "Barre latérale" });
  const nav = sidebar.getByRole("navigation", { name: "Navigation principale" });

  // Régression : la classe ne doit jamais être le texte d'une fonction.
  const classes = await nav
    .getByRole("link")
    .evaluateAll((links) => links.map((l) => l.getAttribute("class") ?? ""));
  expect(classes.every((c) => !c.includes("=>") && c.includes("h-10"))).toBe(true);

  const dashboard = nav.getByRole("link", { name: "Tableau de bord" });
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Modération (1 en attente)" })).toBeVisible();

  await nav.getByRole("link", { name: "Utilisateurs" }).hover();
  await expect(page.getByRole("tooltip", { name: "Utilisateurs" })).toBeVisible();

  await page.keyboard.press("Control+b");
  await expect(nav.getByRole("link", { name: "Tableau de bord" })).toContainText("Tableau de bord");
  await expect(sidebar.getByRole("button", { name: /Réduire la barre latérale/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.keyboard.press("Control+b");
  await expect(sidebar.getByRole("button", { name: /Déplier la barre latérale/ })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("barre latérale repliée : changement de vue depuis le menu", async ({ page }) => {
  await asRole(page, "admin");
  await page.setViewportSize({ width: 960, height: 760 });
  await page.goto("/admin");
  await page.getByRole("button", { name: /Changer de vue \(démo\)/ }).click();
  await page.getByRole("menuitemradio", { name: "Formateur" }).click();
  await expect(page).toHaveURL(/\/instructor$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Bonjour, Jean/);
});
