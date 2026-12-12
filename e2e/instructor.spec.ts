import { asRole, expect, test } from "./fixtures";

test("parcours formateur : création validée, brouillon, édition préremplie @mobile", async ({
  page,
  consoleErrors,
}) => {
  await asRole(page, "instructor");
  await page.goto("/instructor/courses/new");
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText("Le titre doit compter au moins 5 caractères.")).toBeVisible();
  await expect(page.getByText("Décrivez le cours en au moins 50 caractères.")).toBeVisible();

  await page.getByLabel("Titre du cours").fill("Statistiques pour débutants");
  await page
    .getByLabel("Description")
    .fill(
      "Une introduction claire aux statistiques descriptives : moyenne, médiane, dispersion et graphiques.",
    );
  await page.getByRole("button", { name: "Ajouter une leçon au module 1" }).click();
  await page.getByLabel("Titre de la leçon 2 du module 1").fill("Moyenne et médiane");
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();

  await expect(page).toHaveURL(/\/instructor\/courses$/);
  await expect(page.getByText("Cours créé")).toBeVisible();
  await page.getByRole("button", { name: /^Brouillon/ }).click();
  const card = page.getByRole("listitem").filter({ hasText: "Statistiques pour débutants" });
  await card.getByRole("link", { name: /Modifier Statistiques pour débutants/ }).click();
  await expect(page.getByLabel("Titre du cours")).toHaveValue("Statistiques pour débutants");
  await expect(page.getByLabel("Titre de la leçon 2 du module 1")).toHaveValue("Moyenne et médiane");
  expect(consoleErrors).toEqual([]);
});

test("soumission refusée sans leçon", async ({ page }) => {
  await asRole(page, "instructor");
  await page.goto("/instructor/courses/new");
  await page.getByRole("button", { name: "Supprimer la leçon 1 du module 1" }).click();
  await page.getByLabel("Titre du cours").fill("Cours sans leçon");
  await page
    .getByLabel("Description")
    .fill("Une description suffisamment longue pour passer la validation du formulaire.");
  await page.getByText("Soumettre pour révision").click();
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText("Ajoutez au moins une leçon avant de soumettre le cours.")).toBeVisible();
});

test("ressources d'une leçon : lien ajouté, vérifié, conservé à la réouverture", async ({ page }) => {
  await asRole(page, "instructor");
  await page.goto("/instructor/courses/new");
  await page.getByLabel("Titre du cours").fill("Cours avec ressources");
  await page
    .getByLabel("Description")
    .fill("Une description suffisamment longue pour passer la validation du formulaire de l'éditeur.");
  await page.getByLabel("Titre de la leçon 1 du module 1").fill("Introduction");
  await page.getByRole("button", { name: "Ressources (0) de la leçon 1 du module 1" }).click();
  await page.getByRole("button", { name: "Ajouter un lien à la leçon 1 du module 1" }).click();
  await page.getByLabel("Nom de la ressource 1 de la leçon 1 du module 1").fill("Documentation");
  await page.getByLabel("Lien de la ressource 1 de la leçon 1 du module 1").fill("http://exemple.org");
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText("Lien https:// attendu.")).toBeVisible();
  await page.getByLabel("Lien de la ressource 1 de la leçon 1 du module 1").fill("https://exemple.org/docs");
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText("Cours créé")).toBeVisible();

  await page.getByRole("button", { name: /^Brouillon/ }).click();
  const card = page.getByRole("listitem").filter({ hasText: "Cours avec ressources" });
  await card.getByRole("link", { name: /Modifier Cours avec ressources/ }).click();
  await page.getByRole("button", { name: "Ressources (1) de la leçon 1 du module 1" }).click();
  await expect(page.getByLabel("Lien de la ressource 1 de la leçon 1 du module 1")).toHaveValue(
    "https://exemple.org/docs",
  );
});
