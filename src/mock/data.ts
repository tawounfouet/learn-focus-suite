// Mock Data for LMS Dashboard

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: 'learner' | 'instructor' | 'admin';
  joinedAt: string;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  instructor: string;
  instructorAvatar: string;
  category: string;
  duration: string;
  lessons: number;
  students: number;
  rating: number;
  reviews: number;
  progress?: number;
  price?: number;
  level: 'Débutant' | 'Intermédiaire' | 'Avancé';
  tags: string[];
}

export interface Module {
  id: string;
  title: string;
  lessons: Lesson[];
  duration: string;
}

export interface Lesson {
  id: string;
  title: string;
  duration: string;
  type: 'video' | 'quiz' | 'reading' | 'exercise';
  completed: boolean;
}

export interface Certificate {
  id: string;
  courseName: string;
  completedAt: string;
  instructor: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  read: boolean;
  createdAt: string;
}

// Current User
export const currentUser: User = {
  id: '1',
  name: 'Marie Dupont',
  email: 'marie.dupont@email.com',
  avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=face',
  role: 'learner',
  joinedAt: '2024-01-15',
};

// Notifications
export const notifications: Notification[] = [
  {
    id: '1',
    title: 'Nouveau cours disponible',
    message: 'Le cours "Machine Learning Avancé" est maintenant disponible.',
    type: 'info',
    read: false,
    createdAt: '2025-01-20T10:00:00Z',
  },
  {
    id: '2',
    title: 'Certificat obtenu !',
    message: 'Félicitations ! Vous avez obtenu le certificat "Python pour Data Science".',
    type: 'success',
    read: false,
    createdAt: '2025-01-19T15:30:00Z',
  },
  {
    id: '3',
    title: 'Rappel',
    message: 'N\'oubliez pas de terminer le quiz du module 3.',
    type: 'warning',
    read: true,
    createdAt: '2025-01-18T09:00:00Z',
  },
];

// Courses
export const courses: Course[] = [
  {
    id: '1',
    title: 'Python pour Data Science',
    description: 'Apprenez Python et les bibliothèques essentielles pour l\'analyse de données : NumPy, Pandas, Matplotlib.',
    thumbnail: 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=400&h=250&fit=crop',
    instructor: 'Dr. Jean Martin',
    instructorAvatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face',
    category: 'Data Science',
    duration: '24h',
    lessons: 48,
    students: 12540,
    rating: 4.8,
    reviews: 2341,
    progress: 75,
    level: 'Intermédiaire',
    tags: ['Python', 'Data Science', 'Analytics'],
  },
  {
    id: '2',
    title: 'Design UX/UI Moderne',
    description: 'Maîtrisez les principes du design d\'interface et créez des expériences utilisateur exceptionnelles.',
    thumbnail: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&h=250&fit=crop',
    instructor: 'Sophie Bernard',
    instructorAvatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop&crop=face',
    category: 'Design',
    duration: '18h',
    lessons: 32,
    students: 8920,
    rating: 4.9,
    reviews: 1856,
    progress: 45,
    level: 'Débutant',
    tags: ['UX', 'UI', 'Figma', 'Design'],
  },
  {
    id: '3',
    title: 'React & TypeScript Avancé',
    description: 'Développez des applications web modernes avec React et TypeScript. Patterns avancés et best practices.',
    thumbnail: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=400&h=250&fit=crop',
    instructor: 'Pierre Leclerc',
    instructorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face',
    category: 'Développement Web',
    duration: '32h',
    lessons: 64,
    students: 15670,
    rating: 4.7,
    reviews: 3201,
    progress: 20,
    level: 'Avancé',
    tags: ['React', 'TypeScript', 'Frontend'],
  },
  {
    id: '4',
    title: 'Machine Learning Fondamentaux',
    description: 'Introduction complète au Machine Learning : algorithmes, modèles et applications pratiques.',
    thumbnail: 'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=400&h=250&fit=crop',
    instructor: 'Dr. Amélie Chen',
    instructorAvatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&h=100&fit=crop&crop=face',
    category: 'Intelligence Artificielle',
    duration: '28h',
    lessons: 42,
    students: 9850,
    rating: 4.8,
    reviews: 1923,
    progress: 0,
    price: 79,
    level: 'Intermédiaire',
    tags: ['ML', 'AI', 'Python'],
  },
  {
    id: '5',
    title: 'Marketing Digital Stratégique',
    description: 'Développez une stratégie marketing digitale complète : SEO, SEA, réseaux sociaux et analytics.',
    thumbnail: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&h=250&fit=crop',
    instructor: 'Claire Moreau',
    instructorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=face',
    category: 'Marketing',
    duration: '20h',
    lessons: 36,
    students: 7230,
    rating: 4.6,
    reviews: 1450,
    progress: 0,
    price: 59,
    level: 'Débutant',
    tags: ['Marketing', 'SEO', 'Analytics'],
  },
  {
    id: '6',
    title: 'Cloud AWS Architecte',
    description: 'Préparez-vous à la certification AWS Solutions Architect. Infrastructure cloud et services AWS.',
    thumbnail: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=400&h=250&fit=crop',
    instructor: 'Thomas Dubois',
    instructorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=face',
    category: 'Cloud',
    duration: '40h',
    lessons: 72,
    students: 5420,
    rating: 4.9,
    reviews: 987,
    progress: 0,
    price: 99,
    level: 'Avancé',
    tags: ['AWS', 'Cloud', 'DevOps'],
  },
];

// Certificates
export const certificates: Certificate[] = [
  {
    id: '1',
    courseName: 'JavaScript Moderne ES6+',
    completedAt: '2024-12-15',
    instructor: 'Marc Lefebvre',
  },
  {
    id: '2',
    courseName: 'Introduction à la Cybersécurité',
    completedAt: '2024-11-28',
    instructor: 'Dr. Anne Richard',
  },
];

// Course Modules (for course detail)
export const courseModules: Module[] = [
  {
    id: '1',
    title: 'Introduction à Python',
    duration: '2h 30min',
    lessons: [
      { id: '1-1', title: 'Bienvenue dans le cours', duration: '5 min', type: 'video', completed: true },
      { id: '1-2', title: 'Installation de Python', duration: '15 min', type: 'video', completed: true },
      { id: '1-3', title: 'Premier programme', duration: '20 min', type: 'video', completed: true },
      { id: '1-4', title: 'Variables et types de données', duration: '25 min', type: 'video', completed: true },
      { id: '1-5', title: 'Quiz : Les bases de Python', duration: '10 min', type: 'quiz', completed: true },
    ],
  },
  {
    id: '2',
    title: 'Structures de contrôle',
    duration: '3h 15min',
    lessons: [
      { id: '2-1', title: 'Conditions if/else', duration: '20 min', type: 'video', completed: true },
      { id: '2-2', title: 'Boucles for et while', duration: '25 min', type: 'video', completed: true },
      { id: '2-3', title: 'Exercice pratique', duration: '30 min', type: 'exercise', completed: false },
      { id: '2-4', title: 'Fonctions en Python', duration: '35 min', type: 'video', completed: false },
      { id: '2-5', title: 'Quiz : Structures de contrôle', duration: '15 min', type: 'quiz', completed: false },
    ],
  },
  {
    id: '3',
    title: 'NumPy pour le calcul scientifique',
    duration: '4h',
    lessons: [
      { id: '3-1', title: 'Introduction à NumPy', duration: '20 min', type: 'video', completed: false },
      { id: '3-2', title: 'Tableaux NumPy', duration: '30 min', type: 'video', completed: false },
      { id: '3-3', title: 'Opérations sur les tableaux', duration: '35 min', type: 'video', completed: false },
      { id: '3-4', title: 'Lecture recommandée', duration: '20 min', type: 'reading', completed: false },
      { id: '3-5', title: 'Projet : Analyse de données', duration: '45 min', type: 'exercise', completed: false },
    ],
  },
];

// Stats for different dashboards
export const learnerStats = {
  coursesInProgress: 3,
  totalProgress: 47,
  completedCourses: 2,
  hoursLearned: 42,
  certificates: 2,
  streak: 7,
};

export const instructorStats = {
  totalCourses: 8,
  totalStudents: 45890,
  averageRating: 4.8,
  totalRevenue: 125400,
  activeStudents: 3420,
  completionRate: 78,
};

export const adminStats = {
  totalUsers: 125000,
  totalCourses: 450,
  totalRevenue: 2850000,
  activeUsers: 45000,
  newUsersThisMonth: 3200,
  coursesPublishedThisMonth: 24,
};

// Chart data
export const monthlyProgressData = [
  { month: 'Jan', heures: 12, cours: 1 },
  { month: 'Fév', heures: 18, cours: 1 },
  { month: 'Mar', heures: 24, cours: 2 },
  { month: 'Avr', heures: 15, cours: 1 },
  { month: 'Mai', heures: 28, cours: 2 },
  { month: 'Juin', heures: 32, cours: 3 },
];

export const instructorCoursesData = [
  { name: 'Python Data Science', students: 12540, completion: 78, rating: 4.8 },
  { name: 'ML Fondamentaux', students: 9850, completion: 72, rating: 4.8 },
  { name: 'Deep Learning', students: 6420, completion: 65, rating: 4.7 },
  { name: 'NLP Avancé', students: 4200, completion: 58, rating: 4.6 },
];

export const adminRevenueData = [
  { month: 'Jan', revenue: 185000, users: 8500 },
  { month: 'Fév', revenue: 210000, users: 9200 },
  { month: 'Mar', revenue: 245000, users: 10800 },
  { month: 'Avr', revenue: 225000, users: 11200 },
  { month: 'Mai', revenue: 280000, users: 12500 },
  { month: 'Juin', revenue: 320000, users: 14200 },
];

export const recentUsers: User[] = [
  { id: '1', name: 'Lucas Martin', email: 'lucas@email.com', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=50&h=50&fit=crop&crop=face', role: 'learner', joinedAt: '2025-01-20' },
  { id: '2', name: 'Emma Bernard', email: 'emma@email.com', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=50&h=50&fit=crop&crop=face', role: 'learner', joinedAt: '2025-01-19' },
  { id: '3', name: 'Hugo Petit', email: 'hugo@email.com', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=50&h=50&fit=crop&crop=face', role: 'instructor', joinedAt: '2025-01-18' },
  { id: '4', name: 'Léa Dubois', email: 'lea@email.com', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=50&h=50&fit=crop&crop=face', role: 'learner', joinedAt: '2025-01-17' },
  { id: '5', name: 'Nathan Moreau', email: 'nathan@email.com', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=50&h=50&fit=crop&crop=face', role: 'learner', joinedAt: '2025-01-16' },
];

export const categories = [
  'Tous',
  'Data Science',
  'Développement Web',
  'Design',
  'Intelligence Artificielle',
  'Marketing',
  'Cloud',
  'Business',
];
