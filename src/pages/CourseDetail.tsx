import { useParams, Link } from 'react-router-dom';
import {
  Clock,
  Users,
  Star,
  BarChart2,
  CheckCircle,
  Play,
  FileText,
  HelpCircle,
  Download,
  Share2,
  ChevronLeft,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { courses, courseModules } from '@/mock/data';
import { cn } from '@/lib/utils';

export default function CourseDetail() {
  const { id } = useParams();
  const course = courses.find((c) => c.id === id) || courses[0];
  const hasProgress = course.progress !== undefined && course.progress > 0;

  const totalLessons = courseModules.reduce(
    (acc, module) => acc + module.lessons.length,
    0
  );
  const completedLessons = courseModules.reduce(
    (acc, module) => acc + module.lessons.filter((l) => l.completed).length,
    0
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Back Button */}
        <Link
          to="/catalog"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Retour au catalogue
        </Link>

        {/* Hero Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Course Info */}
          <div className="lg:col-span-2 space-y-6">
            <div className="card-flat p-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="badge-primary">{course.category}</span>
                <span
                  className={cn(
                    'text-xs px-2 py-0.5 rounded-full',
                    course.level === 'Débutant' && 'bg-success/10 text-success',
                    course.level === 'Intermédiaire' &&
                      'bg-warning/10 text-warning',
                    course.level === 'Avancé' &&
                      'bg-destructive/10 text-destructive'
                  )}
                >
                  {course.level}
                </span>
              </div>

              <h1 className="text-2xl font-bold text-foreground mb-3">
                {course.title}
              </h1>

              <p className="text-muted-foreground mb-4">{course.description}</p>

              {/* Instructor */}
              <div className="flex items-center gap-3 mb-6">
                <img
                  src={course.instructorAvatar}
                  alt={course.instructor}
                  className="w-12 h-12 rounded-full object-cover"
                />
                <div>
                  <p className="font-medium text-foreground">
                    {course.instructor}
                  </p>
                  <p className="text-sm text-muted-foreground">Formateur</p>
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-lg bg-secondary/50">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                    <Clock className="w-4 h-4" />
                    <span className="text-sm">Durée</span>
                  </div>
                  <p className="font-semibold text-foreground">
                    {course.duration}
                  </p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                    <FileText className="w-4 h-4" />
                    <span className="text-sm">Leçons</span>
                  </div>
                  <p className="font-semibold text-foreground">
                    {course.lessons}
                  </p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                    <Users className="w-4 h-4" />
                    <span className="text-sm">Apprenants</span>
                  </div>
                  <p className="font-semibold text-foreground">
                    {course.students.toLocaleString()}
                  </p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                    <Star className="w-4 h-4" />
                    <span className="text-sm">Note</span>
                  </div>
                  <p className="font-semibold text-foreground">
                    {course.rating} ({course.reviews.toLocaleString()})
                  </p>
                </div>
              </div>
            </div>

            {/* Curriculum */}
            <div className="card-flat p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">
                Programme du cours
              </h2>
              <div className="space-y-3">
                {courseModules.map((module, idx) => (
                  <div
                    key={module.id}
                    className="border border-border rounded-lg overflow-hidden"
                  >
                    <div className="p-4 bg-secondary/30 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary font-medium flex items-center justify-center text-sm">
                          {idx + 1}
                        </span>
                        <div>
                          <p className="font-medium text-foreground">
                            {module.title}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {module.lessons.length} leçons · {module.duration}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {
                          module.lessons.filter((l) => l.completed).length
                        }/{module.lessons.length} terminées
                      </span>
                    </div>
                    <div className="divide-y divide-border">
                      {module.lessons.map((lesson) => (
                        <div
                          key={lesson.id}
                          className="p-4 flex items-center gap-4 hover:bg-secondary/20 transition-colors"
                        >
                          <div
                            className={cn(
                              'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
                              lesson.completed
                                ? 'bg-success text-success-foreground'
                                : 'bg-secondary'
                            )}
                          >
                            {lesson.completed ? (
                              <CheckCircle className="w-4 h-4" />
                            ) : lesson.type === 'video' ? (
                              <Play className="w-4 h-4 text-muted-foreground" />
                            ) : lesson.type === 'quiz' ? (
                              <HelpCircle className="w-4 h-4 text-muted-foreground" />
                            ) : (
                              <FileText className="w-4 h-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p
                              className={cn(
                                'text-sm font-medium',
                                lesson.completed
                                  ? 'text-muted-foreground'
                                  : 'text-foreground'
                              )}
                            >
                              {lesson.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {lesson.type === 'video'
                                ? 'Vidéo'
                                : lesson.type === 'quiz'
                                ? 'Quiz'
                                : lesson.type === 'reading'
                                ? 'Lecture'
                                : 'Exercice'}{' '}
                              · {lesson.duration}
                            </p>
                          </div>
                          {!lesson.completed && (
                            <Link to={`/lesson/${course.id}`}>
                              <Button size="sm" variant="ghost">
                                Commencer
                              </Button>
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            <div className="card-flat p-6 sticky top-24 space-y-6">
              {/* Thumbnail */}
              <div className="relative rounded-lg overflow-hidden">
                <img
                  src={course.thumbnail}
                  alt={course.title}
                  className="w-full aspect-video object-cover"
                />
                <Link
                  to={`/lesson/${course.id}`}
                  className="absolute inset-0 bg-foreground/30 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"
                >
                  <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center">
                    <Play className="w-7 h-7 text-primary-foreground ml-1" />
                  </div>
                </Link>
              </div>

              {/* Progress or Price */}
              {hasProgress ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      Votre progression
                    </span>
                    <span className="font-medium text-foreground">
                      {course.progress}%
                    </span>
                  </div>
                  <ProgressBar value={course.progress!} size="lg" />
                  <p className="text-sm text-muted-foreground">
                    {completedLessons} sur {totalLessons} leçons terminées
                  </p>
                  <Link to={`/lesson/${course.id}`} className="block">
                    <Button className="w-full btn-primary" size="lg">
                      <Play className="w-4 h-4 mr-2" />
                      Continuer le cours
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {course.price ? (
                    <div className="text-center">
                      <p className="text-3xl font-bold text-foreground">
                        {course.price}€
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Accès à vie
                      </p>
                    </div>
                  ) : (
                    <div className="text-center">
                      <p className="text-lg font-semibold text-success">
                        Gratuit
                      </p>
                    </div>
                  )}
                  <Button className="w-full btn-primary" size="lg">
                    S'inscrire au cours
                  </Button>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 gap-2">
                  <Download className="w-4 h-4" />
                  Ressources
                </Button>
                <Button variant="outline" className="flex-1 gap-2">
                  <Share2 className="w-4 h-4" />
                  Partager
                </Button>
              </div>

              {/* What you'll learn */}
              <div>
                <h3 className="font-semibold text-foreground mb-3">
                  Ce que vous apprendrez
                </h3>
                <ul className="space-y-2">
                  {[
                    'Maîtriser les fondamentaux du sujet',
                    'Appliquer les concepts dans des projets réels',
                    'Développer des compétences pratiques',
                    'Obtenir une certification reconnue',
                  ].map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm">
                      <CheckCircle className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                      <span className="text-muted-foreground">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
