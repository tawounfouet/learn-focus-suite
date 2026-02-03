import { useState, useMemo } from 'react';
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
  Users,
  File,
} from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { courses, courseModules, Lesson } from '@/mock/data';
import { cn } from '@/lib/utils';

type TabType = 'description' | 'resources' | 'discussion';

export default function LessonPage() {
  const { id } = useParams();
  const course = courses.find((c) => c.id === id) || courses[0];
  const isMobile = useIsMobile();
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);
  const [activeLesson, setActiveLesson] = useState(courseModules[1].lessons[2]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('description');

  // Flatten all lessons for navigation
  const allLessons = useMemo(() => {
    return courseModules.flatMap((module) => module.lessons);
  }, []);

  const currentLessonIndex = allLessons.findIndex((l) => l.id === activeLesson.id);
  const previousLesson = currentLessonIndex > 0 ? allLessons[currentLessonIndex - 1] : null;
  const nextLesson = currentLessonIndex < allLessons.length - 1 ? allLessons[currentLessonIndex + 1] : null;

  const totalLessons = courseModules.reduce(
    (acc, module) => acc + module.lessons.length,
    0
  );
  const completedLessons = courseModules.reduce(
    (acc, module) => acc + module.lessons.filter((l) => l.completed).length,
    0
  );
  const progress = Math.round((completedLessons / totalLessons) * 100);

  const handlePreviousLesson = () => {
    if (previousLesson) {
      setActiveLesson(previousLesson);
    }
  };

  const handleNextLesson = () => {
    if (nextLesson) {
      setActiveLesson(nextLesson);
    }
  };

  const tabs: { id: TabType; label: string }[] = [
    { id: 'description', label: 'Description' },
    { id: 'resources', label: 'Ressources' },
    { id: 'discussion', label: 'Discussion' },
  ];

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
            <Button 
              variant="outline" 
              className="gap-2"
              onClick={handlePreviousLesson}
              disabled={!previousLesson}
            >
              <ChevronLeft className="w-4 h-4" />
              Leçon précédente
            </Button>
            <Button 
              className="btn-primary gap-2"
              onClick={handleNextLesson}
              disabled={!nextLesson}
            >
              Leçon suivante
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Tabs */}
          <div className="p-6 space-y-4">
            <div className="max-w-4xl mx-auto">
              <div className="flex gap-4 border-b border-border">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px',
                      activeTab === tab.id
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              
              {/* Tab Content */}
              <div className="py-6">
                {activeTab === 'description' && (
                  <div>
                    <p className="text-muted-foreground">
                      Dans cette leçon, nous allons explorer les concepts
                      fondamentaux et apprendre à les appliquer dans des cas
                      pratiques. Vous découvrirez les meilleures pratiques et les
                      patterns couramment utilisés dans l'industrie.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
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
                )}

                {activeTab === 'resources' && (
                  <div className="space-y-4">
                    <p className="text-muted-foreground mb-4">
                      Ressources complémentaires pour cette leçon :
                    </p>
                    <div className="space-y-3">
                      {[
                        { name: 'Slides du cours (PDF)', size: '2.4 MB', type: 'pdf' },
                        { name: 'Code source des exemples', size: '156 KB', type: 'zip' },
                        { name: 'Exercices pratiques', size: '89 KB', type: 'pdf' },
                        { name: 'Documentation officielle', size: 'Lien externe', type: 'link' },
                      ].map((resource, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-4 p-4 rounded-lg bg-secondary/30 border border-border hover:bg-secondary/50 transition-colors cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
                            <File className="w-5 h-5 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-foreground">{resource.name}</p>
                            <p className="text-sm text-muted-foreground">{resource.size}</p>
                          </div>
                          <Button variant="ghost" size="sm" className="gap-2">
                            <Download className="w-4 h-4" />
                            Télécharger
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'discussion' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <p className="text-muted-foreground">
                        <Users className="w-4 h-4 inline mr-2" />
                        12 commentaires sur cette leçon
                      </p>
                      <Button className="btn-primary gap-2">
                        <MessageSquare className="w-4 h-4" />
                        Nouveau commentaire
                      </Button>
                    </div>
                    
                    <div className="space-y-4">
                      {[
                        {
                          author: 'Lucas Martin',
                          avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=50&h=50&fit=crop&crop=face',
                          time: 'Il y a 2 heures',
                          content: 'Excellente explication des variables ! Est-ce que quelqu\'un pourrait m\'expliquer la différence entre let et const ?',
                          replies: 3,
                        },
                        {
                          author: 'Emma Bernard',
                          avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=50&h=50&fit=crop&crop=face',
                          time: 'Il y a 5 heures',
                          content: 'Merci pour ce cours très clair. J\'ai enfin compris les types de données !',
                          replies: 1,
                        },
                        {
                          author: 'Hugo Petit',
                          avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=50&h=50&fit=crop&crop=face',
                          time: 'Hier',
                          content: 'À quelle minute parle-t-on des tableaux ? Je n\'arrive pas à retrouver cette partie.',
                          replies: 2,
                        },
                      ].map((comment, idx) => (
                        <div key={idx} className="p-4 rounded-lg bg-secondary/30 border border-border">
                          <div className="flex items-start gap-3">
                            <img
                              src={comment.avatar}
                              alt={comment.author}
                              className="w-10 h-10 rounded-full object-cover"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-medium text-foreground">{comment.author}</p>
                                <span className="text-xs text-muted-foreground">{comment.time}</span>
                              </div>
                              <p className="text-sm text-muted-foreground mt-1">{comment.content}</p>
                              <div className="flex items-center gap-4 mt-3">
                                <button className="text-sm text-primary hover:underline">
                                  Répondre
                                </button>
                                <span className="text-sm text-muted-foreground">
                                  {comment.replies} réponses
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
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
