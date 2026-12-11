/** Message d'erreur lisible pour l'utilisateur, quelle que soit l'erreur reçue. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Une erreur inattendue s'est produite.";
}
