// Types métier de la démo LearnHub.
// Toutes les valeurs dérivées (progression, statistiques…) sont calculées dans `selectors.ts`
// et ne sont jamais stockées.

export type Role = "learner" | "instructor" | "admin";
export type UserStatus = "active" | "suspended";

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: UserStatus;
  joinedAt: string; // ISO 8601
  lastActiveAt: string;
  bio: string;
  location: string;
  interests: string[];
  /** Photo choisie par l'utilisateur (data URL). Sans photo : avatar à initiales. */
  avatarDataUrl?: string;
  /** Préférences de notification. */
  preferences: NotificationPreferences;
}

export interface NotificationPreferences {
  courseUpdates: boolean;
  learningReminders: boolean;
  promotions: boolean;
  newsletter: boolean;
}

export const CATEGORIES = [
  "Data Science",
  "Développement web",
  "Design",
  "Intelligence artificielle",
  "Marketing",
  "Cloud",
  "Cybersécurité",
  "Business",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type CourseStatus = "draft" | "review" | "published" | "archived";
export type LessonType = "video" | "reading" | "quiz" | "exercise";

export type ContentBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "code"; language: string; code: string }
  | { type: "callout"; text: string };

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export type ResourceKind = "pdf" | "zip" | "link";

export interface Resource {
  id: string;
  name: string;
  kind: ResourceKind;
  url: string;
  sizeLabel?: string;
}

export interface Lesson {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  type: LessonType;
  durationMin: number;
  summary: string;
  content: ContentBlock[];
  quiz: QuizQuestion[];
  resources: Resource[];
}

export interface Module {
  id: string;
  courseId: string;
  title: string;
  lessonIds: string[];
}

export interface Course {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: Category;
  level: CourseLevel;
  tags: string[];
  /** `null` ou 0 : cours gratuit. */
  priceEur: number | null;
  status: CourseStatus;
  instructorId: string;
  moduleIds: string[];
  objectives: string[];
  /** Image de couverture : chemin public ou data URL. */
  coverUrl: string;
  rating: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  /** Motif du dernier refus en modération. */
  reviewNote?: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  completedLessonIds: string[];
  lastLessonId?: string;
  lastActivityAt: string;
  completedAt?: string;
}

export interface Certificate {
  id: string;
  userId: string;
  courseId: string;
  issuedAt: string;
  code: string;
}

export interface Comment {
  id: string;
  lessonId: string;
  authorId: string;
  body: string;
  createdAt: string;
  parentId?: string;
}

export type NotificationKind = "info" | "success" | "warning";

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  kind: NotificationKind;
  read: boolean;
  createdAt: string;
  link?: string;
}

/** Minutes d'apprentissage d'un utilisateur pour une journée (YYYY-MM-DD). */
export interface ActivityEntry {
  userId: string;
  date: string;
  minutes: number;
}

export interface Payment {
  id: string;
  userId: string;
  courseId: string;
  amountEur: number;
  paidAt: string;
}

export interface Db {
  version: number;
  users: User[];
  courses: Course[];
  modules: Module[];
  lessons: Lesson[];
  enrollments: Enrollment[];
  certificates: Certificate[];
  comments: Comment[];
  notifications: Notification[];
  activity: ActivityEntry[];
  payments: Payment[];
}
