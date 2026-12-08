/**
 * Résout un chemin de fichier public (« /images/… ») selon la base du build.
 * Les data URL et les adresses externes sont renvoyées telles quelles.
 */
export function assetUrl(path: string): string {
  if (!path.startsWith("/")) return path;
  return `${import.meta.env.BASE_URL}${path.slice(1)}`;
}
