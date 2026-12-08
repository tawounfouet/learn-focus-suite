import * as api from "./api";
import { __setDbForTests } from "./mockDb";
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

  it("inscrit, enregistre le paiement et reste idempotent", async () => {
    const before = await api.getAdminDashboard();
    await api.enroll("u-marie", "aws-architecte");
    await api.enroll("u-marie", "aws-architecte");
    const mine = await api.listMyCourses("u-marie");
    expect(mine.filter((m) => m.course.id === "aws-architecte")).toHaveLength(1);
    const after = await api.getAdminDashboard();
    expect(after.overview.revenueTotal - before.overview.revenueTotal).toBe(99);
  });
});

describe("progression", () => {
  it("met à jour la progression et délivre un certificat à 100 %", async () => {
    await api.enroll("u-marie", "cybersecurite-intro");
    const detail = await api.getCourseDetail("marketing-digital", "u-marie");
    await api.enroll("u-marie", "marketing-digital");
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
