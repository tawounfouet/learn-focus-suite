import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError } from "@/data/api";
import { UnauthenticatedError } from "@/lib/errors";
import { safeNext } from "@/session/LiveSession";
import { ApiProblemError, client, onUnauthenticated, setCsrfToken, unwrap } from "./client";
import { fetchMe, httpApi, LIVE_FUNCTIONS } from "./index";
import { dataUrlToBlob, uploadFile, uploadVideo } from "./uploads";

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

/** Remplace XMLHttpRequest (envois directs vers le stockage) ; renvoie les PUT reçus. */
function stubXhr(status = 200) {
  const puts: { url: string; type: string | null; size: number }[] = [];
  class FakeXhr {
    status = 0;
    upload: { onprogress?: (e: { loaded: number }) => void } = {};
    onload?: () => void;
    onerror?: () => void;
    private url = "";
    private type: string | null = null;
    open(_method: string, url: string) {
      this.url = url;
    }
    setRequestHeader(name: string, value: string) {
      if (name === "Content-Type") this.type = value;
    }
    getResponseHeader() {
      return `"etag-${puts.length}"`;
    }
    send(body: Blob) {
      puts.push({ url: this.url, type: this.type, size: body.size });
      this.status = status;
      this.upload.onprogress?.({ loaded: body.size });
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  return puts;
}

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

  it("dépose la nouvelle photo puis la place sur le profil ; null la retire", async () => {
    const puts = stubXhr();
    fetchMock
      .mockResolvedValueOnce(json({ uploadId: "up-1", url: "https://r2.example/put" }, 201))
      .mockResolvedValueOnce(json({ uploadId: "up-1", status: "ready", sizeBytes: 3 }))
      .mockResolvedValueOnce(json({ ...me, avatarUrl: "https://r2.example/get" }))
      .mockResolvedValueOnce(json(me));
    const profile = { firstName: "M", lastName: "D", location: "", bio: "", interests: [] };

    const saved = await httpApi.updateProfile("u-me", {
      ...profile,
      avatarDataUrl: "data:image/png;base64,AAAA",
    });
    const [create, complete, patch] = fetchMock.mock.calls.map(([request]) => request);
    expect(await create.json()).toEqual({
      purpose: "avatar",
      contentType: "image/png",
      sizeBytes: 3,
      fileName: "photo.png",
    });
    expect(puts).toEqual([{ url: "https://r2.example/put", type: "image/png", size: 3 }]);
    expect(new URL(complete.url).pathname).toBe("/api/v1/uploads/up-1/complete");
    expect(await patch.json()).toMatchObject({ avatarUploadId: "up-1" });
    expect(saved.avatarDataUrl).toBe("https://r2.example/get");

    await httpApi.updateProfile("u-me", { ...profile, avatarDataUrl: null });
    expect(await fetchMock.mock.calls[3][0].json()).toMatchObject({ avatarUploadId: null });
  });

  it("garde la photo actuelle quand elle n'a pas changé", async () => {
    fetchMock.mockResolvedValueOnce(json(me));
    await httpApi.updateProfile("u-me", {
      firstName: "M",
      lastName: "D",
      location: "",
      bio: "",
      interests: [],
      avatarDataUrl: "https://r2.example/get",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await fetchMock.mock.calls[0][0].json()).not.toHaveProperty("avatarUploadId");
  });
});

describe("rapports (admin)", () => {
  it("convertit les montants et la base du reversement en euros", async () => {
    const money = (month: string) => ({
      month,
      sales: 2,
      grossCents: 11800,
      taxCents: 1966,
      refunds: 1,
      refundsCents: 5900,
      netCents: 4917,
    });
    const { month: _m, ...total } = money("");
    fetchMock.mockResolvedValueOnce(
      json({
        monthly: [
          {
            month: "2026-12",
            enrollments: 3,
            completions: 1,
            revenueCents: 4917,
            newUsers: 2,
            money: money("2026-12"),
          },
        ],
        perCourse: [],
        totals: total,
        perInstructor: [
          { id: "u1", name: "Jean Martin", email: "jean@example.com", monthly: [money("2026-12")], total },
        ],
      }),
    );
    const reports = await httpApi.getAdminReports(3);
    expect(reports.monthly[0].money).toEqual({
      sales: 2,
      gross: 118,
      tax: 19.66,
      refunds: 1,
      refundsAmount: 59,
      net: 49.17,
    });
    expect(reports.totals.net).toBe(49.17);
    expect(reports.perInstructor[0]).toMatchObject({ name: "Jean Martin", total: { gross: 118 } });
    expect(reports.perInstructor[0].monthly[0].key).toBe("2026-12");
  });
});

describe("Studio : leçon seule", () => {
  const out = {
    course: { id: "c1", slug: "docker", title: "Docker", status: "draft", updatedAt: "2026-12-12T10:00:00Z" },
    module: { id: "m1", title: "Intro", position: 1 },
    position: 2,
    previousLessonId: "l1",
    nextLessonId: null,
    lesson: {
      id: "l2",
      title: "Images",
      type: "reading",
      access: "enrolled",
      durationMin: 5,
      summary: "",
      content: [
        { type: "image", key: "uploads/image/u/1/a.png", url: "https://r2/a.png", alt: "A", caption: "" },
      ],
      quiz: [{ id: "q1", prompt: "2 + 2 ?", options: ["3", "4"], answerIndex: 1, explanation: "" }],
      resources: [{ id: "r1", name: "Fiche", kind: "pdf", url: null, hasFile: true }],
      videoId: null,
      video: null,
    },
  };

  it("lit la leçon avec son contexte et enregistre images, quiz et ressources", async () => {
    fetchMock.mockResolvedValueOnce(json(out)).mockResolvedValueOnce(json(out));
    const lesson = await httpApi.getStudioLesson("l2", "ignoré");
    expect(lesson).toMatchObject({ position: 2, previousLessonId: "l1", nextLessonId: null });
    expect(lesson.lesson.quiz[0].answerIndex).toBe(1);

    await httpApi.saveStudioLesson("l2", "ignoré", {
      ...lesson.lesson,
      content: [
        { type: "image", key: "uploads/image/u/1/a.png", url: "https://r2/a.png", alt: "A", caption: "" },
        { type: "image", uploadId: "up-9", url: "data:image/jpeg;base64,AA", alt: "B" },
        { type: "paragraph", text: "**Fin**" },
      ],
      quiz: [
        ...lesson.lesson.quiz,
        { id: "new-1", prompt: "Nouvelle ?", options: ["a", "b"], answerIndex: 0, explanation: "" },
      ],
      videoId: null,
    });
    const body = await (fetchMock.mock.calls[1][0] as Request).json();
    expect(body.content).toEqual([
      { type: "image", alt: "A", caption: "", key: "uploads/image/u/1/a.png" }, // pas d'URL renvoyée
      { type: "image", alt: "B", caption: "", uploadId: "up-9" },
      { type: "paragraph", text: "**Fin**" },
    ]);
    expect(body.quiz.map((q: { id?: string }) => q.id)).toEqual(["q1", undefined]); // nouvelle question sans id
    expect(body.resources).toEqual([{ id: "r1", name: "Fiche", kind: "pdf" }]);
    expect(body.removeVideo).toBe(true);
  });
});

describe("paiements", () => {
  it("ouvre le paiement et renvoie la page Stripe", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ checkoutUrl: "https://checkout.stripe.com/c/1", sessionId: "cs_1" }, 201),
    );
    const result = await httpApi.startCheckout("ignoré", "c1", true);
    expect(result).toEqual({ redirectUrl: "https://checkout.stripe.com/c/1" });
    const [request] = fetchMock.mock.calls.map(([r]) => r);
    expect(new URL(request.url).pathname).toBe("/api/v1/courses/c1/checkout");
    expect(await request.json()).toEqual({ withdrawalWaiver: true });
  });

  it("convertit les paiements de l'admin (centimes → euros) et pagine", async () => {
    const payment = (id: string, extra: Record<string, unknown> = {}) => ({
      id,
      user: { id: "u1", firstName: "Marie", lastName: "Dupont", email: "marie@example.com" },
      course: { id: "c1", slug: "ml", title: "ML" },
      amountCents: 4900,
      taxCents: 817,
      currency: "EUR",
      country: "FR",
      status: "paid",
      paidAt: "2026-12-01T10:00:00Z",
      refundedAt: null,
      refundRequestedAt: null,
      withdrawalWaivedAt: "2026-12-01T09:59:00Z",
      ...extra,
    });
    fetchMock
      .mockResolvedValueOnce(json({ items: [payment("p1")], nextCursor: "c" }))
      .mockResolvedValueOnce(json({ items: [payment("p2", { status: "refunded" })], nextCursor: null }));
    const rows = await httpApi.listAdminPayments();
    expect(rows.map((r) => [r.id, r.status, r.amountEur, r.taxEur, r.course.id])).toEqual([
      ["p1", "paid", 49, 8.17, "ml"],
      ["p2", "refunded", 49, 8.17, "ml"],
    ]);
    expect(new URL(fetchMock.mock.calls[1][0].url).searchParams.get("cursor")).toBe("c");

    fetchMock.mockResolvedValueOnce(json(payment("p1", { refundRequestedAt: "2026-12-02T10:00:00Z" }), 202));
    const refunded = await httpApi.refundPayment("p1", "Demande de l'apprenant");
    expect(refunded.refundRequestedAt).toBe("2026-12-02T10:00:00Z");
    expect(await fetchMock.mock.calls[2][0].json()).toEqual({ reason: "Demande de l'apprenant" });
  });
});

describe("dépôt de fichiers", () => {
  it("envoie une grande vidéo en plusieurs parties et transmet les ETag", async () => {
    const puts = stubXhr();
    const progress: number[] = [];
    fetchMock
      .mockResolvedValueOnce(
        json(
          {
            uploadId: "up-v",
            multipart: { partSize: 4, partUrls: ["https://r2.example/1", "https://r2.example/2"] },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(json({ uploadId: "up-v", status: "ready", sizeBytes: 6 }))
      .mockResolvedValueOnce(json({ videoId: "v-1", tier: "enrolled", status: "ready" }, 201));
    const file = new File(["abcdef"], "cours.mp4", { type: "video/mp4" });

    const video = await uploadVideo(file, "enrolled", (f) => progress.push(f));
    expect(video).toEqual({ videoId: "v-1", tier: "enrolled", status: "ready" });
    expect(puts.map((p) => [p.url, p.size, p.type])).toEqual([
      ["https://r2.example/1", 4, null], // parties : pas de Content-Type
      ["https://r2.example/2", 2, null],
    ]);
    const [, complete, register] = fetchMock.mock.calls.map(([request]) => request);
    expect(await complete.json()).toEqual({
      parts: [
        { partNumber: 1, etag: '"etag-1"' },
        { partNumber: 2, etag: '"etag-2"' },
      ],
    });
    expect(await register.json()).toEqual({ tier: "enrolled", uploadId: "up-v", publishToYoutube: false });
    expect(progress.at(-1)).toBe(1);
  });

  it("signale un refus du stockage", async () => {
    stubXhr(403);
    fetchMock.mockResolvedValueOnce(json({ uploadId: "up-1", url: "https://r2.example/put" }, 201));
    await expect(uploadFile(new Blob(["x"], { type: "image/png" }), "cover", "c.png")).rejects.toThrow(
      "erreur 403",
    );
  });

  it("convertit une image redimensionnée en fichier", () => {
    const blob = dataUrlToBlob("data:image/jpeg;base64,/9j/");
    expect(blob.type).toBe("image/jpeg");
    expect(blob.size).toBe(3); // 0xFF 0xD8 0xFF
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

  it("branche toutes les fonctions de la maquette sur l'API", async () => {
    expect(LIVE_FUNCTIONS).toEqual([
      "listCatalog",
      "getCourseDetail",
      "getUser",
      "updateProfile",
      "updatePreferences",
      "enroll",
      "listMyCourses",
      "setLastLesson",
      "getLesson",
      "getPlayback",
      "submitQuizAttempt",
      "setLessonCompleted",
      "listCertificates",
      "getCertificate",
      "verifyCertificate",
      "listComments",
      "addComment",
      "deleteComment",
      "listReviews",
      "saveMyReview",
      "deleteMyReview",
      "getLearnerDashboard",
      "listNotifications",
      "markNotificationRead",
      "markAllNotificationsRead",
      "listInstructorCourses",
      "getCourseDraft",
      "saveCourse",
      "duplicateCourse",
      "setCourseArchived",
      "requestCourseReview",
      "listModerationCourses",
      "moderateCourse",
      "listUsers",
      "createUser",
      "setUserRole",
      "setUserStatus",
      "listAdminReviews",
      "setReviewHidden",
      "listAuditLog",
      "startCheckout",
      "listAdminPayments",
      "refundPayment",
      "getStudioLesson",
      "saveStudioLesson",
      "listInstructorStudents",
      "sendMessageToLearner",
      "getInstructorDashboard",
      "getInstructorAnalytics",
      "getAdminDashboard",
      "getAdminReports",
      "listStudioCourses",
      "listStudioLessons",
      "bulkStudioCourses",
      "bulkStudioLessons",
      "studioSearch",
      "publishCourseNow",
      "unscheduleCourse",
      "trashCourse",
      "restoreCourse",
      "deleteCourse",
    ]);
    // Plus aucune fonction en attente : le mode réel couvre tous les écrans (J3).
    expect(Object.keys(httpApi).filter((name) => !LIVE_FUNCTIONS.includes(name))).toEqual([]);
  });
});

describe("apprentissage", () => {
  it("inscrit à un cours avec le jeton CSRF", async () => {
    setCsrfToken("jeton-csrf");
    fetchMock.mockResolvedValueOnce(
      json({ id: "e1", courseId: "c1", status: "active", enrolledAt: "2026-12-11T10:00:00Z" }, 201),
    );
    const enrollment = await httpApi.enroll("ignoré", "c1");
    expect(enrollment).toMatchObject({ id: "e1", courseId: "c1", completedLessonIds: [] });
    const request = fetchMock.mock.calls[0][0];
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/api/v1/courses/c1/enrollments");
    expect(request.headers.get("X-CSRF-Token")).toBe("jeton-csrf");
  });

  it("mes cours : seulement les inscriptions actives, avec leur dernière leçon", async () => {
    const enrolled = {
      ...card("a"),
      enrollment: { id: "e1", status: "active", enrolledAt: "2026-12-10T10:00:00Z", lastLessonId: "l2" },
      nextLessonId: "l1",
    };
    fetchMock.mockResolvedValueOnce(json([enrolled]));
    const mine = await httpApi.listMyCourses("ignoré");
    expect(mine.map((c) => c.course.id)).toEqual(["a"]);
    expect(mine[0].enrollment.lastLessonId).toBe("l2");
    expect(mine[0].nextLessonId).toBe("l1");
  });

  it("leçon : le quiz arrive sans les réponses, les ressources avec leur taille", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        id: "l1",
        courseId: "c1",
        moduleId: "m1",
        title: "Quiz",
        type: "quiz",
        access: "enrolled",
        durationMin: 5,
        completed: false,
        summary: "Résumé",
        content: [{ type: "paragraph", text: "Texte" }],
        quiz: [{ id: "q1", prompt: "1 + 1 ?", options: ["1", "2"] }],
        resources: [{ id: "r1", name: "Fiche", kind: "pdf", url: "/fiche.pdf", sizeBytes: 2_621_440 }],
        video: null,
        prevLessonId: null,
        nextLessonId: "l2",
      }),
    );
    const lesson = await httpApi.getLesson("c1", "l1", "ignoré");
    expect(new URL(fetchMock.mock.calls[0][0].url).pathname).toBe("/api/v1/courses/c1/lessons/l1");
    expect(lesson.quiz[0]).toEqual({
      id: "q1",
      prompt: "1 + 1 ?",
      options: ["1", "2"],
      answerIndex: -1,
      explanation: "",
    });
    expect(lesson.resources[0].sizeLabel).toBe("2,5 Mo");
    expect(lesson.access).toBe("enrolled");
  });

  it("quiz : la correction vient du serveur", async () => {
    const result = {
      score: 1,
      total: 1,
      results: [{ questionId: "q1", correct: true, answerIndex: 1, explanation: "Deux." }],
    };
    fetchMock.mockResolvedValueOnce(json(result));
    await expect(httpApi.submitQuizAttempt("l1", [{ questionId: "q1", optionIndex: 1 }])).resolves.toEqual(
      result,
    );
    const request = fetchMock.mock.calls[0][0];
    expect(new URL(request.url).pathname).toBe("/api/v1/lessons/l1/quiz-attempts");
    expect(await request.json()).toEqual({ answers: [{ questionId: "q1", optionIndex: 1 }] });
  });

  it("leçon terminée : progression calculée par le serveur", async () => {
    setCsrfToken("jeton-csrf");
    fetchMock.mockResolvedValueOnce(
      json({ progress: 100, completed: 3, nextLessonId: null, courseCompleted: true, certificateId: null }),
    );
    const result = await httpApi.setLessonCompleted("ignoré", "c1", "l3", true);
    expect(result.courseCompleted).toBe(true);
    expect(result.certificateId).toBeUndefined();
    const request = fetchMock.mock.calls[0][0];
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe("/api/v1/me/courses/c1/lessons/l3/completion");
    expect(await request.json()).toEqual({ completed: true });
  });

  it("détail d'un cours : leçons terminées reprises du sommaire", async () => {
    const lesson = (id: string, completed: boolean) => ({
      id,
      title: id,
      type: "video",
      access: "enrolled",
      durationMin: 5,
      completed,
    });
    fetchMock.mockResolvedValueOnce(
      json({
        ...card("c1"),
        enrollment: { id: "e1", status: "active", enrolledAt: "2026-12-10T10:00:00Z" },
        completed: 1,
        progress: 50,
        modules: [
          { id: "m1", title: "Module", durationMin: 10, lessons: [lesson("l1", true), lesson("l2", false)] },
        ],
        lessonIds: ["l1", "l2"],
      }),
    );
    const detail = await httpApi.getCourseDetail("c1", "ignoré");
    expect(detail.enrollment?.completedLessonIds).toEqual(["l1"]);
    expect(detail.progress).toBe(50);
  });

  it("certificats : liste, détail avec le titulaire, vérification publique", async () => {
    const cert = {
      id: "cert1",
      code: "LH-2026-00001",
      issuedAt: "2026-12-11T10:00:00Z",
      revoked: false,
      course: { id: "c1", title: "Cours 1" },
      instructor: { id: "u1", firstName: "Jean", lastName: "Martin", role: "instructor", bio: "" },
      durationMin: 90,
    };
    const holder = { id: "u2", firstName: "Marie", lastName: "Dupont", role: "learner", bio: "" };
    fetchMock
      .mockResolvedValueOnce(json([cert]))
      .mockResolvedValueOnce(json({ ...cert, holder, verifyUrl: "https://x/verify/LH-2026-00001" }))
      .mockResolvedValueOnce(
        json({
          valid: true,
          revoked: false,
          holderName: "Marie Dupont",
          courseTitle: "Cours 1",
          issuedAt: cert.issuedAt,
        }),
      );
    const [first] = await httpApi.listCertificates("ignoré");
    expect(first.course.title).toBe("Cours 1");
    expect(first.durationMin).toBe(90);
    const detail = await httpApi.getCertificate("cert1");
    expect(detail.learner.lastName).toBe("Dupont");
    expect(detail.certificate.revoked).toBe(false);
    await expect(httpApi.verifyCertificate("LH-2026-00001")).resolves.toMatchObject({ valid: true });
    expect(new URL(fetchMock.mock.calls[2][0].url).pathname).toBe(
      "/api/v1/certificates/verify/LH-2026-00001",
    );
  });

  it("vidéo publique : identifiant YouTube ; sinon URL fournie par l'API", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ tier: "public", youtubeId: "abc" }))
      .mockResolvedValueOnce(json({ tier: "enrolled", url: "/v.mp4", expiresAt: "2026-12-11T12:00:00Z" }));
    await expect(httpApi.getPlayback("l1")).resolves.toEqual({ tier: "public", youtubeId: "abc" });
    await expect(httpApi.getPlayback("l2")).resolves.toEqual({ tier: "enrolled", url: "/v.mp4" });
  });
});

describe("avis et discussion", () => {
  const author = { id: "u2", firstName: "Marie", lastName: "Dupont", role: "learner", bio: "" };

  it("pagine les commentaires et conserve la suppression logique", async () => {
    const c = (id: string, extra = {}) => ({
      id,
      author,
      body: "Bonjour",
      createdAt: "2026-12-11T10:00:00Z",
      parentId: null,
      deleted: false,
      ...extra,
    });
    fetchMock
      .mockResolvedValueOnce(json({ items: [c("c1")], nextCursor: "abc" }))
      .mockResolvedValueOnce(
        json({ items: [c("c2", { parentId: "c1", body: "", deleted: true })], nextCursor: null }),
      );
    const items = await httpApi.listComments("l1");
    expect(items.map((i) => i.id)).toEqual(["c1", "c2"]);
    expect(items[1]).toMatchObject({ parentId: "c1", deleted: true, lessonId: "l1" });
    expect(new URL(fetchMock.mock.calls[1][0].url).searchParams.get("cursor")).toBe("abc");
  });

  it("résume les avis : note, répartition et avis personnel", async () => {
    const review = {
      id: "r1",
      author,
      rating: 5,
      body: "Top",
      createdAt: "2026-12-10T10:00:00Z",
      updatedAt: "2026-12-10T10:00:00Z",
    };
    fetchMock.mockResolvedValueOnce(
      json({
        rating: null,
        reviewCount: 1,
        distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 1 },
        items: [review],
        nextCursor: null,
        mine: review,
      }),
    );
    const summary = await httpApi.listReviews("c1", "ignoré");
    expect(summary.rating).toBeNull();
    expect(summary.distribution[5]).toBe(1);
    expect(summary.mine?.userId).toBe("u2");
  });
});

describe("éditeur de cours", () => {
  const courseOut = (status: string) => ({
    id: "c1",
    slug: "docker",
    title: "Docker pour tous",
    subtitle: "",
    description: "…",
    category: "Cloud",
    level: "beginner",
    tags: [],
    objectives: [],
    priceCents: 2900,
    currency: "EUR",
    status,
    instructorId: "u1",
    coverUrl: "/images/courses/default.svg",
    rating: null,
    reviewCount: 0,
    createdAt: "2026-12-12T08:00:00Z",
    updatedAt: "2026-12-12T08:00:00Z",
    publishedAt: null,
  });
  const draftOut = (status: string) => ({
    course: courseOut(status),
    reviewNote: null,
    revisionRequestedAt: null,
    modules: [{ id: "m1", title: "Intro", lessons: [] }],
  });

  it("enregistre puis soumet à la modération, prix converti en centimes", async () => {
    fetchMock.mockResolvedValueOnce(json(draftOut("draft"))).mockResolvedValueOnce(json(draftOut("review")));
    const course = await httpApi.saveCourse("u1", {
      id: "c1",
      title: "Docker pour tous",
      subtitle: "",
      description: "…",
      category: "Cloud",
      level: "beginner",
      tags: [],
      priceEur: 29,
      coverUrl: "",
      objectives: [],
      status: "review",
      modules: [
        { id: "m1", title: "Intro", lessons: [{ title: "Bienvenue", type: "video", durationMin: 5 }] },
      ],
    });
    const [put, submit] = fetchMock.mock.calls.map((c) => c[0] as Request);
    expect(put.method).toBe("PUT");
    expect(new URL(put.url).pathname).toBe("/api/v1/instructor/courses/c1");
    const body = await put.json();
    expect(body.priceCents).toBe(2900);
    expect(body.modules[0].lessons[0]).toEqual({ title: "Bienvenue", type: "video", durationMin: 5 });
    expect(new URL(submit.url).pathname).toBe("/api/v1/instructor/courses/c1/submit");
    expect(course).toMatchObject({ id: "c1", status: "review", priceEur: 29, moduleIds: ["m1"] });
  });

  it("envoie les ressources et le retrait de la vidéo de chaque leçon", async () => {
    fetchMock.mockResolvedValueOnce(json(draftOut("draft")));
    await httpApi.saveCourse("u1", {
      id: "c1",
      title: "Docker pour tous",
      subtitle: "",
      description: "…",
      category: "Cloud",
      level: "beginner",
      tags: [],
      priceEur: null,
      coverUrl: "/images/courses/default.svg",
      objectives: [],
      status: "draft",
      modules: [
        {
          id: "m1",
          title: "Intro",
          lessons: [
            {
              id: "l1",
              title: "Bienvenue",
              type: "video",
              durationMin: 5,
              videoId: null,
              resources: [
                { id: "r1", name: "Support", kind: "pdf", hasFile: true },
                { name: "Exemples", kind: "zip", uploadId: "up-1", fileName: "exemples.zip" },
                { id: "r2", name: "Docs", kind: "link", url: "https://docs.docker.com" },
              ],
            },
            { id: "l2", title: "Suite", type: "video", durationMin: 5, videoId: "v-1" },
          ],
        },
      ],
    });
    const body = await (fetchMock.mock.calls[0][0] as Request).json();
    const [first, second] = body.modules[0].lessons;
    expect(first.removeVideo).toBe(true);
    expect(first).not.toHaveProperty("videoId");
    expect(first.resources).toEqual([
      { id: "r1", name: "Support", kind: "pdf" }, // fichier existant : source conservée
      { name: "Exemples", kind: "zip", uploadId: "up-1" },
      { id: "r2", name: "Docs", kind: "link", url: "https://docs.docker.com" },
    ]);
    expect(second.videoId).toBe("v-1");
    expect(second).not.toHaveProperty("resources"); // absentes : inchangées
    expect(body).not.toHaveProperty("coverUploadId");
  });

  it("liste les cours du formateur avec revenu en euros et motif de refus", async () => {
    fetchMock.mockResolvedValueOnce(
      json([
        {
          course: courseOut("draft"),
          instructor: { id: "u1", firstName: "Jean", lastName: "Martin", role: "instructor", bio: "" },
          lessonCount: 3,
          durationMin: 30,
          learnerCount: 4,
          progress: 0,
          completed: 0,
          completionRate: 25,
          revenueCents: 0,
          reviewNote: "Ajoutez un quiz",
          revisionRequestedAt: null,
        },
      ]),
    );
    const [row] = await httpApi.listInstructorCourses("u1");
    expect(row).toMatchObject({ completionRate: 25, revenue: 0, lessonCount: 3 });
    expect(row.course.reviewNote).toBe("Ajoutez un quiz");
  });
});

describe("comptes (admin)", () => {
  const row = (id: string) => ({
    user: {
      id,
      email: `${id}@example.com`,
      emailVerified: true,
      firstName: "Inès",
      lastName: "Moreau",
      role: "learner",
      status: "active",
      bio: "",
      location: "",
      timezone: "Europe/Paris",
      interests: [],
      preferences: { courseUpdates: true, learningReminders: true, promotions: false, newsletter: false },
      joinedAt: "2026-01-01T00:00:00Z",
    },
    enrollments: 2,
    coursesOwned: 0,
    lastActiveAt: "2026-12-12T08:00:00Z",
  });

  it("enchaîne les pages et garde la dernière activité", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ items: [row("u1")], nextCursor: "p2" }))
      .mockResolvedValueOnce(json({ items: [row("u2")], nextCursor: null }));
    const rows = await httpApi.listUsers();
    expect(rows.map((r) => r.user.id)).toEqual(["u1", "u2"]);
    expect(rows[0]).toMatchObject({ enrollments: 2, coursesOwned: 0 });
    expect(rows[0].user.lastActiveAt).toBe("2026-12-12T08:00:00Z");
    expect(new URL(fetchMock.mock.calls[1][0].url).searchParams.get("cursor")).toBe("p2");
  });

  it("suspend un compte par PATCH", async () => {
    fetchMock.mockResolvedValueOnce(json({ ...row("u1"), user: { ...row("u1").user, status: "suspended" } }));
    const user = await httpApi.setUserStatus("u1", "suspended");
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.method).toBe("PATCH");
    expect(await request.json()).toEqual({ status: "suspended" });
    expect(user.status).toBe("suspended");
  });
});

describe("modération", () => {
  it("envoie la décision, le motif et les identifiants YouTube", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        course: {
          id: "c1",
          slug: "c1",
          title: "Cours",
          subtitle: "",
          description: "",
          category: "Cloud",
          level: "beginner",
          tags: [],
          objectives: [],
          priceCents: null,
          currency: "EUR",
          status: "published",
          instructorId: "u1",
          coverUrl: "/images/courses/default.svg",
          rating: null,
          reviewCount: 0,
          createdAt: "2026-12-12T08:00:00Z",
          updatedAt: "2026-12-12T08:00:00Z",
          publishedAt: "2026-12-12T08:00:00Z",
        },
        instructor: { id: "u1", firstName: "Jean", lastName: "Martin", role: "instructor", bio: "" },
        lessonCount: 1,
        durationMin: 10,
        learnerCount: 0,
        progress: 0,
        completed: 0,
        reviewNote: null,
        revisionRequestedAt: null,
        pendingYoutube: [],
      }),
    );
    const course = await httpApi.moderateCourse("c1", "publish", undefined, [
      { videoId: "v1", youtubeId: "dQw4w9WgXcQ" },
    ]);
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(new URL(request.url).pathname).toBe("/api/v1/admin/courses/c1/moderation");
    expect(await request.json()).toEqual({
      decision: "publish",
      note: null,
      youtubeIds: [{ videoId: "v1", youtubeId: "dQw4w9WgXcQ" }],
    });
    expect(course.status).toBe("published");
  });
});

describe("tableau de bord et notifications", () => {
  it("convertit les mois de l'API en dates locales", async () => {
    const overview = {
      inProgress: 1,
      completed: 0,
      averageProgress: 25,
      minutesThisMonth: 30,
      minutesTrend: null,
      streak: 2,
      certificates: 0,
    };
    fetchMock.mockResolvedValueOnce(json({ overview, monthlyHours: [{ month: "2026-03", hours: 1.5 }] }));
    const data = await httpApi.getLearnerDashboard("u");
    expect(data.overview.streak).toBe(2);
    const date = new Date(data.monthly[0].date);
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 1]);
    expect(data.monthly[0]).toMatchObject({ key: "2026-03", hours: 1.5 });
  });

  it("liste et marque les notifications", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({
          items: [
            {
              id: "n1",
              kind: "success",
              title: "Inscription confirmée",
              message: "…",
              link: null,
              createdAt: "2026-12-11T10:00:00Z",
              read: false,
            },
          ],
          nextCursor: null,
          unreadCount: 1,
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const [n] = await httpApi.listNotifications("u-me");
    expect(n).toMatchObject({ id: "n1", userId: "u-me", kind: "success", read: false });
    expect(n.link).toBeUndefined();
    await httpApi.markNotificationRead("n1");
    expect(new URL(fetchMock.mock.calls[1][0].url).pathname).toBe("/api/v1/notifications/n1/read");
    await expect(httpApi.markAllNotificationsRead("u-me")).resolves.toBe(true);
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
