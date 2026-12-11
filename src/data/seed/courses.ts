import type { Category, CourseLevel, CourseStatus, LessonType, QuizQuestion } from "@/domain/types";

// Catalogue de la démo. Chaque cours a son propre programme, ses quiz et ses ressources.

export type LessonDef = [title: string, type: LessonType, durationMin: number];

export interface ModuleDef {
  title: string;
  lessons: LessonDef[];
}

export interface CourseDef {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: Category;
  level: CourseLevel;
  tags: string[];
  priceEur: number | null;
  status: CourseStatus;
  instructorId: string;
  objectives: string[];
  rating: number;
  reviewCount: number;
  /** Mois écoulés depuis la publication (ou la création pour un brouillon). */
  ageMonths: number;
  /** Points clés réutilisés dans les leçons. */
  takeaways: string[];
  code?: { language: string; snippet: string };
  docsUrl: string;
  quiz: Omit<QuizQuestion, "id">[];
  modules: ModuleDef[];
}

export const COURSE_DEFS: CourseDef[] = [
  {
    id: "python-data-science",
    title: "Python pour la data science",
    subtitle: "NumPy, Pandas et Matplotlib, de zéro à votre première analyse",
    description:
      "Apprenez Python et les bibliothèques essentielles de l'analyse de données. Vous installerez votre environnement, maîtriserez les bases du langage, manipulerez des tableaux avec NumPy et des jeux de données réels avec Pandas, puis produirez vos premiers graphiques.",
    category: "Data Science",
    level: "intermediate",
    tags: ["Python", "NumPy", "Pandas", "Analyse de données"],
    priceEur: null,
    status: "published",
    instructorId: "u-jean",
    objectives: [
      "Écrire des scripts Python lisibles et structurés",
      "Manipuler des tableaux numériques avec NumPy",
      "Nettoyer et explorer un jeu de données avec Pandas",
      "Produire des graphiques clairs avec Matplotlib",
    ],
    rating: 4.8,
    reviewCount: 2341,
    ageMonths: 14,
    takeaways: [
      "Un code lisible vaut mieux qu'un code astucieux",
      "La vectorisation NumPy évite les boucles lentes",
      "Toujours inspecter les données avant de les analyser",
      "Un graphique doit répondre à une seule question",
      "Les fonctions rendent le code réutilisable et testable",
    ],
    code: {
      language: "python",
      snippet: `import pandas as pd

ventes = pd.read_csv("ventes.csv", parse_dates=["date"])
par_mois = ventes.groupby(ventes["date"].dt.to_period("M"))["montant"].sum()
print(par_mois.tail())`,
    },
    docsUrl: "https://docs.python.org/fr/3/tutorial/",
    quiz: [
      {
        prompt: "Quel type Python est immuable ?",
        options: ["list", "dict", "tuple", "set"],
        answerIndex: 2,
        explanation:
          "Un tuple ne peut plus être modifié après sa création, contrairement aux listes, dictionnaires et ensembles.",
      },
      {
        prompt: "Que renvoie `len([1, 2, 3])` ?",
        options: ["2", "3", "4", "Une erreur"],
        answerIndex: 1,
        explanation: "`len` renvoie le nombre d'éléments de la liste, ici 3.",
      },
      {
        prompt: "Quelle méthode Pandas affiche les premières lignes d'un DataFrame ?",
        options: ["first()", "top()", "head()", "start()"],
        answerIndex: 2,
        explanation: "`df.head()` affiche les 5 premières lignes par défaut.",
      },
      {
        prompt: "Pourquoi préférer une opération vectorisée NumPy à une boucle `for` ?",
        options: [
          "Elle est plus lisible mais plus lente",
          "Elle est exécutée en code compilé, donc bien plus rapide",
          "Elle consomme moins de mémoire dans tous les cas",
          "Elle est obligatoire en Python 3",
        ],
        answerIndex: 1,
        explanation:
          "Les opérations NumPy s'exécutent en C sur des tableaux contigus, ce qui évite le coût de l'interpréteur à chaque itération.",
      },
    ],
    modules: [
      {
        title: "Introduction à Python",
        lessons: [
          ["Bienvenue dans le cours", "video", 5],
          ["Installer Python et Jupyter", "video", 15],
          ["Votre premier programme", "video", 20],
          ["Variables et types de données", "reading", 25],
          ["Quiz : les bases de Python", "quiz", 10],
        ],
      },
      {
        title: "Structures de contrôle",
        lessons: [
          ["Conditions if / else", "video", 20],
          ["Boucles for et while", "video", 25],
          ["Exercice : FizzBuzz revisité", "exercise", 30],
          ["Écrire ses propres fonctions", "video", 35],
          ["Quiz : structures de contrôle", "quiz", 15],
        ],
      },
      {
        title: "NumPy pour le calcul scientifique",
        lessons: [
          ["Introduction à NumPy", "video", 20],
          ["Tableaux et vectorisation", "video", 30],
          ["Opérations et broadcasting", "reading", 25],
          ["Exercice : statistiques descriptives", "exercise", 45],
          ["Quiz : NumPy", "quiz", 10],
        ],
      },
      {
        title: "Pandas et visualisation",
        lessons: [
          ["Découvrir le DataFrame", "video", 30],
          ["Nettoyer des données réelles", "reading", 30],
          ["Graphiques avec Matplotlib", "video", 25],
          ["Projet final : analyser un jeu de données", "exercise", 60],
        ],
      },
    ],
  },
  {
    id: "ux-ui-moderne",
    title: "Design UX/UI moderne",
    subtitle: "De la recherche utilisateur au prototype haute fidélité",
    description:
      "Maîtrisez les principes du design d'interface et concevez des expériences utiles et agréables. Le cours couvre la recherche utilisateur, l'architecture de l'information, le prototypage dans Figma et les tests d'utilisabilité.",
    category: "Design",
    level: "beginner",
    tags: ["UX", "UI", "Figma", "Accessibilité"],
    priceEur: null,
    status: "published",
    instructorId: "u-sophie",
    objectives: [
      "Mener des entretiens utilisateurs et en tirer des besoins",
      "Structurer une interface avec une hiérarchie visuelle claire",
      "Construire un prototype interactif dans Figma",
      "Organiser et analyser un test d'utilisabilité",
    ],
    rating: 4.9,
    reviewCount: 1856,
    ageMonths: 11,
    takeaways: [
      "Partir d'un problème utilisateur, pas d'une solution",
      "La hiérarchie visuelle guide le regard",
      "Le contraste et la taille du texte conditionnent l'accessibilité",
      "Tester tôt coûte moins cher que corriger tard",
      "Un système de design évite les incohérences",
    ],
    docsUrl: "https://www.w3.org/WAI/fundamentals/accessibility-intro/fr",
    quiz: [
      {
        prompt: "Quel est l'objectif principal d'un entretien utilisateur ?",
        options: [
          "Vendre le produit",
          "Comprendre les besoins et le contexte",
          "Valider la palette de couleurs",
          "Rédiger le cahier des charges technique",
        ],
        answerIndex: 1,
        explanation:
          "L'entretien sert à comprendre les besoins, les habitudes et les frustrations, avant toute solution.",
      },
      {
        prompt: "Quel ratio de contraste minimal le WCAG AA demande-t-il pour du texte courant ?",
        options: ["2:1", "3:1", "4,5:1", "7:1"],
        answerIndex: 2,
        explanation: "Le niveau AA exige 4,5:1 pour le texte courant (3:1 pour le grand texte).",
      },
      {
        prompt:
          "Combien de participants suffisent souvent pour repérer l'essentiel des problèmes d'un test d'utilisabilité ?",
        options: ["1", "5", "50", "500"],
        answerIndex: 1,
        explanation:
          "Cinq participants révèlent généralement la majorité des problèmes majeurs ; on itère ensuite.",
      },
      {
        prompt: "À quoi sert un wireframe ?",
        options: [
          "Définir l'identité visuelle",
          "Structurer le contenu sans se soucier du style",
          "Coder l'interface",
          "Mesurer la performance",
        ],
        answerIndex: 1,
        explanation: "Le wireframe fixe la structure et la hiérarchie avant les choix graphiques.",
      },
    ],
    modules: [
      {
        title: "Comprendre ses utilisateurs",
        lessons: [
          ["Qu'est-ce que l'UX ?", "video", 12],
          ["Préparer un entretien utilisateur", "reading", 20],
          ["Personas et parcours", "video", 25],
          ["Quiz : recherche utilisateur", "quiz", 10],
        ],
      },
      {
        title: "Concevoir l'interface",
        lessons: [
          ["Hiérarchie visuelle", "video", 22],
          ["Couleur, typographie et contraste", "reading", 25],
          ["Exercice : wireframe d'une page d'accueil", "exercise", 40],
          ["Systèmes de design", "video", 30],
        ],
      },
      {
        title: "Prototyper et tester",
        lessons: [
          ["Prototyper dans Figma", "video", 35],
          ["Organiser un test d'utilisabilité", "reading", 20],
          ["Exercice : test guérilla", "exercise", 45],
          ["Quiz : prototypage et tests", "quiz", 10],
        ],
      },
    ],
  },
  {
    id: "react-typescript",
    title: "React et TypeScript avancé",
    subtitle: "Patterns, performance et typage pour des applications robustes",
    description:
      "Développez des applications web modernes avec React et TypeScript. Vous approfondirez les hooks, la gestion d'état, le typage générique des composants, la performance et les tests.",
    category: "Développement web",
    level: "advanced",
    tags: ["React", "TypeScript", "Frontend", "Tests"],
    priceEur: null,
    status: "published",
    instructorId: "u-pierre",
    objectives: [
      "Typer précisément props, hooks et composants génériques",
      "Choisir la bonne stratégie de gestion d'état",
      "Diagnostiquer et corriger les rendus inutiles",
      "Tester les composants comme un utilisateur",
    ],
    rating: 4.7,
    reviewCount: 3201,
    ageMonths: 9,
    takeaways: [
      "Un composant fait une seule chose",
      "L'état dérivé se calcule, il ne se stocke pas",
      "Mesurer avant d'optimiser",
      "Les types guident le refactoring",
      "Tester le comportement, pas l'implémentation",
    ],
    code: {
      language: "tsx",
      snippet: `function List<T>({ items, render }: { items: T[]; render: (item: T) => React.ReactNode }) {
  return <ul>{items.map((item, i) => <li key={i}>{render(item)}</li>)}</ul>;
}`,
    },
    docsUrl: "https://react.dev/learn",
    quiz: [
      {
        prompt: "Quand un `useEffect` sans tableau de dépendances s'exécute-t-il ?",
        options: ["Une seule fois au montage", "Après chaque rendu", "Jamais", "Uniquement au démontage"],
        answerIndex: 1,
        explanation: "Sans tableau de dépendances, l'effet s'exécute après chaque rendu.",
      },
      {
        prompt: "Quel type TypeScript rend toutes les propriétés d'un objet optionnelles ?",
        options: ["Required<T>", "Readonly<T>", "Partial<T>", "Pick<T, K>"],
        answerIndex: 2,
        explanation: "`Partial<T>` rend chaque propriété de T optionnelle.",
      },
      {
        prompt: "Que faut-il faire d'une valeur calculable à partir des props ?",
        options: [
          "La stocker dans un useState",
          "La calculer pendant le rendu",
          "La mettre dans un contexte",
          "La synchroniser avec useEffect",
        ],
        answerIndex: 1,
        explanation:
          "Une valeur dérivée se calcule pendant le rendu ; la stocker crée des désynchronisations.",
      },
      {
        prompt: "À quoi sert `React.memo` ?",
        options: [
          "Mémoriser une valeur",
          "Éviter le rendu d'un composant si ses props n'ont pas changé",
          "Persister l'état",
          "Charger un composant à la demande",
        ],
        answerIndex: 1,
        explanation: "`React.memo` saute le rendu d'un composant quand ses props sont identiques.",
      },
    ],
    modules: [
      {
        title: "Fondations typées",
        lessons: [
          ["Configurer un projet strict", "video", 15],
          ["Typer les props et les événements", "reading", 25],
          ["Composants génériques", "video", 30],
          ["Quiz : TypeScript et React", "quiz", 10],
        ],
      },
      {
        title: "Hooks et état",
        lessons: [
          ["useEffect sans pièges", "video", 30],
          ["Hooks personnalisés", "video", 25],
          ["État serveur avec React Query", "reading", 30],
          ["Exercice : un hook useDebounce typé", "exercise", 40],
        ],
      },
      {
        title: "Performance",
        lessons: [
          ["Profiler un rendu", "video", 25],
          ["memo, useMemo et useCallback", "reading", 20],
          ["Découpage du code et lazy loading", "video", 20],
        ],
      },
      {
        title: "Tests",
        lessons: [
          ["Testing Library : les principes", "video", 25],
          ["Exercice : tester un formulaire", "exercise", 45],
          ["Quiz : performance et tests", "quiz", 10],
        ],
      },
    ],
  },
  {
    id: "ml-fondamentaux",
    title: "Machine learning : les fondamentaux",
    subtitle: "Régression, classification et évaluation de modèles avec scikit-learn",
    description:
      "Une introduction complète au machine learning supervisé : préparation des données, modèles linéaires, arbres de décision, validation croisée et métriques. Chaque notion est appliquée sur un cas concret avec scikit-learn.",
    category: "Intelligence artificielle",
    level: "intermediate",
    tags: ["Machine learning", "scikit-learn", "Python"],
    priceEur: 79,
    status: "published",
    instructorId: "u-jean",
    objectives: [
      "Préparer un jeu de données pour l'apprentissage",
      "Entraîner et comparer plusieurs modèles",
      "Choisir une métrique adaptée au problème",
      "Éviter le surapprentissage",
    ],
    rating: 4.8,
    reviewCount: 1923,
    ageMonths: 1,
    takeaways: [
      "Séparer entraînement et test avant toute chose",
      "Une baseline simple sert de référence",
      "La métrique dépend du coût des erreurs",
      "La validation croisée stabilise l'évaluation",
      "Plus de données bat souvent un meilleur modèle",
    ],
    code: {
      language: "python",
      snippet: `from sklearn.model_selection import cross_val_score
from sklearn.ensemble import RandomForestClassifier

scores = cross_val_score(RandomForestClassifier(), X, y, cv=5, scoring="f1")
print(scores.mean())`,
    },
    docsUrl: "https://scikit-learn.org/stable/user_guide.html",
    quiz: [
      {
        prompt: "Qu'est-ce que le surapprentissage ?",
        options: [
          "Un modèle trop simple",
          "Un modèle qui apprend le bruit des données d'entraînement",
          "Un entraînement trop long",
          "Un jeu de test trop grand",
        ],
        answerIndex: 1,
        explanation: "Le modèle colle aux données d'entraînement, bruit compris, et généralise mal.",
      },
      {
        prompt: "Quelle métrique privilégier pour détecter une fraude rare ?",
        options: [
          "L'exactitude (accuracy)",
          "Le rappel et la précision",
          "L'erreur quadratique moyenne",
          "Le R²",
        ],
        answerIndex: 1,
        explanation:
          "Avec des classes déséquilibrées, l'exactitude est trompeuse ; précision et rappel mesurent ce qui compte.",
      },
      {
        prompt: "À quoi sert la validation croisée ?",
        options: [
          "Accélérer l'entraînement",
          "Estimer la performance de façon plus fiable",
          "Nettoyer les données",
          "Réduire le nombre de variables",
        ],
        answerIndex: 1,
        explanation: "Elle moyenne la performance sur plusieurs découpages des données.",
      },
    ],
    modules: [
      {
        title: "Préparer les données",
        lessons: [
          ["Le cycle d'un projet de ML", "video", 15],
          ["Séparer entraînement et test", "reading", 20],
          ["Encoder et normaliser", "video", 25],
          ["Quiz : préparation", "quiz", 10],
        ],
      },
      {
        title: "Premiers modèles",
        lessons: [
          ["Régression linéaire", "video", 30],
          ["Classification et arbres de décision", "video", 30],
          ["Exercice : prédire le prix d'un logement", "exercise", 50],
          ["Forêts aléatoires", "reading", 25],
        ],
      },
      {
        title: "Évaluer et améliorer",
        lessons: [
          ["Choisir la bonne métrique", "video", 25],
          ["Validation croisée", "reading", 20],
          ["Exercice : optimiser les hyperparamètres", "exercise", 45],
          ["Quiz : évaluation", "quiz", 10],
        ],
      },
    ],
  },
  {
    id: "marketing-digital",
    title: "Marketing digital stratégique",
    subtitle: "SEO, publicité, réseaux sociaux et mesure de la performance",
    description:
      "Construisez une stratégie marketing digitale complète et mesurable : référencement naturel, campagnes payantes, réseaux sociaux, e-mailing et pilotage par les indicateurs.",
    category: "Marketing",
    level: "beginner",
    tags: ["SEO", "SEA", "Réseaux sociaux", "Analytics"],
    priceEur: 59,
    status: "published",
    instructorId: "u-claire",
    objectives: [
      "Définir des objectifs et des indicateurs mesurables",
      "Optimiser un site pour le référencement naturel",
      "Lancer et piloter une campagne payante",
      "Construire un tableau de bord marketing",
    ],
    rating: 4.6,
    reviewCount: 1450,
    ageMonths: 7,
    takeaways: [
      "Un objectif sans indicateur ne se pilote pas",
      "Le contenu utile reste le premier levier SEO",
      "Tester une variable à la fois",
      "Le coût d'acquisition se compare à la valeur client",
      "Chaque canal a son rôle dans le parcours",
    ],
    docsUrl: "https://developers.google.com/search/docs?hl=fr",
    quiz: [
      {
        prompt: "Que mesure le coût d'acquisition client (CAC) ?",
        options: [
          "Le chiffre d'affaires par client",
          "Le coût moyen pour gagner un nouveau client",
          "Le taux de clic",
          "Le nombre de visites",
        ],
        answerIndex: 1,
        explanation: "Le CAC divise les dépenses d'acquisition par le nombre de nouveaux clients.",
      },
      {
        prompt: "Qu'est-ce qu'un test A/B ?",
        options: [
          "Deux campagnes sur deux réseaux",
          "La comparaison de deux variantes sur des publics équivalents",
          "Un audit SEO",
          "Un sondage client",
        ],
        answerIndex: 1,
        explanation:
          "On expose deux variantes à des publics comparables pour mesurer l'effet d'un seul changement.",
      },
      {
        prompt: "Quel élément compte le plus pour le référencement naturel ?",
        options: [
          "Le nombre de mots-clés répétés",
          "Un contenu utile qui répond à l'intention de recherche",
          "La couleur du site",
          "Le prix des produits",
        ],
        answerIndex: 1,
        explanation:
          "Les moteurs privilégient les pages qui répondent le mieux à l'intention de l'internaute.",
      },
    ],
    modules: [
      {
        title: "Stratégie et objectifs",
        lessons: [
          ["Du plan marketing aux objectifs SMART", "video", 18],
          ["Choisir ses indicateurs", "reading", 20],
          ["Quiz : stratégie", "quiz", 10],
        ],
      },
      {
        title: "Acquisition",
        lessons: [
          ["Référencement naturel : les bases", "video", 30],
          ["Campagnes payantes", "video", 25],
          ["Exercice : audit SEO d'une page", "exercise", 40],
          ["Réseaux sociaux et contenu", "reading", 25],
        ],
      },
      {
        title: "Mesure et optimisation",
        lessons: [
          ["Construire un tableau de bord", "video", 25],
          ["Tests A/B", "reading", 20],
          ["Exercice : plan de campagne", "exercise", 45],
          ["Quiz : mesure", "quiz", 10],
        ],
      },
    ],
  },
  {
    id: "aws-architecte",
    title: "AWS : architecte solutions",
    subtitle: "Préparer la certification AWS Solutions Architect Associate",
    description:
      "Concevez des architectures cloud fiables, sécurisées et économiques sur AWS. Le cours suit le programme de la certification Solutions Architect Associate : calcul, stockage, réseau, bases de données, sécurité et haute disponibilité.",
    category: "Cloud",
    level: "advanced",
    tags: ["AWS", "Cloud", "Architecture", "Certification"],
    priceEur: 99,
    status: "published",
    instructorId: "u-antoine",
    objectives: [
      "Choisir les services de calcul et de stockage adaptés",
      "Concevoir un réseau VPC sécurisé",
      "Mettre en place la haute disponibilité",
      "Optimiser les coûts d'une architecture",
    ],
    rating: 4.9,
    reviewCount: 987,
    ageMonths: 5,
    takeaways: [
      "Concevoir pour la panne",
      "Le moindre privilège par défaut",
      "Plusieurs zones de disponibilité pour la résilience",
      "Le stockage se choisit selon le mode d'accès",
      "Surveiller les coûts dès le premier jour",
    ],
    code: {
      language: "bash",
      snippet: `aws s3api create-bucket --bucket mon-bucket-demo --region eu-west-3 \\
  --create-bucket-configuration LocationConstraint=eu-west-3`,
    },
    docsUrl: "https://docs.aws.amazon.com/fr_fr/",
    quiz: [
      {
        prompt: "Quel service AWS fournit du stockage objet ?",
        options: ["EC2", "S3", "RDS", "VPC"],
        answerIndex: 1,
        explanation: "Amazon S3 est le service de stockage objet.",
      },
      {
        prompt: "Pourquoi déployer sur plusieurs zones de disponibilité ?",
        options: [
          "Pour réduire la latence mondiale",
          "Pour résister à la panne d'un centre de données",
          "C'est obligatoire",
          "Pour payer moins cher",
        ],
        answerIndex: 1,
        explanation: "Plusieurs zones isolées permettent de continuer à servir si l'une tombe.",
      },
      {
        prompt: "Que signifie le principe du moindre privilège ?",
        options: [
          "Donner tous les droits aux administrateurs",
          "N'accorder que les permissions strictement nécessaires",
          "Supprimer les comptes inactifs",
          "Chiffrer toutes les données",
        ],
        answerIndex: 1,
        explanation: "Chaque identité ne reçoit que les droits indispensables à sa tâche.",
      },
    ],
    modules: [
      {
        title: "Fondamentaux du cloud AWS",
        lessons: [
          ["Régions, zones et services", "video", 20],
          ["IAM et le moindre privilège", "video", 30],
          ["Le modèle de responsabilité partagée", "reading", 15],
          ["Quiz : fondamentaux", "quiz", 10],
        ],
      },
      {
        title: "Calcul et stockage",
        lessons: [
          ["EC2 et l'autoscaling", "video", 35],
          ["S3, EBS et EFS", "video", 30],
          ["Exercice : héberger un site statique", "exercise", 45],
          ["Choisir son stockage", "reading", 20],
        ],
      },
      {
        title: "Réseau et bases de données",
        lessons: [
          ["Concevoir un VPC", "video", 40],
          ["RDS et DynamoDB", "video", 30],
          ["Exercice : architecture trois tiers", "exercise", 60],
          ["Quiz : réseau et données", "quiz", 10],
        ],
      },
      {
        title: "Résilience et coûts",
        lessons: [
          ["Haute disponibilité", "video", 30],
          ["Surveiller avec CloudWatch", "reading", 20],
          ["Optimiser les coûts", "video", 25],
          ["Examen blanc", "quiz", 30],
        ],
      },
    ],
  },
  {
    id: "javascript-moderne",
    title: "JavaScript moderne (ES6+)",
    subtitle: "Les bases solides du langage du web",
    description:
      "Revoyez JavaScript avec la syntaxe moderne : let et const, fonctions fléchées, déstructuration, modules, promesses et async/await. Un passage obligé avant React ou Node.js.",
    category: "Développement web",
    level: "beginner",
    tags: ["JavaScript", "ES6", "Frontend"],
    priceEur: null,
    status: "published",
    instructorId: "u-marc",
    objectives: [
      "Utiliser la syntaxe ES6+ au quotidien",
      "Comprendre la portée et les fermetures",
      "Écrire du code asynchrone lisible avec async/await",
      "Organiser son code en modules",
    ],
    rating: 4.7,
    reviewCount: 4102,
    ageMonths: 20,
    takeaways: [
      "const par défaut, let si la variable change",
      "Les fonctions fléchées n'ont pas leur propre this",
      "async/await rend l'asynchrone séquentiel à lire",
      "Un module expose une interface claire",
      "Toujours gérer les erreurs des promesses",
    ],
    code: {
      language: "javascript",
      snippet: `const charger = async (url) => {
  const reponse = await fetch(url);
  if (!reponse.ok) throw new Error(\`HTTP \${reponse.status}\`);
  return reponse.json();
};`,
    },
    docsUrl: "https://developer.mozilla.org/fr/docs/Web/JavaScript/Guide",
    quiz: [
      {
        prompt: "Quelle est la différence entre `let` et `const` ?",
        options: [
          "Aucune",
          "Une variable `const` ne peut pas être réaffectée",
          "`let` est global",
          "`const` ne fonctionne qu'avec des nombres",
        ],
        answerIndex: 1,
        explanation: "`const` interdit la réaffectation (l'objet référencé peut toutefois être modifié).",
      },
      {
        prompt: "Que renvoie une fonction déclarée `async` ?",
        options: ["Une valeur", "Une promesse", "Un callback", "undefined"],
        answerIndex: 1,
        explanation: "Une fonction `async` renvoie toujours une promesse.",
      },
      {
        prompt: "Que fait `const { a } = objet` ?",
        options: [
          "Crée un objet",
          "Extrait la propriété `a` dans une variable",
          "Supprime `a`",
          "Copie l'objet",
        ],
        answerIndex: 1,
        explanation: "C'est la déstructuration : la propriété `a` est copiée dans une constante du même nom.",
      },
    ],
    modules: [
      {
        title: "Syntaxe moderne",
        lessons: [
          ["let, const et la portée", "video", 15],
          ["Fonctions fléchées", "video", 15],
          ["Déstructuration et spread", "reading", 20],
          ["Quiz : syntaxe", "quiz", 10],
        ],
      },
      {
        title: "Asynchrone",
        lessons: [
          ["Promesses", "video", 25],
          ["async / await", "video", 20],
          ["Exercice : appeler une API", "exercise", 35],
          ["Gérer les erreurs", "reading", 15],
        ],
      },
      {
        title: "Organiser son code",
        lessons: [
          ["Modules ES", "video", 15],
          ["Classes et prototypes", "reading", 20],
          ["Exercice : mini-application", "exercise", 45],
          ["Quiz final", "quiz", 15],
        ],
      },
    ],
  },
  {
    id: "cybersecurite-intro",
    title: "Introduction à la cybersécurité",
    subtitle: "Comprendre les menaces et adopter les bons réflexes",
    description:
      "Découvrez les principales menaces (hameçonnage, rançongiciels, failles applicatives) et les mesures qui protègent réellement : mots de passe, authentification forte, mises à jour et sauvegardes.",
    category: "Cybersécurité",
    level: "beginner",
    tags: ["Sécurité", "OWASP", "Bonnes pratiques"],
    priceEur: null,
    status: "published",
    instructorId: "u-anne",
    objectives: [
      "Reconnaître une tentative d'hameçonnage",
      "Choisir une politique de mots de passe efficace",
      "Comprendre les failles web les plus courantes",
      "Mettre en place une stratégie de sauvegarde",
    ],
    rating: 4.8,
    reviewCount: 2210,
    ageMonths: 16,
    takeaways: [
      "L'authentification forte bloque la majorité des prises de compte",
      "Les mises à jour corrigent des failles connues",
      "Une sauvegarde non testée n'est pas une sauvegarde",
      "Vérifier l'expéditeur avant de cliquer",
      "Ne jamais faire confiance aux données saisies",
    ],
    docsUrl: "https://cyber.gouv.fr/bonnes-pratiques-protegez-vous",
    quiz: [
      {
        prompt: "Quelle mesure protège le mieux un compte contre le vol de mot de passe ?",
        options: [
          "Un mot de passe plus court",
          "L'authentification multifacteur",
          "Changer de navigateur",
          "Désactiver les mises à jour",
        ],
        answerIndex: 1,
        explanation: "Avec un second facteur, un mot de passe volé ne suffit plus.",
      },
      {
        prompt: "Qu'est-ce que la règle de sauvegarde 3-2-1 ?",
        options: [
          "3 copies, 2 supports différents, 1 copie hors site",
          "3 mots de passe, 2 comptes, 1 administrateur",
          "3 serveurs, 2 pare-feu, 1 antivirus",
          "Sauvegarder 3 fois par jour",
        ],
        answerIndex: 0,
        explanation: "Trois copies sur deux supports, dont une hors site, limitent le risque de tout perdre.",
      },
      {
        prompt: "Quel signe doit alerter dans un e-mail ?",
        options: [
          "Une urgence inhabituelle et un lien vers une adresse inconnue",
          "Un logo connu",
          "Une signature",
          "Une pièce jointe PDF de votre banque attendue",
        ],
        answerIndex: 0,
        explanation: "L'urgence et les liens suspects sont les marqueurs classiques de l'hameçonnage.",
      },
    ],
    modules: [
      {
        title: "Panorama des menaces",
        lessons: [
          ["Pourquoi la cybersécurité nous concerne tous", "video", 12],
          ["Hameçonnage et ingénierie sociale", "video", 20],
          ["Quiz : menaces", "quiz", 10],
        ],
      },
      {
        title: "Se protéger",
        lessons: [
          ["Mots de passe et authentification forte", "reading", 20],
          ["Mises à jour et sauvegardes", "video", 18],
          ["Exercice : audit de vos comptes", "exercise", 30],
        ],
      },
      {
        title: "Sécurité des applications",
        lessons: [
          ["Le Top 10 OWASP", "video", 30],
          ["Valider les entrées", "reading", 20],
          ["Quiz final", "quiz", 15],
        ],
      },
    ],
  },
  {
    id: "deep-learning",
    title: "Deep learning avec PyTorch",
    subtitle: "Réseaux de neurones, de la théorie à l'entraînement",
    description:
      "Construisez et entraînez vos propres réseaux de neurones avec PyTorch : perceptron, rétropropagation, réseaux convolutifs et bonnes pratiques d'entraînement.",
    category: "Intelligence artificielle",
    level: "advanced",
    tags: ["Deep learning", "PyTorch", "Python"],
    priceEur: 89,
    status: "draft",
    instructorId: "u-jean",
    objectives: [
      "Comprendre la rétropropagation",
      "Entraîner un réseau avec PyTorch",
      "Construire un réseau convolutif",
    ],
    rating: 0,
    reviewCount: 0,
    ageMonths: 0,
    takeaways: [
      "Normaliser les entrées",
      "Surveiller la perte de validation",
      "Commencer petit puis agrandir",
    ],
    code: {
      language: "python",
      snippet: `import torch.nn as nn

modele = nn.Sequential(nn.Linear(784, 128), nn.ReLU(), nn.Linear(128, 10))`,
    },
    docsUrl: "https://pytorch.org/tutorials/",
    quiz: [
      {
        prompt: "Que calcule la rétropropagation ?",
        options: [
          "Les prédictions",
          "Les gradients de la perte par rapport aux poids",
          "Le taux d'apprentissage",
          "La taille du lot",
        ],
        answerIndex: 1,
        explanation: "Elle applique la dérivation en chaîne pour obtenir le gradient de chaque poids.",
      },
    ],
    modules: [
      {
        title: "Réseaux de neurones",
        lessons: [
          ["Du perceptron au réseau profond", "video", 25],
          ["La rétropropagation", "reading", 30],
          ["Quiz : bases", "quiz", 10],
        ],
      },
      {
        title: "PyTorch en pratique",
        lessons: [
          ["Tenseurs et autograd", "video", 30],
          ["Boucle d'entraînement", "video", 35],
          ["Exercice : classifier des chiffres", "exercise", 60],
        ],
      },
    ],
  },
  {
    id: "nlp-avance",
    title: "Traitement du langage naturel",
    subtitle: "Des embeddings aux modèles de langage",
    description:
      "Explorez le traitement automatique du langage : prétraitement, représentations vectorielles, classification de textes et utilisation de modèles de langage pré-entraînés.",
    category: "Intelligence artificielle",
    level: "advanced",
    tags: ["NLP", "Transformers", "Python"],
    priceEur: 89,
    status: "review",
    instructorId: "u-jean",
    objectives: [
      "Prétraiter un corpus de textes",
      "Représenter des mots par des vecteurs",
      "Adapter un modèle pré-entraîné à une tâche",
    ],
    rating: 0,
    reviewCount: 0,
    ageMonths: 0,
    takeaways: [
      "Un bon prétraitement simplifie tout le reste",
      "Le contexte change le sens",
      "Évaluer sur des données réalistes",
    ],
    code: {
      language: "python",
      snippet: `from transformers import pipeline

classifieur = pipeline("sentiment-analysis")
print(classifieur("Ce cours est vraiment clair !"))`,
    },
    docsUrl: "https://huggingface.co/learn/nlp-course/fr/chapter1/1",
    quiz: [
      {
        prompt: "Qu'est-ce qu'un embedding ?",
        options: [
          "Une image",
          "Une représentation vectorielle d'un mot ou d'un texte",
          "Un fichier compressé",
          "Une règle de grammaire",
        ],
        answerIndex: 1,
        explanation:
          "Un embedding place mots ou phrases dans un espace vectoriel où la proximité reflète le sens.",
      },
    ],
    modules: [
      {
        title: "Préparer le texte",
        lessons: [
          ["Tokenisation et normalisation", "video", 20],
          ["Représentations vectorielles", "reading", 25],
          ["Quiz : prétraitement", "quiz", 10],
        ],
      },
      {
        title: "Modèles",
        lessons: [
          ["Classification de textes", "video", 30],
          ["Les transformers", "video", 35],
          ["Exercice : analyse de sentiment", "exercise", 50],
        ],
      },
      {
        title: "Mise en production",
        lessons: [
          ["Évaluer un modèle de langage", "reading", 20],
          ["Déployer un modèle", "video", 25],
          ["Quiz final", "quiz", 15],
        ],
      },
    ],
  },
];
