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
