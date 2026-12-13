import { closestCenter, type Announcements, type CollisionDetection } from "@dnd-kit/core";

/** Clé locale d'un module ou d'une leçon : sert au glisser-déposer, jamais envoyée à l'API. */
export function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Math.random().toString(36).slice(2)}`;
}

export const kindOf = (id: string | number) => String(id).slice(0, 1) as "m" | "l" | "d";
export const keyOf = (id: string | number) => String(id).slice(2);

/** Un module ne se dépose que parmi les modules ; une leçon, parmi les leçons ou dans un module vide. */
export const outlineCollision: CollisionDetection = (args) => {
  const dragging = kindOf(args.active.id);
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) =>
      dragging === "m" ? kindOf(c.id) === "m" : kindOf(c.id) !== "m",
    ),
  });
};

export const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    "Pour déplacer, appuyez sur Espace ou Entrée, puis utilisez les flèches haut et bas. " +
    "Espace ou Entrée pour déposer, Échap pour annuler.",
};

/** Annonces en français ; `describe` donne le nom d'un élément à partir de son identifiant. */
export function outlineAnnouncements(describe: (id: string | number) => string): Announcements {
  return {
    onDragStart: ({ active }) => `${describe(active.id)} saisi.`,
    onDragOver: ({ active, over }) =>
      over ? `${describe(active.id)} sur ${describe(over.id)}.` : `${describe(active.id)} hors du programme.`,
    onDragEnd: ({ active, over }) =>
      over ? `${describe(active.id)} déposé sur ${describe(over.id)}.` : `${describe(active.id)} reposé.`,
    onDragCancel: ({ active }) => `Déplacement de ${describe(active.id)} annulé.`,
  };
}
