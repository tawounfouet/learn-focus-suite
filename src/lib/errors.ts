/** Fonction pas encore disponible avec l'API réelle (elle arrive à un prochain jalon du backend). */
export class NotAvailableError extends Error {
  constructor(feature?: string) {
    super(
      feature
        ? `${feature} arrive avec le prochain jalon du backend. En attendant, elle reste disponible dans la démo.`
        : "Cette fonctionnalité arrive avec le prochain jalon du backend. En attendant, elle reste disponible dans la démo.",
    );
    this.name = "NotAvailableError";
  }
}

/** Session absente ou expirée (réponse 401 de l'API). */
export class UnauthenticatedError extends Error {
  constructor(message = "Votre session a expiré. Reconnectez-vous.") {
    super(message);
    this.name = "UnauthenticatedError";
  }
}

/** Message d'erreur lisible pour l'utilisateur, quelle que soit l'erreur reçue. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Une erreur inattendue s'est produite.";
}
