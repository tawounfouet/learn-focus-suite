import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "@/api/schema";
import { NotFoundError, ValidationError } from "@/data/api";
import { UnauthenticatedError } from "@/lib/errors";

export type Schemas = components["schemas"];

/** Corps d'erreur RFC 9457 renvoyé par l'API. */
export interface Problem {
  code: string;
  status: number;
  title?: string;
  detail?: string;
  errors?: { field: string; message: string }[];
}

/** Erreur HTTP de l'API, avec le code stable et le détail par champ. */
export class ApiProblemError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.detail ?? problem.title ?? "La requête a échoué.");
    this.name = "ApiProblemError";
  }

  /** Message du premier champ en erreur, pour l'afficher sous le bon champ d'un formulaire. */
  fieldError(field: string): string | undefined {
    return this.problem.errors?.find((e) => e.field === field)?.message;
  }
}

// ---------- Jeton CSRF ----------

let csrfToken: string | null = null;

/** Mémorise le jeton CSRF renvoyé par /me, /auth/login et /auth/register. */
export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

const csrf: Middleware = {
  onRequest({ request }) {
    if (csrfToken && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      request.headers.set("X-CSRF-Token", csrfToken);
    }
    return request;
  },
};

// ---------- Session expirée ----------

const unauthenticatedListeners = new Set<() => void>();

/** Appelé à chaque 401 sur une route qui exige une session (la session locale est alors effacée). */
export function onUnauthenticated(listener: () => void) {
  unauthenticatedListeners.add(listener);
  return () => {
    unauthenticatedListeners.delete(listener);
  };
}

// Un 401 fait partie du parcours normal ici : identifiants incorrects, ou visiteur pas encore connecté.
function isExpected401(request: Request) {
  const path = new URL(request.url).pathname;
  return (
    path.endsWith("/auth/login") ||
    path.endsWith("/auth/register") ||
    (request.method === "GET" && path.endsWith("/me"))
  );
}

const sessionWatcher: Middleware = {
  onResponse({ request, response }) {
    if (response.status === 401 && !isExpected401(request)) {
      unauthenticatedListeners.forEach((listener) => listener());
    }
    return response;
  },
};

export const client = createClient<paths>({
  // Même origine que le front par défaut (proxy /api de Vite, ou reverse proxy en production).
  baseUrl: import.meta.env.VITE_API_URL ?? globalThis.location?.origin ?? "",
  credentials: "include",
  // Résolu à chaque appel : les tests peuvent remplacer `fetch`.
  fetch: (request) => globalThis.fetch(request),
});
client.use(csrf, sessionWatcher);

// ---------- Erreurs ----------

function asProblem(error: unknown, status: number): Problem {
  if (error && typeof error === "object" && "code" in error) return error as Problem;
  return { code: "internal_error", status, detail: "Le serveur est momentanément indisponible." };
}

/** Convertit une erreur de l'API en erreur du domaine (celles que les écrans savent afficher). */
export function toError(error: unknown, response: Response): Error {
  const problem = asProblem(error, response.status);
  if (problem.status === 404 || problem.code === "not_found") return new NotFoundError();
  if (problem.status === 401) return new UnauthenticatedError(problem.detail);
  if (problem.status === 422 && !problem.errors?.length && problem.detail)
    return new ValidationError(problem.detail);
  return new ApiProblemError(problem);
}

/** Déballe une réponse openapi-fetch : renvoie les données ou lève l'erreur traduite. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await call;
  } catch {
    throw new ApiProblemError({
      code: "network_error",
      status: 0,
      detail: "Impossible de joindre le serveur. Vérifiez votre connexion.",
    });
  }
  if (result.error !== undefined || !result.response.ok) throw toError(result.error, result.response);
  return result.data as T;
}
