import { isLiveApi } from "@/lib/runtime";

/**
 * Remontée des erreurs du navigateur vers Sentry (docs/operations/MONITORING.md).
 *
 * Avec l'API réelle seulement, et seulement si l'API fournit un DSN (`GET /telemetry`) : sans
 * configuration, le SDK n'est même pas téléchargé. Ni cookies, ni utilisateur, ni chaînes de
 * requête : des erreurs et leur contexte technique, rien de plus.
 */
type SentryModule = typeof import("@sentry/react");

let sentry: SentryModule | null = null;
// Erreurs survenues avant la fin du chargement du SDK (au plus quelques-unes).
const pending: unknown[] = [];

function withoutQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

export async function initMonitoring(): Promise<void> {
  if (!isLiveApi || sentry) return;
  try {
    const { client } = await import("@/data/http/client");
    const { data } = await client.GET("/api/v1/telemetry");
    if (!data?.sentryDsn) return;
    const mod = await import("@sentry/react");
    mod.init({
      dsn: data.sentryDsn,
      environment: data.environment,
      release: data.release ?? undefined,
      tracesSampleRate: 0,
      beforeSend(event) {
        if (event.request) {
          delete event.request.cookies;
          delete event.request.query_string;
          if (event.request.url) event.request.url = withoutQuery(event.request.url);
        }
        delete event.user;
        return event;
      },
      beforeBreadcrumb(breadcrumb) {
        const url = breadcrumb.data?.url;
        if (typeof url === "string") breadcrumb.data = { ...breadcrumb.data, url: withoutQuery(url) };
        return breadcrumb;
      },
    });
    sentry = mod;
    for (const error of pending.splice(0)) mod.captureException(error);
  } catch {
    // Supervision au mieux : son échec ne doit jamais gêner l'application.
  }
}

/** Signale une erreur attrapée par l'application (page d'erreur des routes, par exemple). */
export function reportError(error: unknown): void {
  if (sentry) sentry.captureException(error);
  else if (isLiveApi && pending.length < 10) pending.push(error);
}
