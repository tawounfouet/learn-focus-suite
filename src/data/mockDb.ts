import type { Db } from "@/domain/types";
import type { buildSeed as BuildSeed } from "./seed";
import { DB_VERSION } from "./version";

// Base de données simulée : en mémoire, persistée dans le localStorage du navigateur.
// Toute lecture et écriture passe par `query` / `mutate`, qui simulent la latence d'une API.

export const STORAGE_KEY = "learnhub-demo:db";
const ERRORS_KEY = "learnhub-demo:simulate-errors";

export class SimulatedNetworkError extends Error {
  constructor() {
    super("Erreur réseau simulée. Réessayez dans un instant.");
    this.name = "SimulatedNetworkError";
  }
}

let cache: Db | null = null;
let seedBuilder: typeof BuildSeed | null = null;

/** Le jeu de données initial (≈ 60 ko) n'est chargé qu'à la première visite ou après une réinitialisation. */
async function ensureLoaded(): Promise<void> {
  if (cache || readStored()) return;
  if (!seedBuilder) seedBuilder = (await import("./seed")).buildSeed;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readStored(): Db | null {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Db;
    if (parsed.version === DB_VERSION) {
      cache = parsed;
      return cache;
    }
  } catch {
    // Données corrompues : on repart du jeu initial.
  }
  return null;
}

function load(): Db {
  if (cache) return cache;
  const stored = readStored();
  if (stored) return stored;
  if (!seedBuilder) throw new Error("Jeu de données non chargé : appelez ensureLoaded() avant load().");
  cache = seedBuilder(new Date());
  save(cache);
  return cache;
}

function save(db: Db) {
  cache = db;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Quota dépassé ou navigation privée : la démo continue en mémoire.
  }
}

const isTest = import.meta.env.MODE === "test";

function latency(): Promise<void> {
  if (isTest) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, 60 + Math.random() * 140));
}

/** Active le mode « erreurs simulées » si l'URL contient `?simulateErrors=1` (ou le désactive avec `=0`). */
export function syncSimulatedErrorsFromUrl(search: string) {
  const value = new URLSearchParams(search).get("simulateErrors");
  if (value === null) return;
  try {
    if (value === "1") sessionStorage.setItem(ERRORS_KEY, "1");
    else sessionStorage.removeItem(ERRORS_KEY);
  } catch {
    // ignoré
  }
}

function shouldFail(): boolean {
  try {
    return sessionStorage.getItem(ERRORS_KEY) === "1" && Math.random() < 0.5;
  } catch {
    return false;
  }
}

/**
 * Équivalent de la tâche de fond de l'API : les cours planifiés arrivés à l'heure sont publiés,
 * à la première lecture ou écriture qui suit.
 */
function loadCurrent(): Db {
  const db = load();
  const now = Date.now();
  const due = db.courses.filter(
    (c) => c.status === "scheduled" && c.scheduledAt && new Date(c.scheduledAt).getTime() <= now,
  );
  if (!due.length) return db;
  const next = structuredClone(db);
  for (const course of next.courses) {
    if (!due.some((d) => d.id === course.id)) continue;
    course.status = "published";
    course.publishedAt = course.scheduledAt;
    course.scheduledAt = undefined;
  }
  save(next);
  return next;
}

export async function query<T>(read: (db: Db) => T): Promise<T> {
  await Promise.all([latency(), ensureLoaded()]);
  if (shouldFail()) throw new SimulatedNetworkError();
  return structuredClone(read(loadCurrent()));
}

export async function mutate<T>(write: (db: Db) => T): Promise<T> {
  await Promise.all([latency(), ensureLoaded()]);
  if (shouldFail()) throw new SimulatedNetworkError();
  const db = structuredClone(loadCurrent());
  const result = write(db);
  save(db);
  return structuredClone(result);
}

/** Lecture directe, réservée aux tests. */
export async function peek<T>(read: (db: Db) => T): Promise<T> {
  await ensureLoaded();
  return read(load());
}

/** Remet la démo dans son état initial. */
export function resetDemoData() {
  cache = null;
  storage()?.removeItem(STORAGE_KEY);
}

/** Pour les tests : repartir d'un jeu de données donné. */
export function __setDbForTests(db: Db | null) {
  cache = db;
  if (db) save(db);
  else storage()?.removeItem(STORAGE_KEY);
}

export function newId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${random}`;
}
