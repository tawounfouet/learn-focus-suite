import * as mock from "@/data/api";
import type { CourseDetail, CourseSummary, LearnerProgress, ProfileInput, PublicUser } from "@/data/api";
import type { Category, Course, Lesson, NotificationPreferences, User } from "@/domain/types";
import { NotAvailableError } from "@/lib/errors";
import { client, setCsrfToken, unwrap, type Schemas } from "./client";

// Adaptateur HTTP : mêmes signatures que la couche de démo (`src/data/api.ts`), pour que les écrans
// ne changent pas. Les fonctions dont l'API n'existe pas encore lèvent `NotAvailableError`.

type ApiFunctions = {
  [
    K in keyof typeof mock as (typeof mock)[K] extends (...args: never[]) => Promise<unknown> ? K : never
  ]: (typeof mock)[K];
};

// ---------- Conversions API → types du domaine ----------

function toPublicUser(u: Schemas["PublicUserOut"]): PublicUser {
  return { id: u.id, firstName: u.firstName, lastName: u.lastName, role: u.role, bio: u.bio };
}

function toCourse(c: Schemas["CourseOut"], moduleIds: string[] = []): Course {
  return {
    id: c.id,
    title: c.title,
    subtitle: c.subtitle,
    description: c.description,
    category: c.category as Category,
    level: c.level,
    tags: c.tags,
    priceEur: c.priceCents ? c.priceCents / 100 : null,
    status: c.status,
    instructorId: c.instructorId,
    moduleIds,
    objectives: c.objectives,
    coverUrl: c.coverUrl,
    rating: c.rating ?? 0,
    reviewCount: c.reviewCount,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    publishedAt: c.publishedAt ?? undefined,
  };
}

function toSummary(card: Schemas["CourseCardOut"], moduleIds?: string[]): CourseSummary & LearnerProgress {
  return {
    course: toCourse(card.course, moduleIds),
    instructor: toPublicUser(card.instructor),
    lessonCount: card.lessonCount,
    durationMin: card.durationMin,
    learnerCount: card.learnerCount,
    // Les inscriptions arrivent au jalon J2 : pas encore de progression côté API.
    enrollment: undefined,
    progress: card.progress ?? 0,
    completed: card.completed ?? 0,
    nextLessonId: card.nextLessonId ?? undefined,
  };
}

export function toUser(me: Schemas["MeOut"] | Schemas["ProfileOut"]): User {
  return {
    id: me.id,
    firstName: me.firstName,
    lastName: me.lastName,
    email: me.email,
    role: me.role,
    status: me.status,
    joinedAt: me.joinedAt,
    lastActiveAt: me.joinedAt,
    bio: me.bio,
    location: me.location,
    interests: me.interests,
    preferences: me.preferences,
  };
}

// ---------- Fonctions disponibles ----------

export interface CatalogPageFilters {
  q?: string;
  category?: string;
  level?: "beginner" | "intermediate" | "advanced";
  free?: boolean;
  sort?: "popular" | "rating" | "recent" | "price_asc" | "price_desc";
  cursor?: string;
}

export async function fetchCatalogPage(filters: CatalogPageFilters) {
  const page = await unwrap(
    client.GET("/api/v1/courses", {
      params: {
        query: {
          limit: 20,
          cursor: filters.cursor,
          q: filters.q,
          category: filters.category,
          level: filters.level,
          free: filters.free,
          sort: filters.sort,
        },
      },
    }),
  );
  return {
    items: page.items.map((card) => toSummary(card)),
    nextCursor: page.nextCursor ?? undefined,
  };
}

async function listCatalog() {
  // Le catalogue est filtré côté écran : on charge toutes les pages (50 cours par page).
  const items: (CourseSummary & LearnerProgress)[] = [];
  let cursor: string | undefined;
  do {
    const page = await unwrap(client.GET("/api/v1/courses", { params: { query: { limit: 50, cursor } } }));
    items.push(...page.items.map((card) => toSummary(card)));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return items;
}

async function getCourseDetail(courseId: string): Promise<CourseDetail> {
  const d = await unwrap(
    client.GET("/api/v1/courses/{id_or_slug}", { params: { path: { id_or_slug: courseId } } }),
  );
  const courseIdReal = d.course.id;
  const modules = d.modules.map((m) => ({
    id: m.id,
    courseId: courseIdReal,
    title: m.title,
    lessonIds: m.lessons.map((l) => l.id),
    durationMin: m.durationMin,
    lessons: m.lessons.map((l): Lesson => ({
      id: l.id,
      courseId: courseIdReal,
      moduleId: m.id,
      title: l.title,
      type: l.type,
      durationMin: l.durationMin,
      // Contenu, quiz et ressources : GET /courses/{id}/lessons/{lessonId} (jalon J2).
      summary: "",
      content: [],
      quiz: [],
      resources: [],
    })),
  }));
  return {
    ...toSummary(
      d,
      modules.map((m) => m.id),
    ),
    modules,
    lessonIds: d.lessonIds,
  };
}

export async function fetchMe(): Promise<Schemas["MeOut"]> {
  const me = await unwrap(client.GET("/api/v1/me"));
  setCsrfToken(me.csrfToken);
  return me;
}

async function getUser(): Promise<User> {
  return toUser(await fetchMe());
}

async function updateProfile(_userId: string, input: ProfileInput): Promise<User> {
  if (input.avatarDataUrl) {
    throw new NotAvailableError("La photo de profil");
  }
  const me = await unwrap(
    client.PATCH("/api/v1/me", {
      body: {
        firstName: input.firstName,
        lastName: input.lastName,
        location: input.location,
        bio: input.bio,
        interests: Array.from(new Set(input.interests.map((i) => i.trim()).filter(Boolean))),
      },
    }),
  );
  return toUser(me);
}

async function updatePreferences(_userId: string, preferences: NotificationPreferences): Promise<User> {
  return toUser(await unwrap(client.PUT("/api/v1/me/preferences", { body: preferences })));
}

const AVAILABLE = { listCatalog, getCourseDetail, getUser, updateProfile, updatePreferences };

// ---------- Fonctions à venir ----------

const notYet = () => Promise.reject(new NotAvailableError());

const pending = Object.fromEntries(
  Object.entries(mock)
    .filter(([name, value]) => typeof value === "function" && /^[a-z]/.test(name))
    .map(([name]) => [name, notYet]),
);

export const httpApi = { ...pending, ...AVAILABLE } as unknown as ApiFunctions;

/** Noms des fonctions déjà branchées sur l'API réelle (affichés dans la documentation et les tests). */
export const LIVE_FUNCTIONS = Object.keys(AVAILABLE);
