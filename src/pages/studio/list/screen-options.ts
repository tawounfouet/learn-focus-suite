import { useCallback, useState } from "react";
import type { StudioPageSize } from "@/data/api";

export const PAGE_SIZES: StudioPageSize[] = [10, 25, 50, 100];

export interface ScreenOptions {
  /** Colonnes masquées par l'utilisateur. */
  hidden: string[];
  pageSize: StudioPageSize;
}

function read(key: string, defaults: ScreenOptions): ScreenOptions {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Partial<ScreenOptions>;
    return {
      hidden: Array.isArray(saved.hidden)
        ? saved.hidden.filter((c) => typeof c === "string")
        : defaults.hidden,
      pageSize: PAGE_SIZES.includes(saved.pageSize as StudioPageSize)
        ? (saved.pageSize as StudioPageSize)
        : defaults.pageSize,
    };
  } catch {
    return defaults;
  }
}

/** Options d'écran d'une liste (colonnes visibles, lignes par page), gardées dans ce navigateur. */
export function useScreenOptions(listId: string, defaults: ScreenOptions) {
  const key = `lh.studio.${listId}`;
  const [options, setOptions] = useState<ScreenOptions>(() => read(key, defaults));
  const update = useCallback(
    (next: ScreenOptions) => {
      setOptions(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Stockage indisponible (navigation privée) : l'option vaut pour la session.
      }
    },
    [key],
  );
  return [options, update] as const;
}

/** Lit un entier positif d'un paramètre d'URL. */
export function pageParam(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}
