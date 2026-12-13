import { useEffect } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/monitoring";

/** Module d'une page introuvable après une mise en production (l'ancienne version a disparu). */
function isStaleChunk(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(
      error.message,
    )
  );
}

/**
 * Page d'erreur des routes : remplace l'écran anglais par défaut de React Router, signale l'erreur
 * (Sentry si configuré) et propose de recharger. Sans dépendance aux sessions ni aux données, qui
 * peuvent être la cause de l'erreur.
 */
export function RouteError() {
  const error = useRouteError();
  const stale = isStaleChunk(error);

  useEffect(() => {
    if (!stale && !isRouteErrorResponse(error)) reportError(error);
  }, [error, stale]);

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div role="alert" className="max-w-md space-y-4 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-destructive" aria-hidden="true" />
        <h1 className="text-2xl font-semibold">
          {stale ? "Une nouvelle version est disponible" : "Une erreur inattendue est survenue"}
        </h1>
        <p className="text-muted-foreground">
          {stale
            ? "LearnHub vient d'être mis à jour. Rechargez la page pour continuer."
            : "Nous avons été prévenus. Rechargez la page ; si le problème persiste, revenez à l'accueil."}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" />
            Recharger la page
          </Button>
          <Button asChild variant="outline">
            <a href="/">Retour à l'accueil</a>
          </Button>
        </div>
      </div>
    </main>
  );
}
