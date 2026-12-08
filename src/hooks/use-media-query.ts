import { useSyncExternalStore } from "react";

/** Valeur d'une media query, juste dès le premier rendu (pas de flash d'état incorrect). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const BREAKPOINTS = {
  md: "(min-width: 768px)",
  xl: "(min-width: 1280px)",
} as const;

/** Vrai sous 768 px. */
export function useIsMobile(): boolean {
  return !useMediaQuery(BREAKPOINTS.md);
}
