import { useEffect } from "react";

const APP_NAME = "LearnHub";

/** Titre de l'onglet : « Catalogue · LearnHub ». Sans titre, le hook ne fait rien. */
export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} · ${APP_NAME}`;
  }, [title]);
}
