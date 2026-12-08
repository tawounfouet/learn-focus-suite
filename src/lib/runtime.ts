/**
 * Source des données, choisie au build par `VITE_API` :
 * - `mock` (par défaut) : maquette autonome, données locales dans le navigateur (démo, aperçu, tests e2e) ;
 * - `http` : API réelle (backend FastAPI), avec comptes et session.
 */
export const API_MODE: "mock" | "http" = import.meta.env.VITE_API === "http" ? "http" : "mock";

export const isLiveApi = API_MODE === "http";
