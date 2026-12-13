import * as api from "./api";
import { __setDbForTests, peek } from "./mockDb";
import { buildSeed } from "./seed";

beforeEach(() => {
  __setDbForTests(buildSeed(new Date()));
});

describe("catalogue et inscriptions", () => {
  it("n'expose que les cours publiés au catalogue", async () => {
    const catalog = await api.listCatalog("u-marie");
    expect(catalog.length).toBeGreaterThan(0);
    expect(catalog.every((c) => c.course.status === "published")).toBe(true);
  });

  it("cache un brouillon aux apprenants mais pas à son formateur", async () => {
    await expect(api.getCourseDetail("deep-learning", "u-marie")).rejects.toBeInstanceOf(api.NotFoundError);
    const detail = await api.getCourseDetail("deep-learning", "u-jean");
    expect(detail.course.status).toBe("draft");
  });

  it("achète un cours payant : renonciation obligatoire, paiement enregistré une fois", async () => {
    const before = await api.getAdminDashboard();
    await expect(api.enroll("u-marie", "aws-architecte")).rejects.toBeInstanceOf(api.ValidationError);
    await expect(api.startCheckout("u-marie", "aws-architecte", false)).rejects.toBeInstanceOf(
      api.ValidationError,
    );
    expect(await api.startCheckout("u-marie", "aws-architecte", true)).toEqual({});
    await expect(api.startCheckout("u-marie", "aws-architecte", true)).rejects.toBeInstanceOf(
      api.ValidationError,
    );
    const mine = await api.listMyCourses("u-marie");
    expect(mine.filter((m) => m.course.id === "aws-architecte")).toHaveLength(1);
    const after = await api.getAdminDashboard();
    expect(after.overview.revenueTotal - before.overview.revenueTotal).toBe(82.5); // 99 € TTC, 16,50 € de TVA
  });

  it("rembourse : accès retiré, revenu déduit, action au journal", async () => {
    await api.startCheckout("u-marie", "aws-architecte", true);
    const before = await api.getAdminDashboard();
    const [payment] = (await api.listAdminPayments()).filter(
      (p) => p.course.id === "aws-architecte" && p.user.id === "u-marie",
    );
    expect(payment.status).toBe("paid");
    const reportsBefore = await api.getAdminReports(3);
    await expect(api.refundPayment(payment.id, "x")).rejects.toBeInstanceOf(api.ValidationError);
    const refunded = await api.refundPayment(payment.id, "Demande de l'apprenant");
    expect(refunded.status).toBe("refunded");
    await expect(api.refundPayment(payment.id, "Demande de l'apprenant")).rejects.toBeInstanceOf(
      api.ValidationError,
    );
    const mine = await api.listMyCourses("u-marie");
    expect(mine.some((m) => m.course.id === "aws-architecte")).toBe(false);
    const after = await api.getAdminDashboard();
    expect(before.overview.revenueTotal - after.overview.revenueTotal).toBe(82.5);
    // Rapport : remboursement déduit au mois où il a lieu, chez le formateur aussi.
    const reports = await api.getAdminReports(3);
    const current = reports.monthly.at(-1)!.money;
    expect(current.refunds - reportsBefore.monthly.at(-1)!.money.refunds).toBe(1);
    expect(current.refundsAmount - reportsBefore.monthly.at(-1)!.money.refundsAmount).toBe(99);
    expect(reportsBefore.monthly.at(-1)!.money.net - current.net).toBeCloseTo(82.5);
    expect(current.sales).toBe(reportsBefore.monthly.at(-1)!.money.sales);
    expect(reports.totals.net).toBeCloseTo(reports.monthly.reduce((s, m) => s + m.money.net, 0));
    expect(reports.perInstructor.reduce((s, p) => s + p.total.net, 0)).toBeCloseTo(reports.totals.net);
    const [entry] = await api.listAuditLog({ targetType: "payment" });
    expect(entry.action).toBe("payment.refund");
    expect(entry.targetLabel).toContain("Achat de");
  });
});

describe("progression", () => {
  it("met à jour la progression et délivre un certificat à 100 %", async () => {
    await api.enroll("u-marie", "cybersecurite-intro");
    const detail = await api.getCourseDetail("marketing-digital", "u-marie");
    await api.startCheckout("u-marie", "marketing-digital", true);
    let result: api.CompletionResult | undefined;
    for (const id of detail.lessonIds) {
      result = await api.setLessonCompleted("u-marie", "marketing-digital", id, true);
    }
    expect(result?.courseCompleted).toBe(true);
    expect(result?.certificateId).toBeDefined();
    const after = await api.getCourseDetail("marketing-digital", "u-marie");
    expect(after.progress).toBe(100);
    const certs = await api.listCertificates("u-marie");
    expect(certs.some((c) => c.course.id === "marketing-digital")).toBe(true);
  });

  it("refuse de suivre la progression sans inscription", async () => {
    await expect(
      api.setLessonCompleted("u-marie", "aws-architecte", "aws-architecte-m1-l1", true),
    ).rejects.toBeInstanceOf(api.ValidationError);
  });

  it("compte les minutes d'une leçon une seule fois, même décochée puis recochée", async () => {
    const minutes = () =>
      peek((db) => db.activity.filter((a) => a.userId === "u-marie").reduce((sum, a) => sum + a.minutes, 0));
    const lesson = "python-data-science-m1-l1"; // déjà terminée dans les données de démo
    const before = await minutes();
    await api.setLessonCompleted("u-marie", "python-data-science", lesson, false);
    await api.setLessonCompleted("u-marie", "python-data-science", lesson, true);
    expect(await minutes()).toBe(before);

    const detail = await api.getCourseDetail("python-data-science", "u-marie");
    const done = await peek(
      (db) =>
        db.enrollments.find((e) => e.userId === "u-marie" && e.courseId === "python-data-science")!
          .completedLessonIds,
    );
    const fresh = detail.lessonIds.find((id) => !done.includes(id));
    if (!fresh) throw new Error("aucune leçon restante dans les données de démo");
    await api.setLessonCompleted("u-marie", "python-data-science", fresh, true);
    const once = await minutes();
    expect(once).toBeGreaterThan(before);
    await api.setLessonCompleted("u-marie", "python-data-science", fresh, false);
    await api.setLessonCompleted("u-marie", "python-data-science", fresh, true);
    expect(await minutes()).toBe(once);
  });

  it("permet d'annuler une leçon terminée", async () => {
    const before = await api.getCourseDetail("python-data-science", "u-marie");
    await api.setLessonCompleted("u-marie", "python-data-science", "python-data-science-m1-l1", false);
    const after = await api.getCourseDetail("python-data-science", "u-marie");
    expect(after.completed).toBe(before.completed - 1);
  });
});

describe("édition de cours", () => {
  it("crée un brouillon puis le soumet à la modération", async () => {
    const course = await api.saveCourse("u-jean", {
      title: "Statistiques pour tous",
      subtitle: "Les bases",
      description: "Une introduction accessible aux statistiques descriptives et inférentielles.",
      category: "Data Science",
      level: "beginner",
      tags: ["Statistiques"],
      priceEur: 0,
      coverUrl: "",
      objectives: ["Comprendre la moyenne"],
      status: "review",
      modules: [
        { title: "Bases", lessons: [{ title: "Moyenne et médiane", type: "video", durationMin: 12 }] },
      ],
    });
    expect(course.status).toBe("review");
    expect(course.priceEur).toBeNull();
    const draft = await api.getCourseDraft(course.id, "u-jean");
    expect(draft.modules[0].lessons[0].title).toBe("Moyenne et médiane");
    const notifs = await api.listNotifications("u-camille");
    expect(notifs[0].title).toBe("Nouveau cours à modérer");
  });

  it("refuse une soumission sans leçon", async () => {
    await expect(
      api.saveCourse("u-jean", {
        title: "Vide",
        subtitle: "",
        description: "Un cours sans aucune leçon pour tester la validation.",
        category: "Business",
        level: "beginner",
        tags: [],
        priceEur: null,
        coverUrl: "",
        objectives: [],
        status: "review",
        modules: [{ title: "Module", lessons: [] }],
      }),
    ).rejects.toBeInstanceOf(api.ValidationError);
  });

  it("supprime les leçons retirées du programme", async () => {
    const draft = await api.getCourseDraft("nlp-avance", "u-jean");
    draft.modules[0].lessons.splice(0, 1);
    await api.saveCourse("u-jean", { ...draft, status: "draft" });
    const after = await api.getCourseDraft("nlp-avance", "u-jean");
    expect(after.modules[0].lessons).toHaveLength(draft.modules[0].lessons.length);
  });
});

describe("ressources des leçons (éditeur)", () => {
  it("ajoute, renomme et retire des ressources ; un lien doit être en https", async () => {
    const draft = await api.getCourseDraft("nlp-avance", "u-jean");
    const lesson = draft.modules[0].lessons[0];
    const [support, ...others] = lesson.resources ?? [];
    expect(support).toMatchObject({ kind: "pdf", hasFile: true });
    lesson.resources = [
      { ...support, name: "Diapositives" },
      { name: "Article", kind: "link", url: "https://example.org/article" },
    ];
    await api.saveCourse("u-jean", { ...draft, status: "draft" });
    const after = await api.getCourseDraft("nlp-avance", "u-jean");
    expect(after.modules[0].lessons[0].resources?.map((r) => [r.name, r.kind])).toEqual([
      ["Diapositives", "pdf"],
      ["Article", "link"],
    ]);
    expect(others.length).toBeGreaterThan(0);

    after.modules[0].lessons[0].resources = [{ name: "Non sécurisé", kind: "link", url: "http://x.org" }];
    await expect(api.saveCourse("u-jean", { ...after, status: "draft" })).rejects.toBeInstanceOf(
      api.ValidationError,
    );
  });
});

describe("Studio : leçon seule (maquette)", () => {
  it("lit une leçon avec son contexte, enregistre contenu et quiz, refuse les liens non sûrs", async () => {
    const lesson = await api.getStudioLesson("deep-learning-m1-l2", "u-jean");
    expect(lesson.position).toBe(2);
    expect(lesson.previousLessonId).toBe("deep-learning-m1-l1");
    await expect(api.getStudioLesson("deep-learning-m1-l2", "u-anne")).rejects.toBeInstanceOf(
      api.NotFoundError,
    );

    const saved = await api.saveStudioLesson("deep-learning-m1-l2", "u-jean", {
      ...lesson.lesson,
      type: "quiz",
      content: [{ type: "callout", text: "Lisez **attentivement**.", variant: "tip" }],
      quiz: [{ id: "new-1", prompt: "Combien ?", options: ["1", "2"], answerIndex: 1, explanation: "" }],
    });
    expect(saved.lesson.type).toBe("quiz");
    expect(saved.lesson.quiz[0].id).not.toBe("new-1");
    expect(saved.lesson.content).toEqual([
      { type: "callout", text: "Lisez **attentivement**.", variant: "tip" },
    ]);

    await expect(
      api.saveStudioLesson("deep-learning-m1-l2", "u-jean", {
        ...saved.lesson,
        content: [{ type: "paragraph", text: "[piège](javascript:alert(1))" }],
      }),
    ).rejects.toBeInstanceOf(api.ValidationError);
    await expect(
      api.saveStudioLesson("nlp-avance-m1-l1", "u-jean", { ...saved.lesson }),
    ).rejects.toBeInstanceOf(api.ValidationError); // cours en modération
  });
});

describe("Studio : listes, actions groupées, recherche (maquette)", () => {
  it("liste les cours du formateur avec compteurs, tri et pagination ; l'admin voit tout", async () => {
    const mine = await api.listStudioCourses("u-jean");
    expect(mine.counts).toMatchObject({ all: 4, published: 2, draft: 1, review: 1, archived: 0 });
    expect(mine.items.every((r) => r.instructor.id === "u-jean")).toBe(true);
    const byTitle = await api.listStudioCourses("u-jean", { sort: "title", order: "asc" });
    const titles = byTitle.items.map((r) => r.course.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
    const drafts = await api.listStudioCourses("u-jean", { tab: "draft" });
    expect(drafts.items.map((r) => r.course.id)).toEqual(["deep-learning"]);
    const found = await api.listStudioCourses("u-jean", { q: "pyth" });
    expect(found.items.map((r) => r.course.id)).toEqual(["python-data-science"]);
    expect(found.counts.all).toBe(4);

    const all = await api.listStudioCourses("u-camille", { pageSize: 10 });
    expect(all.total).toBeGreaterThan(4);
    expect(all.items.length).toBeLessThanOrEqual(10);
  });

  it("actions groupées : chaque cours à part, échecs détaillés, admin journalisé", async () => {
    const out = await api.bulkStudioCourses("u-jean", ["deep-learning", "nlp-avance", "ux-ui-moderne"], {
      action: "archive",
    });
    expect(out.done).toBe(1);
    expect(out.results.map((r) => r.code)).toEqual([undefined, "validation_error", "not_found"]);
    expect((await api.listStudioCourses("u-jean", { tab: "archived" })).total).toBe(1);

    const moved = await api.bulkStudioCourses("u-camille", ["python-data-science"], {
      action: "set_category",
      category: "Design",
    });
    expect(moved.done).toBe(1);
    const log = await api.listAuditLog({ targetType: "course" });
    expect(log[0].action).toBe("course.edit");

    const lessons = await api.listStudioLessons("u-jean", { courseId: "deep-learning" });
    const ids = lessons.items.slice(0, 2).map((l) => l.id);
    const access = await api.bulkStudioLessons("u-jean", ids, { action: "set_access", access: "public" });
    expect(access.done).toBe(2);
    const open = await api.listStudioLessons("u-jean", { courseId: "deep-learning", access: "public" });
    expect(open.items.map((l) => l.id)).toEqual(expect.arrayContaining(ids));
    expect((await api.listStudioLessons("u-anne", { courseId: "deep-learning" })).total).toBe(0);
  });

  it("recherche globale : périmètre du formateur, personnes pour l'admin", async () => {
    const hits = await api.studioSearch("u-jean", "python");
    expect(
      hits.some((h) => h.kind === "course" && h.href === "/studio/courses/python-data-science/edit"),
    ).toBe(true);
    expect(await api.studioSearch("u-jean", "p")).toEqual([]);
    const people = await api.studioSearch("u-camille", "marie");
    expect(people.some((h) => h.kind === "user" && h.href.startsWith("/studio/users?q="))).toBe(true);
  });

  it("l'admin modifie le cours d'un formateur : le cours lui reste, la modification est journalisée", async () => {
    const draft = await api.getCourseDraft("deep-learning", "u-camille");
    const saved = await api.saveCourse("u-camille", { ...draft, title: "Deep learning (revu)" });
    expect(saved.instructorId).toBe("u-jean");
    const log = await api.listAuditLog({ targetType: "course" });
    expect(log[0]).toMatchObject({ action: "course.edit", targetId: "deep-learning" });
  });
});

describe("Studio : planification et corbeille (maquette)", () => {
  it("date souhaitée, validation vers « planifié », publication à l'heure", async () => {
    const draft = await api.getCourseDraft("deep-learning", "u-jean");
    const soon = new Date(Date.now() + 60_000).toISOString();
    await expect(api.saveCourse("u-jean", { ...draft, scheduledAt: soon })).rejects.toThrow(/5 minutes/);
    const later = new Date(Date.now() + 3 * 86_400_000).toISOString();
    await api.saveCourse("u-jean", { ...draft, scheduledAt: later, status: "review" });
    const moderated = await api.moderateCourse("deep-learning", "publish");
    expect(moderated.status).toBe("scheduled");
    expect((await api.listStudioCourses("u-jean", { tab: "scheduled" })).total).toBe(1);
    // Cours planifié : la date ne se retire pas, la planification s'annule.
    const scheduled = await api.getCourseDraft("deep-learning", "u-jean");
    await expect(api.saveCourse("u-jean", { ...scheduled, scheduledAt: null })).rejects.toThrow(/annulez/);
    expect((await api.publishCourseNow("u-jean", "deep-learning")).status).toBe("published");
  });

  it("corbeille : brouillon seulement, restauration, suppression sans historique", async () => {
    await expect(api.trashCourse("u-jean", "python-data-science")).rejects.toThrow(/archivez/);
    await api.trashCourse("u-jean", "deep-learning");
    const page = await api.listStudioCourses("u-jean");
    expect(page.counts.trash).toBe(1);
    expect(page.items.some((r) => r.course.id === "deep-learning")).toBe(false);
    const draft = await api.getCourseDraft("deep-learning", "u-jean");
    await expect(api.saveCourse("u-jean", draft)).rejects.toThrow(/corbeille/);
    await api.restoreCourse("u-jean", "deep-learning");
    await api.trashCourse("u-jean", "deep-learning");
    await api.deleteCourse("u-jean", "deep-learning");
    expect((await api.listStudioCourses("u-jean")).counts).toMatchObject({ all: 3, trash: 0 });
    // Un cours avec des inscrits ne se supprime pas.
    await api.setCourseArchived("u-jean", "python-data-science", true);
    await api.trashCourse("u-jean", "python-data-science");
    await expect(api.deleteCourse("u-jean", "python-data-science")).rejects.toThrow(/inscrits/);
  });
});

describe("modération et administration", () => {
  it("publie un cours en révision et prévient le formateur", async () => {
    await api.moderateCourse("nlp-avance", "publish");
    const catalog = await api.listCatalog("u-marie");
    expect(catalog.some((c) => c.course.id === "nlp-avance")).toBe(true);
    const notifs = await api.listNotifications("u-jean");
    expect(notifs[0].title).toBe("Cours publié");
  });

  it("exige un motif de refus", async () => {
    await expect(api.moderateCourse("nlp-avance", "reject")).rejects.toBeInstanceOf(api.ValidationError);
    const rejected = await api.moderateCourse("nlp-avance", "reject", "Ajoutez des exercices.");
    expect(rejected.status).toBe("draft");
    expect(rejected.reviewNote).toBe("Ajoutez des exercices.");
  });

  it("crée un utilisateur et refuse les doublons d'e-mail", async () => {
    await api.createUser({ firstName: "Test", lastName: "User", email: "test@example.com", role: "learner" });
    await expect(
      api.createUser({ firstName: "Test", lastName: "Bis", email: "TEST@example.com", role: "learner" }),
    ).rejects.toBeInstanceOf(api.ValidationError);
  });

  it("protège les comptes de démonstration", async () => {
    await expect(api.setUserStatus("u-marie", "suspended")).rejects.toBeInstanceOf(api.ValidationError);
  });
});

describe("discussion et profil", () => {
  it("valide et ajoute un commentaire", async () => {
    await expect(api.addComment("u-marie", "python-data-science-m1-l1", " ")).rejects.toBeInstanceOf(
      api.ValidationError,
    );
    await api.addComment("u-marie", "python-data-science-m1-l1", "Merci pour cette introduction !");
    const comments = await api.listComments("python-data-science-m1-l1");
    expect(comments.at(-1)?.body).toBe("Merci pour cette introduction !");
  });

  it("met à jour le profil en dédoublonnant les centres d'intérêt", async () => {
    const user = await api.updateProfile("u-marie", {
      firstName: " Marie ",
      lastName: "Dupont",
      location: "Lyon",
      bio: "",
      interests: ["Python", "Python", " "],
    });
    expect(user.firstName).toBe("Marie");
    expect(user.interests).toEqual(["Python"]);
  });
});
