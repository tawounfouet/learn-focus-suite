import { useState } from "react";
import { useSearchParams } from "react-router";

/**
 * Texte de recherche local, prérempli par `?q=` (liens de la recherche globale du Studio).
 * Si `?q=` change alors que la page est déjà ouverte, le champ suit.
 */
export function useSearchText(): [string, (value: string) => void] {
  const [params] = useSearchParams();
  const fromUrl = params.get("q") ?? "";
  const [text, setText] = useState(fromUrl);
  const [seen, setSeen] = useState(fromUrl);
  if (seen !== fromUrl) {
    setSeen(fromUrl);
    setText(fromUrl);
  }
  return [text, setText];
}
