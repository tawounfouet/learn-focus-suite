import { buildSeed } from "@/data/seed";
import {
  adminOverview,
  courseLessons,
  findEnrollment,
  instructorOverview,
  lastMonths,
  learnerMonthlyHours,
  learnerOverview,
  monthlyCourseActivity,
  nextLessonId,
  progressDistribution,
  progressPct,
  streakDays,
  trendPct,
} from "./selectors";
import type { Enrollment } from "./types";

const NOW = new Date(2026, 11, 8, 12, 0, 0);
const db = buildSeed(NOW);

const enrollment = (done: string[]): Enrollment => ({
  id: "e",
  userId: "u",
  courseId: "c",
  enrolledAt: NOW.toISOString(),
  completedLessonIds: done,
  lastActivityAt: NOW.toISOString(),
});

describe("progressPct", () => {
  it("vaut 0 sans inscription ou sans leçon", () => {
    expect(progressPct(undefined, ["a"])).toBe(0);
    expect(progressPct(enrollment(["a"]), [])).toBe(0);
  });

  it("arrondit et ignore les leçons supprimées du programme", () => {
    expect(progressPct(enrollment(["a"]), ["a", "b", "c"])).toBe(33);
    expect(progressPct(enrollment(["a", "zombie"]), ["a", "b"])).toBe(50);
  });
});

describe("nextLessonId", () => {
  it("renvoie la première leçon non terminée", () => {
    expect(nextLessonId(["a", "b", "c"], enrollment(["a"]))).toBe("b");
  });
  it("revient au début quand tout est terminé ou sans inscription", () => {
    expect(nextLessonId(["a", "b"], enrollment(["a", "b"]))).toBe("a");
    expect(nextLessonId(["a", "b"], undefined)).toBe("a");
    expect(nextLessonId([], undefined)).toBeUndefined();
  });
});

describe("trendPct", () => {
  it("calcule une variation et refuse une base nulle", () => {
    expect(trendPct(120, 100)).toBe(20);
    expect(trendPct(80, 100)).toBe(-20);
    expect(trendPct(10, 0)).toBeNull();
  });
});

describe("lastMonths", () => {
  it("renvoie les mois du plus ancien au plus récent", () => {
    const months = lastMonths(3, NOW);
    expect(months.map((d) => d.getMonth())).toEqual([9, 10, 11]);
  });
});

describe("jeu de données de démonstration", () => {
  it("donne à chaque cours son propre programme", () => {
    const python = db.courses.find((c) => c.id === "python-data-science")!;
    const react = db.courses.find((c) => c.id === "react-typescript")!;
    const pythonTitles = courseLessons(db, python).map((l) => l.title);
    const reactTitles = courseLessons(db, react).map((l) => l.title);
    expect(pythonTitles[0]).toBe("Bienvenue dans le cours");
    expect(reactTitles).not.toContain("Bienvenue dans le cours");
  });

  it("calcule la progression de Marie depuis ses leçons terminées", () => {
    const python = db.courses.find((c) => c.id === "python-data-science")!;
    const ids = courseLessons(db, python).map((l) => l.id);
    const e = findEnrollment(db, "u-marie", python.id);
    expect(progressPct(e, ids)).toBe(Math.round((7 / ids.length) * 100));
    expect(nextLessonId(ids, e)).toBe("python-data-science-m2-l3");
  });

  it("produit une série de 7 jours pour Marie", () => {
    expect(streakDays(db, "u-marie", NOW)).toBe(7);
  });

  it("résume le tableau de bord apprenant de façon cohérente", () => {
    const o = learnerOverview(db, "u-marie", NOW);
    expect(o.inProgress).toBe(3);
    expect(o.completed).toBe(2);
    expect(o.certificates).toBe(2);
    expect(o.averageProgress).toBeGreaterThan(0);
    expect(o.minutesThisMonth).toBeGreaterThan(0);
    const monthly = learnerMonthlyHours(db, "u-marie", 6, NOW);
    expect(monthly).toHaveLength(6);
    expect(monthly.every((m) => m.hours >= 0)).toBe(true);
  });

  it("agrège les statistiques formateur et admin", () => {
    const o = instructorOverview(db, "u-jean", NOW);
    expect(o.totalCourses).toBe(4);
    expect(o.publishedCourses).toBe(2);
    expect(o.totalLearners).toBeGreaterThan(0);
    expect(o.revenue).toBeGreaterThan(0);
    const a = adminOverview(db, NOW);
    expect(a.totalUsers).toBe(db.users.length);
    expect(a.pendingReviews).toBe(1);
    const revenue = monthlyCourseActivity(db, null, 6, NOW).reduce((s, m) => s + m.revenue, 0);
    expect(revenue).toBeLessThanOrEqual(a.revenueTotal);
  });

  it("répartit chaque inscription dans exactement une tranche de progression", () => {
    const ids = new Set(db.courses.map((c) => c.id));
    const total = progressDistribution(db, ids).reduce((s, b) => s + b.count, 0);
    expect(total).toBe(db.enrollments.length);
  });
});
