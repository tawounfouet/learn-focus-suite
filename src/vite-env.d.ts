/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** « memory » pour l'aperçu dans Claude : routeur en mémoire, sans dépendance à l'URL. */
  readonly VITE_ROUTER?: "memory";
  /** Source des données : `mock` (démo locale, par défaut) ou `http` (API réelle). */
  readonly VITE_API?: "mock" | "http";
  /** Origine de l'API si elle diffère de celle du front (par défaut : même origine, `/api/v1`). */
  readonly VITE_API_URL?: string;
}
