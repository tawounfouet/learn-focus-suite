import { asRole, expect, test } from "./fixtures";

test("Studio : liste des cours, onglets, tri, options d'écran et archivage groupé @mobile", async ({
  page,
  consoleErrors,
}) => {
  await asRole(page, "instructor");
  // Ancienne adresse : redirigée vers le Studio.
  await page.goto("/instructor/courses");
  await expect(page).toHaveURL(/\/studio\/courses$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mes cours");

  const tabs = page.getByRole("group", { name: "Filtrer par statut" });
  await expect(tabs.getByRole("button", { name: /^Tous \(4\)/ })).toHaveAttribute("aria-pressed", "true");
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(5);

  // Tri par titre, croissant puis décroissant.
  await table.getByRole("button", { name: /^Titre/ }).click();
  await expect(table.getByRole("columnheader", { name: /Titre/ })).toHaveAttribute("aria-sort", "ascending");
  await table.getByRole("button", { name: /^Titre/ }).click();
  await expect(table.getByRole("columnheader", { name: /Titre/ })).toHaveAttribute("aria-sort", "descending");

  // Options d'écran : masquer une colonne, gardée après rechargement.
  await page.getByRole("button", { name: "Options d'écran" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Revenus HT" }).click();
  await page.keyboard.press("Escape");
  await expect(table.getByRole("columnheader", { name: "Revenus HT" })).toBeHidden();
  await page.reload();
  await expect(page.getByRole("table").getByRole("columnheader", { name: "Revenus HT" })).toBeHidden();

  // Archivage groupé : le cours en révision est refusé, le brouillon archivé.
  await page.getByRole("checkbox", { name: "Sélectionner Deep learning avec PyTorch" }).check();
  await page.getByRole("checkbox", { name: /^Sélectionner Traitement du langage naturel/ }).check();
  await page.getByLabel("Action groupée").selectOption("archive");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archiver" }).click();
  await expect(page.getByText(/1\scours archivé\(s\), 1 en échec/)).toBeVisible();
  await tabs.getByRole("button", { name: /^Archivés/ }).click();
  await expect(page).toHaveURL(/tab=archived/);
  await expect(
    page.getByRole("table").getByRole("link", { name: "Deep learning avec PyTorch", exact: true }),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("Studio : leçons filtrées par type, accès changé en groupe", async ({ page }) => {
  await asRole(page, "instructor");
  await page.goto("/studio/lessons?course=deep-learning");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Leçons");
  await page
    .getByRole("group", { name: "Filtrer par type" })
    .getByRole("button", { name: /^Toutes/ })
    .click();
  const table = page.getByRole("table");
  await page.getByRole("checkbox", { name: "Tout sélectionner sur cette page" }).check();
  await page.getByLabel("Action groupée").selectOption("public");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByText(/leçons? mise\(s\) à jour/)).toBeVisible();
  await page.getByLabel("Filtrer par accès").selectOption("enrolled");
  await expect(table.getByText("Aucune leçon ne correspond")).toBeVisible();
});

test("Studio admin : tous les cours, édition d'un cours de formateur journalisée", async ({ page }) => {
  await asRole(page, "admin");
  await page.goto("/admin/courses");
  await expect(page).toHaveURL(/\/studio\/moderation$/);

  await page.goto("/studio/courses?q=python");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tous les cours");
  await page.getByRole("link", { name: "Modifier Python pour la data science", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Modifier le cours/);
  await page.getByLabel("Sous-titre").fill("Sous-titre revu par l'administration");
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText(/Cours (enregistré|mis à jour)/)).toBeVisible();

  await page.goto("/studio/audit");
  await expect(page.getByText("Cours modifié par un admin").first()).toBeVisible();
});

test("Studio : recherche globale et bouton Nouveau", async ({ page }) => {
  await asRole(page, "instructor");
  await page.goto("/studio");
  await page.getByRole("button", { name: "Rechercher dans le Studio…" }).click();
  const palette = page.getByRole("dialog", { name: "Recherche rapide" });
  await palette.getByRole("combobox").fill("rétropropagation");
  await palette.getByRole("option", { name: /Leçon/ }).first().click();
  await expect(page).toHaveURL(/\/studio\/lessons\//);

  await page.getByRole("button", { name: "Nouveau" }).click();
  await page.getByRole("menuitem", { name: "Cours" }).click();
  await expect(page).toHaveURL(/\/studio\/courses\/new$/);
});
