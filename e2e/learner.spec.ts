import { asRole, expect, test } from "./fixtures";

test("parcours apprenant : catalogue → inscription payante → leçon terminée → progression @mobile", async ({
  page,
  consoleErrors,
}) => {
  await asRole(page, "learner");
  await page.goto("/catalog");
  await page.getByLabel("Rechercher dans le catalogue").fill("marketing");
  await expect(page).toHaveURL(/q=marketing/);
  await expect(page.getByText("1 cours trouvé")).toBeVisible();
  await page.getByRole("link", { name: "Marketing digital stratégique" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Marketing digital stratégique");
  await page.getByRole("button", { name: "S'inscrire au cours" }).click();
  const dialog = page.getByRole("dialog", { name: "Paiement simulé" });
  // Renonciation au délai de rétractation : obligatoire avant de payer.
  await dialog.getByRole("button", { name: /Payer/ }).click();
  await expect(dialog.getByRole("alert")).toContainText("Cochez cette case");
  await dialog.getByLabel(/renonce expressément à mon droit de rétractation/).check();
  await dialog.getByRole("button", { name: /Payer/ }).click();
  await expect(page.getByText("Inscription confirmée", { exact: true })).toBeVisible();
  await expect(page.getByText("0 leçon terminée sur 11")).toBeVisible();

  await page.getByRole("link", { name: "Commencer le cours" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Du plan marketing aux objectifs SMART");
  await page.getByRole("button", { name: "Marquer comme terminée" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Choisir ses indicateurs");

  await page.goto("/courses/marketing-digital");
  await expect(page.getByText("1 leçon terminée sur 11")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Votre progression dans ce cours" })).toHaveAttribute(
    "aria-valuenow",
    "9",
  );

  await page.goto("/my-courses");
  await expect(page.getByRole("link", { name: "Marketing digital stratégique", exact: true })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("lecteur : navigation clavier, deep link et quiz validé", async ({ page }) => {
  await asRole(page, "learner");
  await page.goto("/courses/python-data-science/learn/python-data-science-m1-l3");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Votre premier programme");
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/python-data-science-m1-l4$/);
  await page.goBack();
  await expect(page).toHaveURL(/python-data-science-m1-l3$/);

  await page.goto("/courses/python-data-science/learn/python-data-science-m3-l5");
  const questions = page.locator("main fieldset");
  await expect(questions).toHaveCount(3);
  const count = await questions.count();
  // Les bonnes réponses du quiz NumPy (voir le jeu de données).
  const answers: Record<string, string> = {
    "Quel type Python est immuable": "tuple",
    "Que renvoie `len([1, 2, 3])`": "3",
    "Quelle méthode Pandas affiche les premières lignes d'un DataFrame": "head()",
    "Pourquoi préférer une opération vectorisée NumPy à une boucle `for`":
      "Elle est exécutée en code compilé, donc bien plus rapide",
  };
  for (let i = 0; i < count; i++) {
    const legend = (await questions.nth(i).locator("legend").innerText()).replace(
      /^Question \d+\s\/\s\d+\.\s*/,
      "",
    );
    const key = Object.keys(answers).find((k) => legend.includes(k));
    expect(key, legend).toBeDefined();
    await questions.nth(i).getByLabel(answers[key!], { exact: true }).check();
  }
  await page.getByRole("button", { name: "Valider mes réponses" }).click();
  await expect(page.getByText(/Bravo, la leçon est validée/)).toBeVisible();
  await expect(page.getByText("Quiz validé")).toBeVisible();
});

test("un cours non suivi verrouille ses leçons", async ({ page }) => {
  await asRole(page, "learner");
  await page.goto("/courses/aws-architecte/learn/aws-architecte-m1-l1");
  await expect(page.getByText(/Inscrivez-vous au cours/)).toBeVisible();
});

test("profil : modification enregistrée et garde de navigation", async ({ page }) => {
  await asRole(page, "learner");
  await page.goto("/profile");
  await page.getByLabel("Ville").fill("Lyon");
  await page.getByRole("link", { name: "Catalogue" }).first().click();
  await expect(page.getByRole("alertdialog", { name: "Quitter sans enregistrer ?" })).toBeVisible();
  await page.getByRole("button", { name: "Rester sur la page" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Profil enregistré")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Ville")).toHaveValue("Lyon");
});
