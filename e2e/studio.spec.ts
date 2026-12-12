import { asRole, expect, test } from "./fixtures";

test("éditeur de leçon : contenu mis en forme, enregistré, puis vu dans l'aperçu", async ({
  page,
  context,
  consoleErrors,
}) => {
  await asRole(page, "instructor");
  await page.goto("/instructor/courses/deep-learning/edit");
  await page.getByRole("link", { name: "Modifier le contenu de la leçon 1 du module 1" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modifier la leçon");
  await expect(page.getByText("Aucune modification")).toBeVisible();

  const editor = page.getByRole("textbox", { name: /^Contenu de la leçon/ });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  const toolbar = page.getByRole("toolbar", { name: "Mise en forme du contenu" });
  await toolbar.getByRole("button", { name: "Titre", exact: true }).click();
  await page.keyboard.type("Les réseaux de neurones");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Un réseau apprend ");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("par l'exemple");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type(".");
  await page.keyboard.press("Enter");
  await toolbar.getByRole("button", { name: "Liste à puces" }).click();
  await page.keyboard.type("Couches");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Poids");
  await expect(page.getByText("Modifications non enregistrées")).toBeVisible();

  // Barre d'outils au clavier : un seul arrêt de tabulation, puis les flèches.
  await toolbar.getByRole("button", { name: "Titre", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(toolbar.getByRole("button", { name: "Sous-titre" })).toBeFocused();

  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Leçon enregistrée", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Enregistré à/)).toBeVisible();

  const popup = context.waitForEvent("page");
  await page.getByRole("button", { name: /^Aperçu/ }).click();
  const preview = await popup;
  await expect(preview.getByRole("status").first()).toContainText("Aperçu");
  await expect(preview.getByRole("heading", { level: 3, name: "Les réseaux de neurones" })).toBeVisible();
  await expect(preview.locator("strong", { hasText: "par l'exemple" })).toBeVisible();
  await expect(preview.getByRole("listitem").filter({ hasText: "Poids" })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("constructeur de quiz : question vérifiée, bonne réponse, aperçu corrigé", async ({ page, context }) => {
  await asRole(page, "instructor");
  await page.goto("/studio/lessons/deep-learning-m1-l2");
  await page.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Quiz" }).click();
  await expect(page.getByRole("heading", { name: "Questions du quiz" })).toBeVisible();

  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Rédigez la question" })).toBeVisible();

  await page.getByLabel("Énoncé de la question 1").fill("Combien de couches a un perceptron simple ?");
  await page.getByLabel("Texte de la réponse 1 de la question 1").fill("Plusieurs");
  await page.getByLabel("Texte de la réponse 2 de la question 1").fill("Une");
  await page.getByRole("radio", { name: "Réponse 2 : bonne réponse" }).check();
  await page.getByLabel("Explication (affichée après la réponse)").fill("Une seule couche de poids.");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Leçon enregistrée", { exact: true })).toBeVisible();

  const popup = context.waitForEvent("page");
  await page.getByRole("button", { name: /^Aperçu/ }).click();
  const preview = await popup;
  await preview.getByRole("radio", { name: "Une", exact: true }).check();
  await preview.getByRole("button", { name: /Valider/ }).click();
  await expect(preview.getByText("Une seule couche de poids.")).toBeVisible();
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("éditeur de leçon : image avec texte alternatif, vidéo YouTube et tableau", async ({
  page,
  context,
}) => {
  await asRole(page, "instructor");
  await page.goto("/studio/lessons/deep-learning-m1-l1");
  const toolbar = page.getByRole("toolbar", { name: "Mise en forme du contenu" });
  await page.getByRole("textbox", { name: /^Contenu de la leçon/ }).click();
  await page.keyboard.press("ControlOrMeta+End");

  await toolbar.getByRole("button", { name: "Image" }).click();
  const imageDialog = page.getByRole("dialog", { name: "Insérer une image" });
  await imageDialog.getByLabel("Image", { exact: true }).setInputFiles({
    name: "schema.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await imageDialog.getByRole("button", { name: "Insérer l'image" }).click();
  await expect(imageDialog.getByText("Décrivez l'image")).toBeVisible();
  await imageDialog.getByLabel("Texte alternatif (obligatoire)").fill("Schéma d'un neurone");
  await imageDialog.getByLabel("Légende (facultative)").fill("Figure 1");
  await imageDialog.getByRole("button", { name: "Insérer l'image" }).click();
  await expect(imageDialog).toBeHidden();

  await toolbar.getByRole("button", { name: "Vidéo YouTube" }).click();
  const videoDialog = page.getByRole("dialog", { name: "Insérer une vidéo YouTube" });
  await videoDialog.getByLabel("Adresse de la vidéo").fill("https://vimeo.com/1");
  await videoDialog.getByRole("button", { name: "Insérer la vidéo" }).click();
  await expect(videoDialog.getByRole("alert")).toContainText("non reconnue");
  await videoDialog.getByLabel("Adresse de la vidéo").fill("https://youtu.be/dQw4w9WgXcQ");
  await videoDialog.getByRole("button", { name: "Insérer la vidéo" }).click();

  await toolbar.getByRole("button", { name: "Tableau" }).click();
  await page.keyboard.type("Couche");
  await expect(page.getByRole("toolbar", { name: "Options du bloc" })).toBeVisible();

  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Leçon enregistrée", { exact: true })).toBeVisible();

  const popup = context.waitForEvent("page");
  await page.getByRole("button", { name: /^Aperçu/ }).click();
  const preview = await popup;
  await expect(preview.getByRole("img", { name: "Schéma d'un neurone" })).toBeVisible();
  await expect(preview.getByText("Figure 1")).toBeVisible();
  await expect(preview.getByRole("button", { name: "Lire la vidéo YouTube" })).toBeVisible();
  await expect(preview.getByRole("columnheader", { name: "Couche" })).toBeVisible();
});
