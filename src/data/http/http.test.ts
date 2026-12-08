import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError } from "@/data/api";
import { NotAvailableError, UnauthenticatedError } from "@/lib/errors";
import { safeNext } from "@/session/LiveSession";
import { ApiProblemError, client, onUnauthenticated, setCsrfToken, unwrap } from "./client";
import { fetchMe, httpApi, LIVE_FUNCTIONS } from "./index";

// Réponses de l'API simulées : on vérifie la conversion vers les types du domaine et le protocole
// (pagination, jeton CSRF, erreurs RFC 9457), sans serveur.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status >= 400 ? "application/problem+json" : "application/json" },
  });

const problem = (
  status: number,
  code: string,
  detail: string,
  errors?: { field: string; message: string }[],
) =>
  json(
    { type: `https://learnhub.example/errors/${code}`, title: code, status, code, detail, errors },
    status,
  );

const course = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  slug: `cours-${id}`,
  title: `Cours ${id}`,
  subtitle: "",
  description: "",
  category: "Design",
  level: "beginner",
  tags: [],
  objectives: [],
  priceCents: 4900,
  currency: "EUR",
  status: "published",
  instructorId: "u1",
  coverUrl: "/images/courses/default.svg",
  rating: null,
  reviewCount: 1,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  publishedAt: "2026-01-02T00:00:00Z",
  ...extra,
});

const card = (id: string) => ({
  course: course(id),
  instructor: { id: "u1", firstName: "Jean", lastName: "Martin", role: "instructor", bio: "" },
  lessonCount: 3,
  durationMin: 45,
  learnerCount: 0,
  enrollment: null,
  progress: 0,
  completed: 0,
  nextLessonId: null,
});

const me = {
  id: "u-me",
  email: "marie@example.com",
  emailVerified: false,
  firstName: "Marie",
  lastName: "Dupont",
  role: "learner",
  status: "active",
  bio: "",
  location: "",
  timezone: "Europe/Paris",
  interests: [],
  preferences: { courseUpdates: true, learningReminders: true, promotions: false, newsletter: false },
  avatarUrl: null,
  joinedAt: "2026-12-01T10:00:00Z",
  csrfToken: "jeton-csrf",
};

let fetchMock: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;

beforeEach(() => {
  fetchMock = vi.fn<(request: Request) => Promise<Response>>();
  vi.stubGlobal("fetch", fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("catalogue", () => {
  it("charge toutes les pages et convertit vers les types de la maquette", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ items: [card("a"), card("b")], nextCursor: "c2" }))
      .mockResolvedValueOnce(json({ items: [card("c")], nextCursor: null }));

    const items = await httpApi.listCatalog("ignoré");

    expect(items.map((i) => i.course.id)).toEqual(["a", "b", "c"]);
    expect(items[0].course.priceEur).toBe(49);
    expect(items[0].course.rating).toBe(0); // pas de note sous 3 avis
    expect(items[0].instructor.firstName).toBe("Jean");
    const second = new URL(fetchMock.mock.calls[1][0].url);
    expect(second.pathname).toBe("/api/v1/courses");
    expect(second.searchParams.get("cursor")).toBe("c2");
    expect(second.searchParams.get("limit")).toBe("50");
  });

  it("reconstruit le programme d'un cours (modules, leçons, identifiants)", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        ...card("x"),
        modules: [
          {
            id: "m1",
            title: "Bases",
            durationMin: 30,
            lessons: [
              {
                id: "l1",
                title: "Intro",
                type: "video",
                access: "enrolled",
                durationMin: 10,
                completed: false,
              },
              {
                id: "l2",
                title: "Quiz",
                type: "quiz",
                access: "enrolled",
                durationMin: 20,
                completed: false,
              },
            ],
          },
        ],
        lessonIds: ["l1", "l2"],
      }),
    );

    const detail = await httpApi.getCourseDetail("cours-x", "ignoré");

    expect(new URL(fetchMock.mock.calls[0][0].url).pathname).toBe("/api/v1/courses/cours-x");
    expect(detail.course.moduleIds).toEqual(["m1"]);
    expect(detail.modules[0].lessonIds).toEqual(["l1", "l2"]);
    expect(detail.modules[0].lessons[1]).toMatchObject({ id: "l2", courseId: "x", moduleId: "m1", quiz: [] });
    expect(detail.lessonIds).toEqual(["l1", "l2"]);
  });

  it("traduit un 404 en NotFoundError (pas de nouvelle tentative)", async () => {
    fetchMock.mockResolvedValueOnce(problem(404, "not_found", "Cours introuvable."));
    await expect(httpApi.getCourseDetail("inconnu", "")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("compte", () => {
  it("mémorise le jeton CSRF de /me et l'envoie sur les écritures", async () => {
    fetchMock.mockResolvedValueOnce(json(me)).mockResolvedValueOnce(json({ ...me, bio: "Bonjour" }));

    await fetchMe();
    const updated = await httpApi.updateProfile("u-me", {
      firstName: "Marie",
      lastName: "Dupont",
      location: "",
      bio: "Bonjour",
      interests: [" Python ", "Python", ""],
    });

    const [getMe, patch] = fetchMock.mock.calls.map(([request]) => request);
    expect(getMe.headers.get("X-CSRF-Token")).toBeNull(); // lecture : pas de jeton
    expect(patch.method).toBe("PATCH");
    expect(patch.headers.get("X-CSRF-Token")).toBe("jeton-csrf");
    expect(await patch.json()).toMatchObject({ bio: "Bonjour", interests: ["Python"] });
    expect(updated.bio).toBe("Bonjour");
  });

  it("refuse la photo de profil tant que les dépôts de fichiers n'existent pas", async () => {
    await expect(
      httpApi.updateProfile("u-me", {
        firstName: "M",
        lastName: "D",
        location: "",
        bio: "",
        interests: [],
        avatarDataUrl: "data:image/png;base64,AAAA",
      }),
    ).rejects.toBeInstanceOf(NotAvailableError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("erreurs et session", () => {
  it("expose le détail par champ des erreurs de validation", async () => {
    fetchMock.mockResolvedValueOnce(
      problem(409, "conflict", "Un compte existe déjà avec cette adresse e-mail.", [
        { field: "email", message: "Adresse déjà utilisée." },
      ]),
    );

    const error = await unwrap(client.POST("/api/v1/auth/register", { body: {} as never })).catch((e) => e);

    expect(error).toBeInstanceOf(ApiProblemError);
    expect(error.problem.code).toBe("conflict");
    expect(error.fieldError("email")).toBe("Adresse déjà utilisée.");
  });

  it("signale une session expirée, sauf pour la vérification de session et la connexion", async () => {
    const listener = vi.fn();
    const stop = onUnauthenticated(listener);
    fetchMock
      .mockResolvedValueOnce(problem(401, "unauthenticated", "Connectez-vous."))
      .mockResolvedValueOnce(problem(401, "invalid_credentials", "E-mail ou mot de passe incorrect."))
      .mockResolvedValueOnce(problem(401, "unauthenticated", "Connectez-vous."));

    await expect(fetchMe()).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(
      unwrap(client.POST("/api/v1/auth/login", { body: { email: "a@b.c", password: "x" } })),
    ).rejects.toThrow("E-mail ou mot de passe incorrect.");
    expect(listener).not.toHaveBeenCalled();

    await expect(httpApi.updatePreferences("u", me.preferences)).rejects.toBeInstanceOf(UnauthenticatedError);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it("transforme une panne réseau en message lisible", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(httpApi.listCatalog("")).rejects.toThrow("Impossible de joindre le serveur");
  });

  it("indique les fonctions qui ne sont pas encore branchées", async () => {
    expect(LIVE_FUNCTIONS).toEqual([
      "listCatalog",
      "getCourseDetail",
      "getUser",
      "updateProfile",
      "updatePreferences",
    ]);
    await expect(httpApi.getLearnerDashboard("u")).rejects.toBeInstanceOf(NotAvailableError);
    await expect(httpApi.enroll("u", "c")).rejects.toBeInstanceOf(NotAvailableError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("redirection après connexion", () => {
  it("n'accepte que des chemins internes", () => {
    expect(safeNext("/courses/abc?x=1")).toBe("/courses/abc?x=1");
    expect(safeNext("https://evil.example")).toBe("/catalog");
    expect(safeNext("//evil.example")).toBe("/catalog");
    expect(safeNext("/\\evil.example")).toBe("/catalog");
    expect(safeNext(null)).toBe("/catalog");
  });
});
