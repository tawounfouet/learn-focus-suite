import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Volume2,
  Maximize,
  CheckCircle,
  FileText,
  HelpCircle,
  Download,
  MessageSquare,
  BookOpen,
  X,
} from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { courses, courseModules } from '@/mock/data';
import { cn } from '@/lib/utils';

export default function LessonPage() {
  const { id } = useParams();
  const course = courses.find((c) => c.id === id) || courses[0];
  const isMobile = useIsMobile();
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);
  const [activeLesson, setActiveLesson] = useState(courseModules[1].lessons[2]);
  const [isPlaying, setIsPlaying] = useState(false);

  const totalLessons = courseModules.reduce(
    (acc, module) => acc + module.lessons.length,
    0
  );
  const completedLessons = courseModules.reduce(
    (acc, module) => acc + module.lessons.filter((l) => l.completed).length,
    0
  );
  const progress = Math.round((completedLessons / totalLessons) * 100);

  return (
    <div className="min-h-screen bg-background flex">
      {/* Main Content */}
      <div className={cn('flex-1 flex flex-col', sidebarOpen && !isMobile && 'mr-80')}>
        {/* Top Bar */}
        <div className="h-14 bg-card border-b border-border flex items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <Link
              to={`/course/${course.id}`}
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="text-sm">Retour au cours</span>
            </Link>
            <div className="h-6 w-px bg-border" />
            <div>
              <p className="text-sm font-medium text-foreground truncate max-w-md">
                {course.title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{completedLessons}/{totalLessons} leçons</span>
              <ProgressBar value={progress} size="sm" className="w-24" />
            </div>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-secondary rounded-lg transition-colors"
            >
              <BookOpen className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Video Player */}
        <div className="flex-1 flex flex-col">
          <div className="relative bg-foreground aspect-video max-h-[70vh] w-full">
            {/* Mock Video */}
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-20 h-20 rounded-full bg-primary/90 hover:bg-primary flex items-center justify-center transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-8 h-8 text-primary-foreground" />
                ) : (
                  <Play className="w-8 h-8 text-primary-foreground ml-1" />
                )}
              </button>
            </div>

            {/* Video Controls */}
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-foreground/80 to-transparent">
              <div className="flex items-center gap-4">
                {/* Progress Bar */}
                <div className="flex-1 h-1 bg-primary-foreground/30 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{ width: '35%' }}
                  />
                </div>
                <span className="text-xs text-primary-foreground">
                  7:23 / 20:15
                </span>
              </div>
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="p-2 hover:bg-primary-foreground/20 rounded transition-colors"
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 text-primary-foreground" />
                    ) : (
                      <Play className="w-5 h-5 text-primary-foreground" />
                    )}
                  </button>
                  <button className="p-2 hover:bg-primary-foreground/20 rounded transition-colors">
                    <Volume2 className="w-5 h-5 text-primary-foreground" />
                  </button>
                </div>
                <button className="p-2 hover:bg-primary-foreground/20 rounded transition-colors">
                  <Maximize className="w-5 h-5 text-primary-foreground" />
                </button>
              </div>
            </div>
          </div>

          {/* Lesson Info */}
          <div className="p-6 bg-card border-b border-border">
            <div className="max-w-4xl mx-auto">
              <h1 className="text-xl font-bold text-foreground mb-2">
                {activeLesson.title}
              </h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span>Durée : {activeLesson.duration}</span>
                <span>·</span>
                <span>
                  {activeLesson.type === 'video'
                    ? 'Vidéo'
                    : activeLesson.type === 'quiz'
                    ? 'Quiz'
                    : 'Exercice'}
                </span>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <div className="p-6 bg-card flex items-center justify-between">
            <Button variant="outline" className="gap-2">
              <ChevronLeft className="w-4 h-4" />
              Leçon précédente
            </Button>
            <Button className="btn-primary gap-2">
              Leçon suivante
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Tabs */}
          <div className="p-6 space-y-4">
            <div className="max-w-4xl mx-auto">
              <div className="flex gap-4 border-b border-border">
                {['Description', 'Ressources', 'Discussion'].map((tab, idx) => (
                  <button
                    key={tab}
                    className={cn(
                      'px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px',
                      idx === 0
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="py-6">
                <p className="text-muted-foreground">
                  Dans cette leçon, nous allons explorer les concepts
                  fondamentaux et apprendre à les appliquer dans des cas
                  pratiques. Vous découvrirez les meilleures pratiques et les
                  patterns couramment utilisés dans l'industrie.
                </p>
                <div className="mt-6 flex gap-3">
                  <Button variant="outline" className="gap-2">
                    <Download className="w-4 h-4" />
                    Télécharger les slides
                  </Button>
                  <Button variant="outline" className="gap-2">
                    <MessageSquare className="w-4 h-4" />
                    Poser une question
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Overlay */}
      {sidebarOpen && isMobile && (
        <div 
          className="fixed inset-0 bg-foreground/50 z-40"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      {sidebarOpen && (
        <aside className={cn(
          "fixed right-0 top-0 bottom-0 w-80 bg-card border-l border-border flex flex-col z-50",
          isMobile && "w-full max-w-80"
        )}>
          {/* Header */}
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-foreground">Contenu du cours</h2>
              <p className="text-sm text-muted-foreground mt-1">
                {progress}% terminé · {completedLessons}/{totalLessons} leçons
              </p>
            </div>
            {isMobile && (
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-2 hover:bg-secondary rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            )}
          </div>
          <ProgressBar value={progress} size="sm" className="mx-4 mb-2" />

          {/* Modules */}
          <div className="flex-1 overflow-y-auto">
            {courseModules.map((module, idx) => (
              <div key={module.id} className="border-b border-border">
                <div className="p-4 bg-secondary/30">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      Module {idx + 1}
                    </span>
                  </div>
                  <p className="font-medium text-foreground mt-1">
                    {module.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {module.lessons.filter((l) => l.completed).length}/
                    {module.lessons.length} · {module.duration}
                  </p>
                </div>
                <div className="divide-y divide-border">
                  {module.lessons.map((lesson) => (
                    <button
                      key={lesson.id}
                      onClick={() => setActiveLesson(lesson)}
                      className={cn(
                        'w-full p-4 flex items-start gap-3 text-left hover:bg-secondary/50 transition-colors',
                        activeLesson.id === lesson.id && 'bg-accent'
                      )}
                    >
                      <div
                        className={cn(
                          'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5',
                          lesson.completed
                            ? 'bg-success text-success-foreground'
                            : activeLesson.id === lesson.id
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary'
                        )}
                      >
                        {lesson.completed ? (
                          <CheckCircle className="w-3.5 h-3.5" />
                        ) : lesson.type === 'video' ? (
                          <Play className="w-3 h-3" />
                        ) : lesson.type === 'quiz' ? (
                          <HelpCircle className="w-3 h-3" />
                        ) : (
                          <FileText className="w-3 h-3" />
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
                          {lesson.duration}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
