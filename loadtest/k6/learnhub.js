// Test de charge de l'API LearnHub (jalon J5) : `docs/operations/LOAD_TEST.md`.
//
//   k6 run -e BASE_URL=http://localhost:8000 -e LOADTEST_PASSWORD=… loadtest/k6/learnhub.js
//
// Objectifs : p95 sous 300 ms en lecture, sous 500 ms en écriture, moins de 1 % d'erreurs.
// À lancer contre une base jetable, limitation de débit coupée (LH_RATE_LIMIT_ENABLED=false), après
// `python -m app.scripts.loadtest_users <LEARNERS>` (comptes k6-<n>@example.com, LOADTEST_PASSWORD).
import http from "k6/http";
import { check, fail } from "k6";
import exec from "k6/execution";

const BASE_URL = (__ENV.BASE_URL || "http://localhost:8000").replace(/\/$/, "");
const API = `${BASE_URL}/api/v1`;
const LEARNERS = Number(__ENV.LEARNERS || 20);
const DURATION = __ENV.DURATION || "3m";
const READ_RATE = Number(__ENV.READ_RATE || 40); // itérations de lecture par seconde
const WRITE_RATE = Number(__ENV.WRITE_RATE || 8); // itérations d'écriture par seconde
const LOGIN_RATE = Number(__ENV.LOGIN_RATE || 1); // connexions par seconde (Argon2, coûteuses)

export const options = {
  scenarios: {
    lecture: {
      executor: "constant-arrival-rate",
      exec: "read",
      rate: READ_RATE,
      timeUnit: "1s",
      duration: DURATION,
      preAllocatedVUs: 20,
      maxVUs: 100,
    },
    ecriture: {
      executor: "constant-arrival-rate",
      exec: "write",
      rate: WRITE_RATE,
      timeUnit: "1s",
      duration: DURATION,
      preAllocatedVUs: 5,
      maxVUs: 40,
    },
    connexion: {
      executor: "constant-arrival-rate",
      exec: "login",
      rate: LOGIN_RATE,
      timeUnit: "1s",
      duration: DURATION,
      preAllocatedVUs: 2,
      maxVUs: 10,
    },
  },
  thresholds: {
    "http_req_duration{kind:read}": ["p(95)<300"],
    "http_req_duration{kind:write}": ["p(95)<500"],
    // Argon2id est volontairement lent : suivi, sans objectif strict au-delà d'une seconde.
    "http_req_duration{kind:auth}": ["p(95)<1000"],
    http_req_failed: ["rate<0.01"],
    // Seuils sans contrainte réelle : ils font apparaître les compteurs par type dans le résumé.
    "http_reqs{kind:read}": ["count>0"],
    "http_reqs{kind:write}": ["count>0"],
    "http_reqs{kind:auth}": ["count>0"],
    checks: ["rate>0.99"],
  },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

const JSON_HEADERS = { "Content-Type": "application/json" };

function sessionCookie(res) {
  const cookie = res.cookies.lh_session;
  return cookie && cookie.length ? cookie[0].value : null;
}

/** Requête d'un compte de test : cookie de session et jeton CSRF transmis explicitement, dans un
 * bocal à cookies vide (sinon les cookies posés par une autre réponse du même VU s'y ajouteraient). */
function as(user, kind, name, extraHeaders = {}) {
  return {
    headers: {
      ...JSON_HEADERS,
      Cookie: `lh_session=${user.cookie}`,
      "X-CSRF-Token": user.csrf,
      ...extraHeaders,
    },
    tags: { kind, name },
    jar: new http.CookieJar(),
  };
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function setup() {
  const health = http.get(`${API}/health`);
  if (health.status !== 200) fail(`API injoignable (${API}/health : ${health.status})`);

  // Cours gratuits du catalogue : inscription sans paiement.
  const catalog = http.get(`${API}/courses?limit=50`).json();
  const free = catalog.items.filter((card) => card.course.priceCents === null);
  if (!free.length) fail("Aucun cours gratuit publié : lancer d'abord `python -m app.scripts.seed`.");
  const courses = free.map((card) => {
    const detail = http.get(`${API}/courses/${card.course.slug}`).json();
    return { id: card.course.id, slug: card.course.slug, lessonIds: detail.lessonIds };
  });

  // Comptes créés avant le test, e-mail vérifié : `python -m app.scripts.loadtest_users <LEARNERS>`.
  const password = __ENV.LOADTEST_PASSWORD;
  if (!password) fail("LOADTEST_PASSWORD manquant (mot de passe des comptes k6-<n>@example.com).");
  const users = [];
  for (let i = 0; i < LEARNERS; i++) {
    const email = `k6-${i}@example.com`;
    const res = http.post(`${API}/auth/login`, JSON.stringify({ email, password }), {
      headers: JSON_HEADERS,
      jar: new http.CookieJar(),
    });
    if (res.status !== 200) fail(`Connexion de ${email} refusée (${res.status}) : ${res.body}`);
    const user = { email, cookie: sessionCookie(res), csrf: res.json().csrfToken };
    for (const course of courses) {
      const enrolled = http.post(
        `${API}/courses/${course.id}/enrollments`,
        null,
        as(user, "setup", "enroll"),
      );
      if (enrolled.status >= 300)
        fail(`Inscription au cours refusée (${enrolled.status}) : ${enrolled.body}`);
    }
    users.push(user);
  }
  return { users, courses, password };
}

/** Navigation : catalogue et fiches publiques, puis espace apprenant. */
export function read(data) {
  const course = pick(data.courses);
  const lessonId = pick(course.lessonIds);
  const user = data.users[exec.scenario.iterationInTest % data.users.length];
  const anon = { tags: { kind: "read" }, jar: new http.CookieJar() };
  const requests = [
    () => http.get(`${API}/courses?limit=20`, { ...anon, tags: { kind: "read", name: "catalogue" } }),
    () =>
      http.get(`${API}/courses?q=${pick(["python", "donnees", "securite", "design"])}`, {
        ...anon,
        tags: { kind: "read", name: "recherche" },
      }),
    () => http.get(`${API}/courses/${course.slug}`, { ...anon, tags: { kind: "read", name: "fiche cours" } }),
    () =>
      http.get(`${API}/courses/${course.slug}/reviews`, { ...anon, tags: { kind: "read", name: "avis" } }),
    () => http.get(`${API}/me`, as(user, "read", "moi")),
    () => http.get(`${API}/me/courses`, as(user, "read", "mes cours")),
    () => http.get(`${API}/me/dashboard`, as(user, "read", "tableau de bord")),
    () => http.get(`${API}/courses/${course.slug}/lessons/${lessonId}`, as(user, "read", "leçon")),
    () => http.get(`${API}/lessons/${lessonId}/comments`, as(user, "read", "commentaires")),
    () => http.get(`${API}/me/notifications`, as(user, "read", "notifications")),
  ];
  const res = pick(requests)();
  check(res, { "lecture : 200": (r) => r.status === 200 });
}

/** Activité d'apprentissage : progression, dernière leçon, commentaires. */
export function write(data) {
  const course = pick(data.courses);
  const lessonId = pick(course.lessonIds);
  const user = data.users[exec.scenario.iterationInTest % data.users.length];
  const roll = Math.random();
  let res;
  if (roll < 0.6) {
    res = http.put(
      `${API}/me/courses/${course.slug}/lessons/${lessonId}/completion`,
      JSON.stringify({ completed: Math.random() < 0.7 }),
      as(user, "write", "progression"),
    );
  } else if (roll < 0.9) {
    res = http.put(
      `${API}/me/courses/${course.slug}/last-lesson`,
      JSON.stringify({ lessonId }),
      as(user, "write", "dernière leçon"),
    );
  } else {
    res = http.post(
      `${API}/lessons/${lessonId}/comments`,
      JSON.stringify({ body: `Commentaire de charge ${exec.scenario.iterationInTest}` }),
      as(user, "write", "commentaire"),
    );
  }
  check(res, { "écriture : 2xx": (r) => r.status >= 200 && r.status < 300 });
}

/** Connexion (Argon2id) : mesurée à part, elle est coûteuse par conception. */
export function login(data) {
  const user = pick(data.users);
  const res = http.post(`${API}/auth/login`, JSON.stringify({ email: user.email, password: data.password }), {
    headers: JSON_HEADERS,
    tags: { kind: "auth", name: "connexion" },
    jar: new http.CookieJar(),
  });
  check(res, { "connexion : 200": (r) => r.status === 200 });
}
