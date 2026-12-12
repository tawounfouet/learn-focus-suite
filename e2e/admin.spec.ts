import { asRole, expect, test } from "./fixtures";

test("parcours admin : publication d'un cours en révision, visible au catalogue, export CSV", async ({
  page,
  consoleErrors,
}) => {
  await asRole(page, "admin");
  await page.goto("/admin/courses");
  const item = page.getByRole("listitem").filter({ hasText: "Traitement du langage naturel" });
  await item.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByText("Cours publié", { exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "À valider (0)" })).toBeVisible();

  await page.goto("/admin/reports");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV" }).first().click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);

  await page.getByRole("button", { name: /Menu du compte/ }).click();
  await page.getByRole("menuitemradio", { name: "Apprenant" }).click();
  await page.goto("/catalog?q=langage");
  await expect(page.getByRole("link", { name: "Traitement du langage naturel" })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("refus avec motif obligatoire", async ({ page }) => {
  await asRole(page, "admin");
  await page.goto("/admin/courses");
  await page
    .getByRole("listitem")
    .filter({ hasText: "Traitement du langage naturel" })
    .getByRole("button", { name: "Refuser" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Refuser le cours" }).click();
  await expect(dialog.getByText("Le motif doit compter au moins 10 caractères.")).toBeVisible();
  await dialog.getByLabel("Motif du refus").fill("Ajoutez des exercices pratiques.");
  await dialog.getByRole("button", { name: "Refuser le cours" }).click();
  await expect(page.getByText("Cours refusé", { exact: true })).toBeVisible();
});

test("création d'utilisateur avec validation @mobile", async ({ page }) => {
  await asRole(page, "admin");
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Ajouter un utilisateur" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un utilisateur" });
  await dialog.getByLabel("Adresse e-mail").fill("pas-un-email");
  await dialog.getByRole("button", { name: "Créer le compte" }).click();
  await expect(dialog.getByText("Adresse e-mail invalide.")).toBeVisible();
  await dialog.getByLabel("Prénom").fill("Inès");
  await dialog.getByLabel("Nom", { exact: true }).fill("Moreau");
  await dialog.getByLabel("Adresse e-mail").fill("ines.moreau.test@example.com");
  await dialog.getByRole("button", { name: "Créer le compte" }).click();
  await expect(page.getByText("Utilisateur créé")).toBeVisible();
  await page.getByLabel("Rechercher un utilisateur").fill("ines.moreau.test");
  await expect(page.getByText("1 utilisateur", { exact: true })).toBeVisible();
});

test("avis masqué avec motif, retrouvé dans le journal d'audit", async ({ page }) => {
  await asRole(page, "admin");
  await page.goto("/admin/reviews");
  const first = page.getByRole("tabpanel").getByRole("listitem").first();
  const author = (await first.locator("span.font-medium").first().textContent()) ?? "";
  await first.getByRole("button", { name: /^Masquer/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Masquer l'avis" }).click();
  await expect(dialog.getByText("Le motif doit compter au moins 5 caractères.")).toBeVisible();
  await dialog.getByLabel("Motif du masquage").fill("Propos hors sujet.");
  await dialog.getByRole("button", { name: "Masquer l'avis" }).click();
  await expect(page.getByText("Avis masqué", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /^Masqués/ }).click();
  await expect(page.getByRole("tabpanel").getByText(/Masqué\s:\sPropos hors sujet\./)).toBeVisible();

  await page.goto("/admin/audit");
  const row = page.getByRole("row").filter({ hasText: "Avis masqué" });
  await expect(row).toContainText(author);
  await expect(row).toContainText(/motif\s:\sPropos hors sujet\./);
});

test("paiement remboursé avec motif, retrouvé dans le journal d'audit", async ({ page }) => {
  await asRole(page, "admin");
  await page.goto("/admin/payments");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Paiements");
  const first = page.getByRole("tabpanel").getByRole("listitem").first();
  const course = (await first.getByRole("link").textContent()) ?? "";
  await first.getByRole("button", { name: /^Rembourser/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Rembourser" }).click();
  await expect(dialog.getByText("Le motif doit compter au moins 5 caractères.")).toBeVisible();
  await dialog.getByLabel("Motif du remboursement").fill("Demande de l'apprenant.");
  await dialog.getByRole("button", { name: "Rembourser" }).click();
  await expect(page.getByText("Paiement remboursé", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /^Remboursés/ }).click();
  await expect(page.getByRole("tabpanel").getByRole("listitem").filter({ hasText: course })).toContainText(
    "Remboursé",
  );

  await page.goto("/admin/audit");
  const row = page.getByRole("row").filter({ hasText: "Remboursement demandé" });
  await expect(row).toContainText(course);
});

test("rapports : détail des montants et base du reversement par formateur", async ({ page }) => {
  await asRole(page, "admin");
  await page.goto("/admin/reports");
  const money = page.getByRole("region", { name: "Détail des montants" });
  await expect(money.getByRole("columnheader", { name: "Net HT" })).toBeVisible();
  await expect(money.getByRole("rowheader", { name: "Total" })).toBeVisible();

  const payouts = page.getByRole("region", { name: "Base du reversement aux formateurs" });
  await page.getByRole("combobox", { name: "Mois du reversement" }).click();
  await page.getByRole("option", { name: "Toute la période" }).click();
  await expect(payouts.getByRole("rowheader").first()).toBeVisible();
  const download = page.waitForEvent("download");
  await payouts.getByRole("button", { name: "CSV" }).click();
  expect((await download).suggestedFilename()).toBe("reversements-all.csv");
});
