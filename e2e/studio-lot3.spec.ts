import type { Page } from "@playwright/test";
import { asRole, expect, test } from "./fixtures";

async function switchRole(page: Page, role: "Formateur" | "Administrateur") {
  await page.getByRole("button", { name: /changer de vue \(démo\)/i }).click();
  await page.getByRole("menuitemradio", { name: role }).click();
  await expect(page).toHaveURL(/\/studio$/);
}

const lessonTitle = (page: Page, lesson: number, module: number) =>
  page.getByLabel(`Titre de la leçon ${lesson} du module ${module}`, { exact: true });

test("programme : glisser-déposer au clavier, à la souris et « Déplacer vers »", async ({
  page,
  consoleErrors,
}) => {
  await asRole(page, "instructor");
  await page.goto("/studio/courses/deep-learning/edit");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Modifier le cours");

  // Clavier : Espace sur la poignée, flèche bas, Espace.
  const first = await lessonTitle(page, 1, 1).inputValue();
  const second = await lessonTitle(page, 2, 1).inputValue();
  await page.getByRole("button", { name: "Déplacer la leçon 1 du module 1", exact: true }).focus();
  // Les annonces (région live de dnd-kit) disent où en est le déplacement.
  const live = page.locator("[id^=DndLiveRegion]");
  await page.keyboard.press("Space");
  await expect(live).toContainText(`la leçon « ${first} »`);
  await page.keyboard.press("ArrowDown");
  await expect(live).toContainText(`sur la leçon « ${second} »`);
  await page.keyboard.press("Space");
  await expect(live).toContainText("déposé sur");
  await expect(lessonTitle(page, 1, 1)).toHaveValue(second);
  await expect(lessonTitle(page, 2, 1)).toHaveValue(first);

  // « Déplacer vers » : la leçon passe à la fin du module 2.
  const module2Count = await page
    .getByRole("textbox", { name: /^Titre de la leçon \d+ du module 2$/ })
    .count();
  await page.getByRole("button", { name: "Déplacer la leçon 2 du module 1 vers un autre module" }).click();
  await page.getByRole("menuitem", { name: /^Module 2 :/ }).click();
  await expect(lessonTitle(page, module2Count + 1, 2)).toHaveValue(first);

  // Souris : le module 2 glissé au-dessus du module 1.
  const module2Title = await page.getByLabel("Titre du module 2", { exact: true }).inputValue();
  const handle = page.getByRole("button", { name: "Déplacer le module 2", exact: true });
  const target = page.getByRole("button", { name: "Déplacer le module 1", exact: true });
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("Poignées introuvables");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 20, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y - 10, { steps: 15 });
  await page.mouse.up();
  await expect(page.getByLabel("Titre du module 1", { exact: true })).toHaveValue(module2Title);

  // Enregistré puis relu : l'ordre est gardé.
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText("Cours enregistré")).toBeVisible();
  await page.goto("/studio/courses/deep-learning/edit");
  await expect(page.getByLabel("Titre du module 1", { exact: true })).toHaveValue(module2Title);
  expect(consoleErrors).toEqual([]);
});

test("planification : date souhaitée, validation, publication immédiate", async ({ page }) => {
  await asRole(page, "instructor");
  await page.goto("/studio/courses/deep-learning/edit");
  const when = new Date(Date.now() + 2 * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const local = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T10:30`;
  await page.getByLabel("Publication souhaitée (facultatif)").fill(local);
  await page.getByText("Soumettre pour révision").click();
  await page.getByRole("button", { name: "Enregistrer le cours" }).click();
  await expect(page.getByText("Il a été soumis à la modération.")).toBeVisible();

  await switchRole(page, "Administrateur");
  await page.goto("/studio/moderation");
  const item = page.getByRole("listitem").filter({ hasText: "Deep learning avec PyTorch" });
  await expect(item.getByText(/Publication souhaitée le/)).toBeVisible();
  await item.getByRole("button", { name: "Valider et planifier" }).click();
  await expect(page.getByText("Cours validé et planifié")).toBeVisible();

  await switchRole(page, "Formateur");
  await page.goto("/studio/courses?tab=scheduled");
  const row = page.getByRole("row").filter({ hasText: "Deep learning avec PyTorch" });
  await expect(row.getByText(/Publication le/)).toBeVisible();
  await row.getByRole("button", { name: /^Publier maintenant/ }).click();
  await expect(page.getByText("Cours publié", { exact: true })).toBeVisible();
  await page.goto("/studio/courses?tab=published");
  await expect(page.getByRole("link", { name: "Deep learning avec PyTorch", exact: true })).toBeVisible();
});

test("corbeille : depuis l'éditeur, restauration, suppression définitive @mobile", async ({ page }) => {
  await asRole(page, "instructor");
  await page.goto("/studio/courses/deep-learning/edit");
  await page.getByRole("button", { name: "Mettre à la corbeille" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Mettre à la corbeille" }).click();
  await expect(page).toHaveURL(/\/studio\/courses\?tab=trash/);
  const tabs = page.getByRole("group", { name: "Filtrer par statut" });
  await expect(tabs.getByRole("button", { name: /^Corbeille \(1\)/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // L'éditeur d'un cours à la corbeille est en lecture seule.
  await page.getByRole("link", { name: "Deep learning avec PyTorch", exact: true }).click();
  await expect(page.getByText("Ce cours est dans la corbeille")).toBeVisible();
  await expect(page.getByLabel("Titre du cours")).toBeDisabled();
  await page.getByRole("button", { name: "Restaurer le cours" }).click();
  await expect(page.getByLabel("Titre du cours")).toBeEnabled();

  await page.goto("/studio/courses?tab=draft");
  await page.getByRole("button", { name: "Mettre à la corbeille Deep learning avec PyTorch" }).click();
  await expect(page.getByText("Cours mis à la corbeille")).toBeVisible();
  await tabs.getByRole("button", { name: /^Corbeille/ }).click();
  await page.getByRole("button", { name: "Supprimer définitivement Deep learning avec PyTorch" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Cours supprimé définitivement")).toBeVisible();
  await expect(page.getByText("La corbeille est vide")).toBeVisible();
});
