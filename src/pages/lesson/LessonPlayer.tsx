import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { loginPath } from "@/session/LiveSession";
import { toast } from "sonner";
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  ListTree,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QueryState } from "@/components/common/QueryState";
import { ProgressBar } from "@/components/common/ProgressBar";
import { SkipLink } from "@/components/layout/AppShell";
import { NotFoundContent } from "@/pages/NotFound";
import {
  useCourse,
  useLesson,
  useSetLastLesson,
  useSetLessonCompleted,
  useSubmitQuiz,
} from "@/hooks/queries";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useIsMobile } from "@/hooks/use-media-query";
import { useDemoSession } from "@/session/DemoSession";
import type { CourseDetail } from "@/data/api";
import type { Lesson, ResourceKind } from "@/domain/types";
import { LESSON_TYPE_LABELS } from "@/domain/labels";
import { errorMessage } from "@/lib/errors";
import { formatDuration, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { assetUrl } from "@/lib/asset";
import { ContentBlocks } from "./ContentBlocks";
import { LessonVideo } from "./LessonVideo";
import { QuizRunner } from "./QuizRunner";
import { ExercisePanel } from "./ExercisePanel";
import { Discussion } from "./Discussion";
import { CourseOutline } from "./CourseOutline";

const RESOURCE_ICONS: Record<ResourceKind, typeof FileText> = {
  pdf: FileText,
  zip: FileArchive,
  link: ExternalLink,
};

export default function LessonPlayer() {
  const { courseId = "", lessonId = "" } = useParams();
  const query = useCourse(courseId);
  return (
    <div className="min-h-screen bg-background">
      <QueryState
        query={query}
        notFound={
          <main id="main" className="p-6">
            <NotFoundContent message="Ce cours n'existe pas ou n'est pas accessible." />
          </main>
        }
      >
        {(data) => {
          const lesson = data.modules.flatMap((m) => m.lessons).find((l) => l.id === lessonId);
          if (!lesson) {
            return (
              <main id="main" className="p-6">
                <NotFoundContent message="Cette leçon n'existe pas ou a été retirée du cours." />
              </main>
            );
          }
          return <Player data={data} lesson={lesson} />;
        }}
      </QueryState>
    </div>
  );
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
    target.getAttribute("role") === "radio"
  );
}

function Player({ data, lesson: outlineLesson }: { data: CourseDetail; lesson: Lesson }) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { role, userId, visitor = false } = useDemoSession();
  const location = useLocation();
  const [outlineOpen, setOutlineOpen] = useState(() => !isMobile);
  const [mobileOutline, setMobileOutline] = useState(false);
  const [finished, setFinished] = useState<{ certificateId?: string } | null>(null);
  const [tab, setTab] = useState("overview");
  const complete = useSetLessonCompleted();
  const setLast = useSetLastLesson();
  const submitQuiz = useSubmitQuiz();
  useDocumentTitle(`${outlineLesson.title} · ${data.course.title}`);

  const enrolled = Boolean(data.enrollment);
  const isOwner = data.course.instructorId === userId;
  // Aperçu gratuit : une leçon publique se consulte sans inscription.
  const canView = enrolled || isOwner || role === "admin" || outlineLesson.access === "public";
  // Contenu complet (contenu, quiz, ressources) : chargé à part, le sommaire du cours n'en a pas.
  const full = useLesson(data.course.id, outlineLesson.id, canView);
  const lesson = full.data ?? outlineLesson;
  const completed = data.enrollment?.completedLessonIds.includes(lesson.id) ?? false;
  const lessons = useMemo(() => data.modules.flatMap((m) => m.lessons), [data.modules]);
  const index = lessons.findIndex((l) => l.id === lesson.id);
  const prev = index > 0 ? lessons[index - 1] : undefined;
  const next = index < lessons.length - 1 ? lessons[index + 1] : undefined;
  const moduleIndex = data.modules.findIndex((m) => m.id === lesson.moduleId);
  const href = (l: Lesson) => `/courses/${data.course.id}/learn/${l.id}`;

  // Mémorise la dernière leçon ouverte (bouton « Reprendre »).
  const { mutate: rememberLesson } = setLast;
  useEffect(() => {
    if (enrolled) rememberLesson({ courseId: data.course.id, lessonId: lesson.id });
    setTab("overview");
  }, [enrolled, data.course.id, lesson.id, rememberLesson]);

  const toggleComplete = (value: boolean, goNext = value) => {
    if (!enrolled) return;
    complete.mutate(
      { courseId: data.course.id, lessonId: lesson.id, completed: value },
      {
        onSuccess: (result) => {
          if (result.courseCompleted) {
            setFinished({ certificateId: result.certificateId });
            return;
          }
          if (value) {
            toast.success("Leçon terminée", {
              description: next && goNext ? `Leçon suivante : ${next.title}` : undefined,
            });
            if (next && goNext) navigate(href(next));
          }
        },
        onError: (e) =>
          toast.error("Impossible d'enregistrer la progression", { description: errorMessage(e) }),
      },
    );
  };

  // Raccourcis clavier : ← / → pour naviguer, M pour marquer comme terminée.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (e.key === "ArrowLeft" && prev) navigate(href(prev));
      else if (e.key === "ArrowRight" && next) navigate(href(next));
      else if (e.key.toLowerCase() === "m" && enrolled && lesson.type !== "quiz" && !complete.isPending)
        toggleComplete(!completed);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Visiteur sans compte : seules les leçons publiques s'ouvrent ; les autres demandent une connexion.
  if (visitor && !canView) return <Navigate to={loginPath(location.pathname)} replace />;

  const outline = (
    <CourseOutline data={data} currentLessonId={lesson.id} onNavigate={() => setMobileOutline(false)} />
  );

  return (
    <>
      <SkipLink />
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-card/95 px-3 backdrop-blur sm:px-4">
        <Button asChild variant="ghost" size="sm" className="shrink-0">
          <Link to={`/courses/${data.course.id}`}>
            <ChevronLeft aria-hidden="true" />
            <span className="hidden sm:inline">Retour au cours</span>
            <span className="sr-only sm:hidden">Retour au cours</span>
          </Link>
        </Button>
        <div className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{data.course.title}</p>
        {enrolled && (
          <div className="hidden items-center gap-2 text-sm text-muted-foreground md:flex">
            <span>
              {data.completed}/{data.lessonCount} leçons
            </span>
            <ProgressBar value={data.progress} size="sm" label="Progression dans le cours" className="w-24" />
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={
            isMobile
              ? "Afficher le sommaire du cours"
              : outlineOpen
                ? "Masquer le sommaire du cours"
                : "Afficher le sommaire du cours"
          }
          aria-expanded={isMobile ? mobileOutline : outlineOpen}
          aria-controls={isMobile ? undefined : "lesson-outline"}
          onClick={() => (isMobile ? setMobileOutline(true) : setOutlineOpen((v) => !v))}
        >
          <ListTree aria-hidden="true" />
        </Button>
      </header>

      <div className="flex">
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {!canView ? (
            <div className="mx-auto max-w-xl px-4 py-16 text-center">
              <div
                className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent"
                aria-hidden="true"
              >
                <Lock className="h-7 w-7 text-primary" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">{lesson.title}</h1>
              <p className="mt-2 text-muted-foreground">
                Inscrivez-vous au cours « {data.course.title} » pour accéder à cette leçon.
              </p>
              <Button asChild className="mt-6">
                <Link to={`/courses/${data.course.id}`}>Voir le cours et s'inscrire</Link>
              </Button>
            </div>
          ) : (
            <>
              {visitor ? (
                <div
                  role="note"
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm text-foreground"
                >
                  <p className="flex-1">
                    Leçon gratuite en accès libre. Créez un compte pour suivre le cours et enregistrer votre
                    progression.
                  </p>
                  <div className="flex gap-2">
                    <Button asChild size="sm">
                      <Link to={loginPath(location.pathname, "/register")}>Créer un compte</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link to={loginPath(location.pathname)}>Se connecter</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                !enrolled && (
                  <p
                    role="note"
                    className="border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm text-foreground"
                  >
                    Mode aperçu : votre progression n'est pas enregistrée.
                  </p>
                )
              )}

              {lesson.type === "video" && (
                <LessonVideo
                  lessonId={lesson.id}
                  title={lesson.title}
                  onEnded={() => enrolled && !completed && toggleComplete(true, false)}
                />
              )}

              <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">
                      Module {moduleIndex + 1} · {data.modules[moduleIndex]?.title}
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-foreground">{lesson.title}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMin)} · Leçon{" "}
                      {index + 1}
                      {NBSP}/{NBSP}
                      {lessons.length}
                    </p>
                  </div>
                  {enrolled && lesson.type !== "quiz" && (
                    <Button
                      variant={completed ? "outline" : "default"}
                      className={cn(
                        "shrink-0",
                        completed && "border-success text-success-strong hover:text-success-strong",
                      )}
                      aria-pressed={completed}
                      disabled={complete.isPending}
                      onClick={() => toggleComplete(!completed)}
                      title="Raccourci : touche M"
                    >
                      {completed ? <CheckCircle2 aria-hidden="true" /> : <Circle aria-hidden="true" />}
                      {completed ? "Terminée" : "Marquer comme terminée"}
                    </Button>
                  )}
                  {enrolled && lesson.type === "quiz" && completed && (
                    <p className="flex shrink-0 items-center gap-1 text-sm font-medium text-success-strong">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Quiz validé
                    </p>
                  )}
                </div>

                <div className="mt-6">
                  {full.isPending ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      Chargement de la leçon…
                    </p>
                  ) : full.isError ? (
                    <p role="alert" className="text-sm text-destructive-strong">
                      Impossible de charger la leçon : {errorMessage(full.error)}
                    </p>
                  ) : lesson.type === "quiz" ? (
                    <div className="space-y-6">
                      {lesson.content.length > 0 && <ContentBlocks blocks={lesson.content} />}
                      <QuizRunner
                        key={lesson.id}
                        questions={lesson.quiz}
                        alreadyPassed={completed}
                        disabled={!enrolled}
                        onPass={() => toggleComplete(true, false)}
                        grade={(answers) => submitQuiz.mutateAsync({ lessonId: lesson.id, answers })}
                      />
                    </div>
                  ) : (
                    <Tabs value={tab} onValueChange={setTab}>
                      <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
                        <TabsTrigger value="overview">
                          {lesson.type === "video" ? "Description" : "Contenu"}
                        </TabsTrigger>
                        <TabsTrigger value="resources">Ressources ({lesson.resources.length})</TabsTrigger>
                        {!visitor && <TabsTrigger value="discussion">Discussion</TabsTrigger>}
                      </TabsList>
                      <TabsContent value="overview" className="mt-6 space-y-6">
                        <p className="text-foreground">{lesson.summary}</p>
                        <ContentBlocks blocks={lesson.content} />
                        {lesson.type === "exercise" && (
                          <ExercisePanel
                            lessonId={lesson.id}
                            disabled={!enrolled}
                            onSubmitted={() => !completed && toggleComplete(true, false)}
                          />
                        )}
                      </TabsContent>
                      <TabsContent value="resources" className="mt-6">
                        {lesson.resources.length === 0 ? (
                          <p className="text-sm text-muted-foreground">Aucune ressource pour cette leçon.</p>
                        ) : (
                          <ul className="space-y-3">
                            {lesson.resources.map((r) => {
                              const Icon = RESOURCE_ICONS[r.kind];
                              const external = r.kind === "link";
                              return (
                                <li key={r.id}>
                                  <a
                                    href={assetUrl(r.url)}
                                    {...(external
                                      ? { target: "_blank", rel: "noopener noreferrer" }
                                      : { download: "" })}
                                    className="flex items-center gap-4 rounded-lg border border-border bg-card p-4 hover:bg-secondary/60 focus-ring"
                                  >
                                    <span
                                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent"
                                      aria-hidden="true"
                                    >
                                      <Icon className="h-5 w-5 text-primary" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block font-medium text-foreground">{r.name}</span>
                                      <span className="block text-sm text-muted-foreground">
                                        {external
                                          ? "Lien externe, s'ouvre dans un nouvel onglet"
                                          : r.sizeLabel}
                                      </span>
                                    </span>
                                    {external ? (
                                      <ExternalLink
                                        className="h-4 w-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Download
                                        className="h-4 w-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </a>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </TabsContent>
                      <TabsContent value="discussion" className="mt-6">
                        {!visitor && (
                          <Discussion
                            lessonId={lesson.id}
                            canPost={enrolled || isOwner}
                            canModerate={isOwner || role === "admin"}
                          />
                        )}
                      </TabsContent>
                    </Tabs>
                  )}
                </div>

                <nav
                  aria-label="Navigation entre les leçons"
                  className="mt-10 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between"
                >
                  {prev ? (
                    <Button asChild variant="outline" className="h-auto justify-start py-2 sm:max-w-[48%]">
                      <Link to={href(prev)}>
                        <ChevronLeft aria-hidden="true" />
                        <span className="min-w-0 text-left">
                          <span className="block text-xs text-muted-foreground">Leçon précédente</span>
                          <span className="block truncate">{prev.title}</span>
                        </span>
                      </Link>
                    </Button>
                  ) : (
                    <span />
                  )}
                  {next ? (
                    <Button asChild className="h-auto justify-end py-2 sm:max-w-[48%]">
                      <Link to={href(next)}>
                        <span className="min-w-0 text-right">
                          <span className="block text-xs">Leçon suivante</span>
                          <span className="block truncate">{next.title}</span>
                        </span>
                        <ChevronRight aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link to={`/courses/${data.course.id}`}>Fin du programme : retour au cours</Link>
                    </Button>
                  )}
                </nav>
                <p className="mt-4 hidden text-center text-xs text-muted-foreground md:block">
                  Raccourcis : ← et → pour changer de leçon{enrolled ? ", M pour marquer comme terminée" : ""}
                  .
                </p>
              </div>
            </>
          )}
        </main>

        {!isMobile && outlineOpen && (
          <aside
            id="lesson-outline"
            aria-label="Sommaire"
            className="sticky top-14 h-[calc(100vh-3.5rem)] w-80 shrink-0 border-l border-border bg-card"
          >
            {outline}
          </aside>
        )}
      </div>

      <Sheet open={isMobile && mobileOutline} onOpenChange={setMobileOutline}>
        <SheetContent side="right" className="flex w-full max-w-sm flex-col p-0">
          <SheetHeader className="border-b border-border p-4 text-left">
            <SheetTitle>Contenu du cours</SheetTitle>
            <SheetDescription className="sr-only">Liste des modules et des leçons</SheetDescription>
          </SheetHeader>
          {outline}
        </SheetContent>
      </Sheet>

      <Dialog open={finished !== null} onOpenChange={(o) => !o && setFinished(null)}>
        <DialogContent>
          <DialogHeader className="items-center text-center sm:items-center sm:text-center">
            <span
              className="gradient-primary mb-2 flex h-14 w-14 items-center justify-center rounded-2xl"
              aria-hidden="true"
            >
              <Award className="h-7 w-7 text-white" />
            </span>
            <DialogTitle>Félicitations{NBSP}!</DialogTitle>
            <DialogDescription>
              Vous avez terminé « {data.course.title} ». Votre certificat est prêt.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button variant="outline" onClick={() => setFinished(null)}>
              Fermer
            </Button>
            {finished?.certificateId && (
              <Button asChild>
                <Link to={`/certificates/${finished.certificateId}`}>Voir mon certificat</Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
