# Remédiation de la maquette - LearnHub (dépôt anciennement `learn-focus-suite`)

> **Version** : 1.0 - 8 décembre 2026
> **Base** : commit `205c65b` (3 février 2026) de [tawounfouet/learnhub](https://github.com/tawounfouet/learnhub) (alors nommé `learn-focus-suite`)
> **Source** : audit du 8 décembre 2026 (constats H1–H5, M1–M7, F1–F8)

---

## État de la remédiation (8 décembre 2026)

Les 10 lots sont réalisés sur la branche `remediation/maquette-v1`. Résultat des critères de la section 2, mesurés localement :

| # | Critère | Résultat |
|---|---|---|
| D1 | `npm ci`, lint, `tsc --strict`, tests, build | Atteint. La CI GitHub Actions est configurée ; sa première exécution aura lieu sur la pull request. |
| D2 | 0 vulnérabilité haute ou critique en production | Atteint : `npm audit --omit=dev` → 0 vulnérabilité (2 modérées restantes, outils de développement uniquement). |
| D3 | Aucune erreur console | Atteint sur les 24 routes testées et pendant les parcours e2e. |
| D4 | Aucun défilement horizontal de 360 à 1440 px | Atteint sur les 24 routes, aux 5 largeurs. |
| D5 | 0 violation axe grave ou critique | Atteint sur les 24 routes, en thème clair et sombre (48 audits). |
| D6 | Lighthouse | Accessibilité 100, Bonnes pratiques 100, SEO 100. Performance : 98 à 99 sur ordinateur ; 63 à 82 en simulation mobile dans l'environnement de test (2 processeurs, mesures instables). **À mesurer à nouveau après déploiement.** |
| D7 | Aucun contrôle inerte | Atteint : chaque bouton agit ou est désactivé avec une explication ; vérifié par revue et par les parcours e2e. |
| D8 | Chiffres cohérents partout | Atteint : toutes les valeurs dérivent de `domain/selectors.ts` (tests unitaires). |
| D9 | États chargement, vide, erreur, succès | Atteint : squelettes, `EmptyState`, `ErrorState` avec « Réessayer », toasts ; testables avec `?simulateErrors=1`. |
| D10 | Thèmes clair et sombre complets | Atteint : aucune couleur en dur hors `index.css` ; thème appliqué avant le premier affichage. |
| D11 | Bundle initial < 300 ko gzip | Atteint : environ 130 ko de JavaScript compressé au démarrage ; pages, graphiques, palette et jeu de données chargés à la demande. |

Écarts assumés par rapport au plan, signalés en italique dans les lots ci-dessous :

- réordonnancement des modules et leçons par boutons plutôt que par glisser-déposer ;
- leçons de lecture rendues à partir de blocs structurés plutôt que de Markdown ;
- couvertures en SVG plutôt qu'en WebP ;
- la régression visuelle par captures (`toHaveScreenshot`) et le test manuel au lecteur d'écran restent à faire ;
- protection de branche et déploiements de prévisualisation : réglages à faire côté GitHub et hébergeur.

Défauts supplémentaires corrigés en cours de route : titres d'onglet écrasés par la garde de rôle, `Ctrl + K` sans nom accessible cohérent, tables qui débordaient à 768 px, comparaisons de tendances entre un mois partiel et un mois complet, flash de thème clair en mode sombre.

---

## 1. Objectif

Transformer la maquette Lovable en **démo cliquable complète, sans bug, avec une UX/UI propre** sur mobile comme sur ordinateur.

La démo reste **sans back-end** : les données sont simulées, mais elles sont cohérentes, persistées localement et modifiables. Le prototype doit pouvoir être montré à un client, un jury ou un recruteur sans qu'aucun clic ne trahisse la maquette.

### Hors périmètre (phase « produit », plus tard)

- Back-end réel, base de données, authentification réelle, contrôle d'accès côté serveur.
- Paiement, envoi d'e-mails, hébergement de vidéos.
- Internationalisation : la démo reste en français uniquement.

La couche de données mise en place au lot 1 est conçue pour être remplacée par une vraie API sans toucher aux pages.

---

## 2. Définition de « prêt »

La maquette est considérée prête quand **tous** les critères suivants sont vérifiés, automatiquement quand c'est possible.

| # | Critère | Vérification |
|---|---|---|
| D1 | `npm ci`, `lint`, `tsc --strict`, `test` et `build` passent sans erreur | CI GitHub Actions |
| D2 | `npm audit --omit=dev` : 0 vulnérabilité haute ou critique | CI |
| D3 | Aucune erreur ni avertissement dans la console, sur toutes les routes | Test Playwright |
| D4 | Aucun défilement horizontal à 360, 390, 768, 1024 et 1440 px | Test Playwright (`scrollWidth <= innerWidth`) |
| D5 | 0 violation axe-core « serious » ou « critical » sur toutes les routes | `@axe-core/playwright` |
| D6 | Lighthouse : Accessibilité ≥ 95, Bonnes pratiques ≥ 95, Performance ≥ 85 (mobile) | Lighthouse CI ou manuel |
| D7 | **Aucun contrôle inerte** : chaque bouton, lien, champ ou interrupteur visible a un effet, ou il est retiré | Revue + tests e2e |
| D8 | Données cohérentes partout : un même chiffre (progression, nombre de leçons, etc.) est identique sur toutes les vues | Tests unitaires sur les sélecteurs |
| D9 | Chaque écran gère ses quatre états : chargement, vide, erreur, succès | Revue + stories ou tests |
| D10 | Mode clair et mode sombre complets, sans couleur codée en dur | Revue + capture des deux thèmes |
| D11 | Bundle initial < 300 kB gzip, pages chargées à la demande | Rapport `vite build` |

### Règle UX transversale

> **Si ça ne marche pas, ça n'existe pas.**
> Toute action simulée donne un retour visible : toast, changement d'état, ou navigation.
> Une fonctionnalité non simulable (paiement, par exemple) est affichée comme désactivée, avec une infobulle « Disponible dans la version complète ».

---

## 3. Vue d'ensemble des lots

| Lot | Contenu | Constats traités | Charge estimée | Dépend de |
|---|---|---|---|---|
| 0 | Socle, dépendances, outillage | H4, H5, F1, F2, F5, F7 | 0,5 j | - |
| 1 | Modèle de données et couche mock persistée | H1, M2 | 1,5 j | 0 |
| 2 | Routage, navigation, rôles de démo | M1, routes fantômes, H2 (démo) | 1 j | 1 |
| 3 | Coquille applicative responsive | H3, M3 | 1 j | 2 |
| 4 | Parcours apprenant | M1, M2, M5, M7 | 2 j | 1, 2, 3 |
| 5 | Parcours formateur | M5, M6 | 2 j | 1, 2, 3 |
| 6 | Parcours administrateur | M5 | 1,5 j | 1, 2, 3 |
| 7 | Accessibilité | M4 | 1 j | 3 à 6 |
| 8 | Design system, thème, contenus | F6, F8, cohérence UI | 1 j | 3 |
| 9 | Tests, performance, CI | F3, F4, D1–D11 | 1,5 j | tous |
| | **Total** | **20 constats** | **≈ 13 jours** | |

Découpage conseillé : **une pull request par lot**. Les lots 4, 5 et 6 peuvent avancer en parallèle une fois les lots 1 à 3 fusionnés.

---

## 4. Lot 0 - Socle, dépendances, outillage

**But** : un dépôt qui s'installe, compile en mode strict et ne contient plus de vulnérabilité connue haute ou critique.

### 4.1 Dépendances (versions testées le 8 décembre 2026)

La branche 6 de React Router conserve des failles non corrigées (redirections ouvertes, ReDoS dans `matchPath`). Il faut passer en **v7**. En mode déclaratif (`<BrowserRouter>` + `<Routes>`), la migration ne demande aucun changement de code : le paquet `react-router-dom` v7 réexporte la même API. Les 19 routes ont été vérifiées après montée de version.

```jsonc
// package.json - extraits
"dependencies": {
  "react-router-dom": "^7.18.7",
  "zod": "^4.6.7",                  // ne garder que si utilisé (lot 5)
  "@hookform/resolvers": "^5.9.2"   // idem
},
"devDependencies": {
  "vite": "^6.4.6",
  "vitest": "^4.1.12",
  "@vitejs/plugin-react-swc": "^4.3.3",
  "jsdom": "^26.1.0",
  "lovable-tagger": "^1.3.5"
}
```

Ajouter un fichier `.npmrc` à la racine :

```ini
# npm 10.9 plante (« Cannot read properties of null (reading 'edgesOut') »)
# sur les dépendances paires optionnelles de Vitest 4.
legacy-peer-deps=true
```

Résultat mesuré après ces changements : `npm ci` OK, build OK, `tsc --strict` OK. `npm audit` passe de 27 vulnérabilités (3 critiques, 17 hautes) à **2 modérées, toutes deux sur des outils de développement** (`@tailwindcss/typography` → `postcss-selector-parser`).

### 4.2 Tâches

- [x] Supprimer `bun.lockb`, régénérer `package-lock.json`, ajouter `.npmrc` (H5)
- [x] Appliquer les versions du § 4.1, puis `npm audit fix` (H4)
- [x] `vite.config.ts` : faire écouter le serveur de dev sur `localhost` au lieu de `"::"`, et l'exposer au réseau uniquement par une option (H4)

  ```ts
  server: {
    host: process.env.VITE_HOST ?? "localhost",
    port: 8080,
  },
  ```

- [x] `tsconfig.app.json` et `tsconfig.json` : `"strict": true`, retirer `noImplicitAny: false` et `strictNullChecks: false`. Le code compile déjà en strict sans erreur (F1).
- [x] `eslint.config.js` : réactiver `@typescript-eslint/no-unused-vars` (en `warn`), corriger les 3 erreurs existantes, ajouter `eslint-plugin-jsx-a11y` (F2)
- [x] Ajouter Prettier, avec un script `format` et une vérification `format:check`
- [x] Supprimer le code mort : `pages/Index.tsx`, `components/NavLink.tsx`, `App.css`. Garder `EmptyState`, `LMSSkeleton` et `LMSBadge` **seulement** s'ils sont branchés aux lots 4 à 6 (F5).
- [x] Retirer les dépendances inutilisées après les lots 4 à 6 (vérification avec `npx knip`) (F5)
- [x] `index.html` : `lang="fr"`, vrai titre (« LearnHub - Démo LMS »), description, favicon et image og propres, plus de référence à Lovable (F7)
- [x] `package.json` : `"name": "learnhub-demo"`, `"version": "0.1.0"`, `"engines": { "node": ">=20" }`
- [x] Réécrire `README.md` : présentation, captures, stack, scripts, structure, mention « démo, données simulées » (F7)

**Critères d'acceptation** : D1 et D2 verts en local ; `git grep -i lovable` ne renvoie plus que le plugin `lovable-tagger`.

---

## 5. Lot 1 - Modèle de données et couche mock

**But** : une seule source de vérité, normalisée, accessible uniquement par une couche de services asynchrone. Les pages ne lisent plus jamais de tableau en dur (H1) et tous les chiffres sont **dérivés**, pas stockés (M2).

### 5.1 Arborescence cible

```
src/
  domain/
    types.ts          # types métier
    selectors.ts      # calculs dérivés (progression, stats…) - purs et testés
  data/
    seed/             # jeux de données initiaux (courses.ts, users.ts…)
    mockDb.ts         # base en mémoire + persistance localStorage
    services/         # courses.ts, enrollments.ts, users.ts, notifications.ts
  hooks/queries/      # hooks React Query : useCourse, useEnrollment…
```

### 5.2 Types métier

```ts
// src/domain/types.ts
export type Role = "learner" | "instructor" | "admin";
export type LessonType = "video" | "quiz" | "reading" | "exercise";
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type CourseStatus = "draft" | "review" | "published";

export interface User {
  id: string; name: string; email: string; avatarUrl?: string;
  role: Role; joinedAt: string; // ISO 8601
  bio?: string; location?: string; interests: string[];
}

export interface Lesson {
  id: string; moduleId: string; title: string;
  type: LessonType; durationMin: number;
  description: string; resources: Resource[];
}

export interface Module { id: string; courseId: string; title: string; lessonIds: string[] }

export interface Course {
  id: string; slug: string; title: string; description: string;
  thumbnailUrl: string; instructorId: string; category: string;
  level: CourseLevel; tags: string[]; priceEur: number | null; // null = gratuit
  status: CourseStatus; moduleIds: string[];
  rating: number; reviewCount: number;
}

export interface Enrollment {
  userId: string; courseId: string; enrolledAt: string;
  completedLessonIds: string[]; lastLessonId?: string; completedAt?: string;
}
```

Règles :

- Les libellés affichés (`"Débutant"`, `"Vidéo"`…) viennent d'un dictionnaire unique `src/domain/labels.ts`, jamais d'un ternaire dans un composant. Cela corrige M7 (`reading` affiché « Exercice »).
- Durées stockées en minutes (nombre), puis formatées (« 2 h 30 ») par un utilitaire unique.
- **Chaque cours a ses propres modules et leçons** dans le seed : au moins 3 modules et 10 leçons pour les cours suivis, 1 module minimum pour les autres.

### 5.3 Valeurs dérivées (plus jamais stockées)

```ts
// src/domain/selectors.ts
export const lessonCount = (c: Course, modules: Record<string, Module>) =>
  c.moduleIds.reduce((n, id) => n + modules[id].lessonIds.length, 0);

export const progressPct = (e: Enrollment | undefined, total: number) =>
  !e || total === 0 ? 0 : Math.round((e.completedLessonIds.length / total) * 100);
```

À dériver de la même façon : nombre de cours en cours et terminés, heures d'apprentissage, certificats (cours à 100 %), « leçon suivante » (première leçon non terminée), statistiques formateur et admin.

### 5.4 Couche mock

```ts
// src/data/mockDb.ts - principe
const STORAGE_KEY = "learnhub-demo:v1";
const latency = () => new Promise((r) => setTimeout(r, 150 + Math.random() * 250));

export async function query<T>(read: (db: Db) => T): Promise<T> {
  await latency();
  return structuredClone(read(load()));
}
export async function mutate<T>(write: (db: Db) => T): Promise<T> {
  await latency();
  const db = load(); const result = write(db); save(db);
  return structuredClone(result);
}
export const resetDemo = () => localStorage.removeItem(STORAGE_KEY);
```

- Les services lèvent des erreurs typées (`NotFoundError`, `ValidationError`) que les pages affichent.
- Mode « erreurs simulées » activable avec `?simulateErrors=1`, pour tester les états d'erreur.
- Bouton **« Réinitialiser la démo »** dans Paramètres, qui appelle `resetDemo()` et recharge l'application.
- Les hooks React Query encapsulent tous les accès. Les mutations invalident les requêtes concernées, par exemple marquer une leçon comme terminée invalide `["enrollment", courseId]` et `["learner-stats"]`.

### 5.5 Tâches

- [x] Créer `domain/`, `data/` et `hooks/queries/` comme ci-dessus
- [x] Migrer tout le contenu de `mock/data.ts` et les tableaux en dur de `MyCourses.tsx`, `Students.tsx`, `Analytics.tsx` et `LessonPage.tsx` (ressources, commentaires) vers le seed
- [x] Écrire un seed cohérent : 1 apprenante (Marie), 3 formateurs, 1 admin, 15 apprenants fictifs, 8 cours, inscriptions réalistes
- [x] Remplacer `currentUser` par un hook `useCurrentUser()` lié au rôle de démo (lot 2)
- [x] Supprimer `mock/data.ts`

**Critères d'acceptation** : `git grep -n "mock/data"` est vide ; aucune page n'importe `data/seed` directement ; tests unitaires des sélecteurs verts ; la progression d'un cours est identique sur la carte, la fiche cours et la page leçon (D8).

---

## 6. Lot 2 - Routage, navigation, rôles de démo

### 6.1 Plan des routes cible

| Route | Page | Remarque |
|---|---|---|
| `/` | Tableau de bord apprenant | |
| `/my-courses` | Mes cours (onglets En cours / Terminés) | **nouvelle page** |
| `/certificates` | Mes certificats | **nouvelle page** |
| `/certificates/:certificateId` | Certificat imprimable | **nouvelle page**, CSS print |
| `/catalog` | Catalogue | filtres dans l'URL : `?q=&category=&level=&sort=` |
| `/courses/:courseId` | Fiche cours | ancien `/course/:id` |
| `/courses/:courseId/learn/:lessonId` | Lecteur de leçon | ancien `/lesson/:id` |
| `/instructor` | Tableau de bord formateur | |
| `/instructor/courses` | Mes cours (formateur) | |
| `/instructor/courses/new` | Création de cours | ancien `/instructor/courses/create` |
| `/instructor/courses/:courseId/edit` | Édition de cours | **charge le cours existant** |
| `/instructor/students` | Apprenants | |
| `/instructor/analytics` | Analytics | |
| `/admin` | Tableau de bord admin | |
| `/admin/users` | Gestion des utilisateurs | **nouvelle page** |
| `/admin/courses` | Modération des formations | **nouvelle page** |
| `/admin/reports` | Rapports | **nouvelle page** |
| `/profile` | Profil | accessible depuis le menu utilisateur |
| `/settings` | Paramètres | |
| `/help` | Centre d'aide (FAQ en accordéon) | **nouvelle page** |
| `*` | 404 | dans la coquille, avec un `<Link>` (plus de `<a href>` qui recharge la page) |

- [x] Déclarer les routes dans un tableau typé (`src/app/routes.tsx`), avec `React.lazy` par page (F4)
- [x] Redirections pour les anciennes URL : `/course/:id` → `/courses/:id`, `/lesson/:id` → `/courses/:id/learn/<leçon suivante>`, `/instructor/courses/create` → `/instructor/courses/new`
- [x] `/courses/:courseId/learn` sans leçon → redirige vers la leçon suivante non terminée (« Reprendre »)
- [x] Identifiant inconnu (cours ou leçon) → page « Cours introuvable » avec retour au catalogue, et non le premier cours par défaut comme aujourd'hui
- [x] Remonter en haut de page à chaque navigation (`<ScrollRestoration>` ou équivalent)
- [x] Titre d'onglet par page (`document.title = "Catalogue · LearnHub"`)
- [x] Fil d'Ariane sur les pages de profondeur ≥ 2 (fiche cours, édition, leçon)

### 6.2 Rôles de démo (H2, version maquette)

L'authentification réelle est hors périmètre, mais le rôle ne doit plus dépendre du préfixe d'URL.

- [x] `DemoSessionProvider` : rôle courant `learner | instructor | admin`, persisté en `localStorage`, exposé par `useDemoSession()`
- [x] Le sélecteur « Démo : Changer de vue » modifie le rôle **puis** navigue vers l'accueil du rôle. Il reste visible quand la sidebar est réduite (menu déroulant sur l'avatar).
- [x] Garde `<RequireRole role="admin">` : sur une route d'un autre rôle, afficher « Cette page est réservée aux administrateurs », avec un bouton « Passer en vue Admin (démo) ». Pas de redirection silencieuse.
- [x] Bandeau discret « Mode démonstration - données fictives » dans la coquille, refermable
- [x] Bouton « Déconnexion » : ouvre une boîte de dialogue « Mode démo : réinitialiser la session ? », au lieu d'une icône inerte

**Critères d'acceptation** : chaque route du tableau affiche son propre `<h1>` ; le bouton retour du navigateur fonctionne entre les leçons ; un lien copié vers une leçon ouvre exactement cette leçon.

---

## 7. Lot 3 - Coquille applicative responsive

**Problème** (H3) : `DashboardLayout` applique `paddingLeft: 256px` en style inline, et la sidebar est fixe à toutes les tailles. Sur un écran de 390 px, les pages mesurent de 419 à 836 px de large.

### 7.1 Comportement cible

| Largeur | Sidebar | Bandeau supérieur |
|---|---|---|
| < 768 px | Masquée ; tiroir (`Sheet` shadcn) ouvert par un bouton menu | Menu, logo, recherche (icône qui déplie un champ), notifications, avatar |
| 768–1279 px | Réduite par défaut (72 px, icônes + infobulles) | Champ de recherche complet |
| ≥ 1280 px | Dépliée (256 px), réductible, état persisté | Champ de recherche complet |

### 7.2 Tâches

- [x] Remplacer le padding inline par des classes : `md:pl-[72px]`, et `xl:pl-64` quand la sidebar est dépliée
- [x] Réutiliser le même composant `NavList` dans la sidebar et dans le tiroir mobile ; fermer le tiroir à chaque navigation
- [x] Corriger `useIsMobile` pour qu'il donne la bonne valeur **dès le premier rendu** (cause de M3) :

  ```ts
  const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;
  export function useIsMobile() {
    return React.useSyncExternalStore(
      (cb) => {
        const mql = window.matchMedia(QUERY);
        mql.addEventListener("change", cb);
        return () => mql.removeEventListener("change", cb);
      },
      () => window.matchMedia(QUERY).matches,
      () => false,
    );
  }
  ```

- [x] Lecteur de leçon : le sommaire est un panneau à droite sur desktop et un `Sheet` sur mobile, **fermé par défaut** sur mobile (M3)
- [x] Menu utilisateur (`DropdownMenu`) sur l'avatar : Profil, Paramètres, Aide, changer de vue (démo), Déconnexion
- [x] Notifications : `Popover` shadcn, « Tout marquer comme lu », clic sur une notification → marquée lue + navigation vers sa cible, page « Voir toutes » ou retrait du lien
- [x] Recherche globale du bandeau : Entrée → `/catalog?q=…` ; raccourci `Ctrl/⌘ + K` qui ouvre une palette (`cmdk`, déjà installé) avec cours et pages
- [x] Tables (Students, Admin users) : défilement horizontal **dans** la carte, ou cartes empilées sous 768 px
- [x] En-têtes de page : titre et actions passent à la ligne proprement sous 640 px (`flex-col sm:flex-row`)

**Critères d'acceptation** : D4 vert sur toutes les routes ; navigation complète au clavier dans le tiroir mobile ; aucun contenu masqué sous la sidebar.

---

## 8. Lot 4 - Parcours apprenant

### 8.1 Tableau de bord `/`

- [x] Salutation à partir de `useCurrentUser().firstName` (plus de « Marie » en dur)
- [x] Statistiques dérivées (lot 1) ; supprimer les tendances « +12 % vs mois dernier » si elles ne sont pas calculées
- [x] « Reprendre l'apprentissage » : bouton qui mène **à la leçon suivante non terminée** du cours
- [x] État vide : « Vous n'avez encore commencé aucun cours », avec un bouton vers le catalogue
- [x] Graphique d'activité : couleurs par tokens (lot 8), axe Y titré « Heures »

### 8.2 Catalogue `/catalog`

- [x] Recherche, catégorie, niveau et tri synchronisés avec l'URL ; partage de lien possible
- [x] Recherche sans tenir compte des accents ni de la casse (`normalize("NFD")`)
- [x] Bouton « Filtres » → `Sheet` avec niveau, durée, prix (gratuit / payant), note minimale ; compteur de filtres actifs et bouton « Réinitialiser »
- [x] Bascule grille / liste avec `aria-pressed` et libellés accessibles ; choix persisté
- [x] Badge « Inscrit » ou progression sur les cours déjà suivis
- [x] Prix : un cours gratuit (`priceEur === null` ou `0`) affiche « Gratuit », jamais « 0 » (aujourd'hui `{course.price && …}` affiche `0`)
- [x] État vide avec bouton « Effacer la recherche »

### 8.3 Fiche cours `/courses/:courseId`

- [x] Programme **propre au cours**, modules en `Accordion` (le module en cours est déplié)
- [x] Chaque leçon est un lien vers `/courses/:id/learn/:lessonId` ; leçons verrouillées (icône cadenas + infobulle) tant que l'apprenant n'est pas inscrit
- [x] Bouton « S'inscrire au cours » : cours gratuit → inscription immédiate + toast + bouton qui devient « Commencer » ; cours payant → boîte de dialogue « Paiement simulé », puis inscription
- [x] « Partager » → copie l'URL dans le presse-papiers + toast « Lien copié »
- [x] « Ressources » → ouvre l'onglet Ressources de la première leçon, ou retirer le bouton
- [x] « Ce que vous apprendrez » : contenu propre au cours, dans le seed (aujourd'hui générique)
- [x] Carte formateur avec lien vers une mini-fiche (`Dialog`)
- [x] Plus aucun `<Button>` dans un `<Link>` : utiliser `<Button asChild><Link …/></Button>`

### 8.4 Lecteur de leçon `/courses/:courseId/learn/:lessonId`

- [x] Leçon issue de l'URL ; précédent et suivant naviguent (l'historique du navigateur fonctionne) et franchissent les modules
- [x] Bouton **« Marquer comme terminée »** (mutation), puis passage automatique à la leçon suivante avec un toast ; état « Terminée ✓ » réversible
- [x] Rendu selon le type de leçon :
  - `video` : élément `<video>` natif avec une courte vidéo libre de droits servie localement (ou un lecteur simulé **cohérent** : barre et minuteur qui avancent réellement, pas « 7:23 / 20:15 » fixe) ; contrôles avec libellés
  - `reading` : contenu rendu avec `@tailwindcss/typography` - *à partir de blocs structurés (titres, paragraphes, listes, code, encadrés) plutôt que de Markdown, sans dépendance supplémentaire*
  - `quiz` : 3 à 5 questions à choix multiple, correction, score ; la leçon est terminée si le score ≥ 70 %
  - `exercise` : énoncé + zone de réponse + « Soumettre » (simulé)
- [x] Onglets Description, Ressources et Discussion construits avec `Tabs` shadcn (navigation clavier et rôles ARIA fournis)
- [x] Ressources : téléchargement réel de petits fichiers dans `public/demo-resources/` ; lien externe ouvert dans un nouvel onglet avec `rel="noopener noreferrer"`
- [x] Discussion : publier un commentaire (persisté), répondre, compteur exact (aujourd'hui « 12 commentaires » pour 3 affichés)
- [x] Fin de cours (100 %) : écran de félicitations + certificat généré
- [x] Raccourcis clavier documentés : `←` / `→` pour la leçon précédente ou suivante, `M` pour marquer comme terminée

### 8.5 Mes cours, Certificats, Profil, Paramètres

- [x] `/my-courses` : onglets En cours / Terminés / Tous, tri par dernière activité
- [x] `/certificates` : liste ; page certificat imprimable (`@media print`) et bouton « Télécharger en PDF » via `window.print()`
- [x] `/profile` : formulaire contrôlé (react-hook-form + zod), « Enregistrer » actif seulement s'il y a des modifications, toast de confirmation, persistance ; « Changer la photo » → sélection de fichier, aperçu, stockage en data URL ; centres d'intérêt ajoutables et supprimables
- [x] Un seul bouton de changement de photo (aujourd'hui il y en a deux)
- [x] `/settings` : `Switch` shadcn **fonctionnels** et persistés ; mode sombre réel (lot 8) ; choix de langue désactivé avec une infobulle ; « Désactiver » et « Supprimer le compte » → `AlertDialog` de confirmation, puis réinitialisation de la démo ; les six tuiles de section deviennent des ancres vers des sections réelles, ou disparaissent

---

## 9. Lot 5 - Parcours formateur

### 9.1 Création et édition de cours (M6)

- [x] Formulaire unique `CourseEditor` pour `/new` et `/:courseId/edit` ; en édition, titre « Modifier le cours » et données préchargées (aujourd'hui la route d'édition affiche un formulaire vide intitulé « Créer un nouveau cours »)
- [x] react-hook-form + schéma zod : titre (5 à 100 caractères), description (≥ 50), catégorie et niveau obligatoires, prix ≥ 0, au moins 1 module avec 1 leçon pour publier
- [x] Messages d'erreur sous les champs, `aria-invalid`, focus sur la première erreur
- [x] Champs de titre de leçon et sélecteurs de type **contrôlés** (aujourd'hui `value` sans `onChange` : champ figé)
- [x] Ajouter, renommer, supprimer (avec confirmation) et réordonner modules et leçons - *réordonnancement par boutons monter / descendre, accessibles au clavier ; poignées de glisser-déposer retirées (pas de dépendance supplémentaire)*
- [x] Image de couverture : glisser-déposer et clic réels, contrôle type et taille (≤ 5 Mo), aperçu
- [x] Tags en « chips » (Entrée pour ajouter, croix pour retirer)
- [x] Statut : Brouillon ou « Soumettre pour révision » (le statut « Publié » est réservé à l'admin)
- [x] « Aperçu » → fiche cours en mode aperçu (bandeau « Aperçu »)
- [x] « Enregistrer » → mutation, toast, redirection vers « Mes cours » ; garde de navigation si des modifications ne sont pas enregistrées
- [x] Liste des catégories partagée avec le catalogue (aujourd'hui elle diffère : « Cloud » et « Intelligence Artificielle » manquent)

### 9.2 Mes cours, Apprenants, Analytics

- [x] Mes cours : filtres par statut avec compteurs ; menu d'actions par cours (Modifier, Voir, Dupliquer, Archiver) ; tous les boutons actifs
- [x] Apprenants : recherche + filtre, tri par colonne, pagination ; menu d'actions par ligne (Voir la progression, Envoyer un message simulé) au lieu de l'icône « … » inerte
- [x] Analytics : le sélecteur de période recalcule réellement les graphiques ; libellés en français cohérents (« Analytique » ou « Statistiques », à choisir une fois) ; export CSV réel
- [x] Tableau de bord formateur : statistiques dérivées des cours du formateur connecté

---

## 10. Lot 6 - Parcours administrateur

- [x] `/admin/users` : table paginée, recherche, filtre par rôle ; actions : changer le rôle, suspendre, réactiver (avec confirmation) ; « Ajouter un utilisateur » → `Dialog` avec formulaire validé
- [x] `/admin/courses` : file de modération des cours « En révision » ; actions Publier, Refuser (avec motif) ; le statut se reflète côté formateur
- [x] `/admin/reports` : 3 rapports (inscriptions, revenus, complétion) avec période et export CSV
- [x] « Exporter les données » → téléchargement CSV réel (`Blob` + `URL.createObjectURL`)
- [x] Statut des formations du tableau de bord tiré des données (aujourd'hui il est calculé selon la position dans la liste, `idx === 0 ? "published" : …`)
- [x] « Voir tout » mène aux pages correspondantes

---

## 11. Lot 7 - Accessibilité (WCAG 2.2 AA)

État mesuré : 2 à 7 boutons sans nom accessible par page, aucun `aria-label` ni `htmlFor` dans le code applicatif, 9 imbrications `<button>` dans `<a>` sur la fiche cours (M4).

- [x] Chaque bouton icône a un `aria-label` (menu, notifications, bascule de sidebar, lecture, volume, plein écran, fermer, supprimer…) ; les icônes décoratives ont `aria-hidden`
- [x] Tous les champs utilisent `Label` + `htmlFor` / `id`, ou sont enveloppés par leur label
- [x] Interrupteurs → `Switch` shadcn (`role="switch"`, `aria-checked`)
- [x] Onglets → `Tabs` shadcn ; filtres « pilules » → `ToggleGroup` (ou `aria-pressed`)
- [x] Aucun élément interactif imbriqué : les cartes cliquables utilisent un seul lien
- [x] Lien d'évitement « Aller au contenu » ; `<main id="main">` ; un seul `<h1>` par page, niveaux de titres sans saut
- [x] Focus visible partout (`focus-visible:ring`) ; focus renvoyé au déclencheur à la fermeture des tiroirs et dialogues
- [x] Contrastes ≥ 4,5:1 : vérifier `text-muted-foreground` sur `bg-secondary`, les badges `warning` (orange sur fond clair) et le texte sur les dégradés
- [x] Graphiques : titre et description textuels (`<figure>` + `<figcaption>`) ; tableau de données accessible en alternative
- [x] Images : `alt` descriptif pour les vignettes, `alt=""` pour les avatars décoratifs à côté d'un nom
- [x] Annonces des toasts (`aria-live`, fournies par sonner) ; un seul système de toast (sonner), retirer le doublon `Toaster` / `use-toast`
- [x] Respect de `prefers-reduced-motion` pour les animations (`animate-fade-in`, `animate-pulse-subtle`, barres de progression)
- [x] Cibles tactiles ≥ 24 × 24 px (WCAG 2.5.8), 44 px visé sur mobile

**Critères d'acceptation** : D5 vert ; parcours apprenant complet réalisable au clavier seul ; test rapide au lecteur d'écran (VoiceOver ou NVDA) sur la page leçon.

---

## 12. Lot 8 - Design system, thème et contenus

### 12.1 Thème et couleurs (F6)

Les tokens `--chart-1` à `--chart-5` existent déjà dans `index.css` et `tailwind.config.ts`, mais les graphiques utilisent **74 couleurs HSL codées en dur**.

- [x] Créer `src/lib/chart-theme.ts` et l'utiliser dans tous les graphiques :

  ```ts
  const token = (name: string) => `hsl(var(--${name}))`;
  export const chartTheme = {
    series: [1, 2, 3, 4, 5].map((i) => token(`chart-${i}`)),
    grid: token("border"),
    axis: token("muted-foreground"),
    tooltip: { backgroundColor: token("popover"), border: `1px solid ${token("border")}`, borderRadius: 8 },
  };
  ```

- [x] Mode sombre : `ThemeProvider` de `next-themes` (déjà installé) avec `attribute="class"`, choix Clair / Sombre / Système dans Paramètres et le menu utilisateur ; vérifier chaque page dans les deux thèmes (D10)
- [x] Un composant `ChartContainer` commun (titre, légende, état vide, alternative tabulaire)

### 12.2 Cohérence UI

- [x] Un seul jeu de composants : remplacer les `<input>`, `<select>`, `<textarea>` et boutons maison par `Input`, `Select`, `Textarea`, `Button` shadcn
- [x] Badges de niveau et de statut → un composant `StatusBadge` (réutiliser `LMSBadge`) avec variantes nommées
- [x] États de chargement → `LMSSkeleton` par type de bloc ; états vides → `EmptyState` (illustration, texte, action)
- [x] Échelle d'espacement et de rayons unique ; grille de cartes homogène (même hauteur, contenu tronqué proprement)
- [x] Composant `ImageWithFallback` : placeholder coloré + initiales ou icône si l'image échoue (F8)

  ```tsx
  export function ImageWithFallback({ src, alt, fallback, ...props }: Props) {
    const [failed, setFailed] = useState(!src);
    return failed ? fallback : <img src={src} alt={alt} onError={() => setFailed(true)} loading="lazy" decoding="async" {...props} />;
  }
  ```

- [x] Rapatrier les images en local au lieu de les lier depuis Unsplash ; remplacer les photos de visages réels par des avatars générés (F8) - *couvertures générées en SVG (≈ 3 ko chacune, plus léger que du WebP) ; avatars à initiales*

### 12.3 Contenus et micro-copie

- [x] Ton : vouvoiement partout, verbes d'action sur les boutons (« Enregistrer le cours », pas « Enregistrer » seul quand c'est ambigu)
- [x] Typographie française : espace insécable avant `: ; ! ? %` et `€` (`5 420 apprenants`, `79 €`, `75 %`)
- [x] Nombres et dates : un utilitaire `format.ts` qui appelle `Intl.NumberFormat("fr-FR")` et `Intl.DateTimeFormat("fr-FR")`. Aujourd'hui 15 appels `toLocaleString()` sans locale donnent un affichage qui dépend du navigateur.
- [x] Dates relatives (« il y a 2 heures ») calculées avec `Intl.RelativeTimeFormat` ou `date-fns/locale/fr`, pas écrites en dur
- [x] Glossaire unique : « Formateur » (pas « Instructeur »), « Apprenant », « Formation » ou « Cours » (en choisir un), « Analytique » ou « Statistiques »
- [x] Données du seed datées de façon plausible par rapport à la date du jour (pas de « nouveau » daté de janvier 2025)

---

## 13. Lot 9 - Tests, performance, CI

### 13.1 Tests (F3)

| Niveau | Outil | Contenu minimal |
|---|---|---|
| Unitaire | Vitest | Sélecteurs (progression, stats, leçon suivante), formatage, filtres du catalogue, schémas zod |
| Composant | Vitest + Testing Library | `CourseCard` (gratuit / payant / en cours), `CourseEditor` (validation), `LessonPlayer` (navigation, marquer terminé) |
| Bout en bout | Playwright | 3 parcours ci-dessous, sur Chromium, en 390 px et 1440 px |
| Accessibilité | `@axe-core/playwright` | Toutes les routes, dans les deux thèmes |
| Régression visuelle | Playwright `toHaveScreenshot` | Accueil, catalogue, fiche cours, leçon, admin (clair et sombre) |

Parcours e2e :

1. **Apprenant** : catalogue → recherche « python » → fiche cours → S'inscrire → première leçon → Marquer comme terminée → la progression augmente sur la fiche et sur l'accueil.
2. **Formateur** : nouveau cours → erreurs de validation → saisie valide → Enregistrer → le cours apparaît en Brouillon dans « Mes cours » → Modifier → les données sont préchargées.
3. **Administrateur** : modération → Publier un cours en révision → le cours apparaît dans le catalogue apprenant ; export CSV téléchargé.

Plus un test générique sur toutes les routes, aux 5 largeurs : pas de défilement horizontal (D4), pas d'erreur console (D3).

Objectif de couverture : ≥ 80 % sur `domain/` et `data/`. Pas d'objectif chiffré sur les pages : les tests e2e les couvrent.

### 13.2 Performance (F4)

- [x] `React.lazy` + `Suspense` (avec un squelette) pour chaque page ; Recharts chargé uniquement par les pages qui l'utilisent
- [x] `build.rollupOptions.output.manualChunks` : `react`, `radix`, `charts`
- [x] Images locales en WebP, `loading="lazy"`, dimensions explicites (pas de décalage de mise en page)
- [x] Préchargement au survol des liens de cours (`queryClient.prefetchQuery`)
- [x] Objectif D11 : bundle initial < 300 kB gzip (237 kB aujourd'hui, mais en un seul fichier de 853 kB qui contient toutes les pages)

### 13.3 Intégration continue

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npx tsc -p tsconfig.app.json --noEmit
      - run: npm run test -- --coverage
      - run: npm run build
      - run: npm audit --omit=dev --audit-level=high
  e2e:
    needs: quality
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run build && npm run test:e2e
      - uses: actions/upload-artifact@v4
        if: failure()
        with: { name: playwright-report, path: playwright-report }
```

- [x] Ajouter les scripts `typecheck`, `test:e2e`, `format:check`, et la dépendance `@vitest/coverage-v8` pour `--coverage`
- [ ] Protéger la branche `main` : CI verte obligatoire, 1 relecture - *à faire par le propriétaire du dépôt dans les réglages GitHub*
- [x] Dependabot (npm, hebdomadaire, versions mineures et correctifs groupés)
- [ ] Déploiement de prévisualisation par pull request (Vercel, Netlify ou Cloudflare Pages) - *réécritures SPA prêtes (`public/_redirects`, `vercel.json`) ; il reste à connecter un hébergeur*

---

## 14. Traçabilité des constats de l'audit

| ID | Constat (résumé) | Lot | Preuve de correction |
|---|---|---|---|
| H1 | Aucune couche de données, boutons sans action | 1, 4–6 | `git grep "mock/data"` vide ; e2e des 3 parcours |
| H2 | Pas d'auth, rôle déduit de l'URL | 2 (démo) ; phase produit (réel) | Garde `RequireRole` testée |
| H3 | Mise en page cassée sur mobile | 3 | Test D4 aux 5 largeurs |
| H4 | Dépendances vulnérables, serveur de dev exposé | 0 | `npm audit` en CI ; `vite.config.ts` |
| H5 | `npm ci` échoue, deux lockfiles | 0 | Étape `npm ci` en CI |
| M1 | Navigation des leçons incohérente | 2, 4 | e2e apprenant ; deep link testé |
| M2 | Progression contradictoire | 1 | Tests unitaires des sélecteurs |
| M3 | Panneau de leçon ouvert sur mobile | 3 | Test composant + e2e 390 px |
| M4 | Accessibilité de base | 7 | axe-core en CI |
| M5 | Contrôles inertes | 4–6 | Revue D7 + e2e |
| M6 | Formulaire de cours figé et sans validation | 5 | e2e formateur |
| M7 | Type « reading » affiché « Exercice » | 1 (`labels.ts`) | Test unitaire des libellés |
| F1 | TypeScript laxiste | 0 | `strict: true` + `tsc` en CI |
| F2 | Erreurs de lint, règle désactivée | 0 | `lint` en CI |
| F3 | Pas de tests | 9 | Couverture ≥ 80 % sur le domaine |
| F4 | Bundle unique de 853 kB | 2, 9 | Rapport de build (D11) |
| F5 | Code mort, dépendances inutiles | 0 | `knip` sans alerte |
| F6 | Couleurs codées en dur | 8 | `git grep "hsl("` limité à `index.css` |
| F7 | Métadonnées de gabarit Lovable | 0 | Revue README / `index.html` |
| F8 | Images Unsplash sans repli | 8 | `ImageWithFallback` + images locales |

Défauts supplémentaires relevés pendant la préparation de ce plan, inclus dans les lots ci-dessus :

| Défaut | Lot |
|---|---|
| La route d'édition affiche un formulaire vide intitulé « Créer un nouveau cours » | 5 |
| Un cours gratuit à `0 €` affiche « 0 » sur sa carte (`{course.price && …}`) | 4 |
| `toLocaleString()` sans locale (15 occurrences) : format des nombres variable selon le navigateur | 8 |
| « 12 commentaires » affichés pour 3 commentaires listés | 4 |
| Lecteur vidéo figé sur « 7:23 / 20:15 » et 35 % quelle que soit la leçon | 4 |
| Statut des formations admin calculé selon la position dans la liste | 6 |
| Catégories différentes entre le catalogue et le formulaire de création | 5 |
| Deux systèmes de toast montés (`Toaster` et `Sonner`) | 7 |
| La page 404 recharge l'application via `<a href>` | 2 |
| Deux boutons de changement de photo sur le profil | 4 |

---

## 15. Ordre de livraison

| Semaine | Pull requests |
|---|---|
| S1 | Lot 0 → lot 1 → lot 2 → lot 3 (séquentiels) |
| S2 | Lots 4, 5 et 6 en parallèle, puis lot 8 |
| S3 | Lot 7, lot 9, recette finale contre la définition de « prêt » (§ 2) |

Recette finale : passer la grille D1–D11, puis faire une démo de 10 minutes qui enchaîne les trois parcours e2e sur mobile et sur desktop, en mode clair puis en mode sombre.
