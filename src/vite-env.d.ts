/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** « memory » pour l'aperçu dans Claude : routeur en mémoire, sans dépendance à l'URL. */
  readonly VITE_ROUTER?: "memory";
}
