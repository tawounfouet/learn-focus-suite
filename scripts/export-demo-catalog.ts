// Exporte le catalogue de démonstration de la maquette (src/data/seed) en JSON pour le backend :
//   npx tsx scripts/export-demo-catalog.ts
// Le fichier produit (backend/app/scripts/demo_catalog.json) est importé par `python -m app.scripts.seed`.
import { writeFileSync } from "node:fs";
import { buildSeed } from "../src/data/seed";

const DAY = 24 * 3600 * 1000;
const now = new Date();
const db = buildSeed(now);
// Les dates sont exportées en jours avant l'import, pour rester récentes quel que soit le jour de l'import.
const daysAgo = (iso?: string) =>
  iso === undefined ? null : Math.round(((now.getTime() - new Date(iso).getTime()) / DAY) * 10) / 10;

const instructorIds = new Set(db.courses.map((c) => c.instructorId));
const out = {
  instructors: db.users
    .filter((u) => instructorIds.has(u.id))
    .map((u) => ({ key: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, bio: u.bio })),
  courses: db.courses.map((c) => ({
    key: c.id,
    title: c.title,
    subtitle: c.subtitle,
    description: c.description,
    category: c.category,
    level: c.level,
    tags: c.tags,
    objectives: c.objectives,
    priceEur: c.priceEur,
    status: c.status,
    instructor: c.instructorId,
    cover: c.coverUrl,
    rating: c.rating,
    reviewCount: c.reviewCount,
    createdDaysAgo: daysAgo(c.createdAt),
    publishedDaysAgo: daysAgo(c.publishedAt),
    modules: c.moduleIds.map((mid) => {
      const m = db.modules.find((x) => x.id === mid)!;
      return {
        title: m.title,
        lessons: m.lessonIds.map((lid) => {
          const l = db.lessons.find((x) => x.id === lid)!;
          return {
            title: l.title,
            type: l.type,
            durationMin: l.durationMin,
            summary: l.summary,
            content: l.content,
            quiz: l.quiz.map(({ prompt, options, answerIndex, explanation }) => ({
              prompt,
              options,
              answerIndex,
              explanation,
            })),
            resources: l.resources.map(({ name, kind, url }) => ({ name, kind, url })),
          };
        }),
      };
    }),
  })),
};
writeFileSync("backend/app/scripts/demo_catalog.json", JSON.stringify(out, null, 1) + "\n");
console.log(`${out.courses.length} cours, ${out.instructors.length} formateurs exportés.`);
