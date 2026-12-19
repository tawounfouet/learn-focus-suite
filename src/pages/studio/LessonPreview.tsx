import { useParams } from "react-router";
import { Eye, FileText, Link2, Package } from "lucide-react";
import { QueryState } from "@/components/common/QueryState";
import { LESSON_TYPE_LABELS } from "@/domain/labels";
import { useStudioLesson } from "@/hooks/queries";
import { formatDuration } from "@/lib/format";
import { ContentBlocks } from "@/pages/lesson/ContentBlocks";
import { QuizRunner } from "@/pages/lesson/QuizRunner";

const RESOURCE_ICONS = { pdf: FileText, zip: Package, link: Link2 } as const;

/** Aperçu d'une leçon telle que l'apprenant la verra (version enregistrée, non publiée). */
export default function LessonPreview() {
  const { lessonId } = useParams();
  const query = useStudioLesson(lessonId);
  return (
    <div className="min-h-screen bg-background">
      <p
        role="status"
        className="sticky top-0 z-10 flex items-center justify-center gap-2 bg-warning px-4 py-2 text-sm font-medium text-warning-foreground"
      >
        <Eye className="h-4 w-4" aria-hidden="true" />
        Aperçu - version enregistrée, non publiée
      </p>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <QueryState query={query}>
          {({ course, module, lesson, position }) => (
            <article className="space-y-6">
              <header>
                <p className="text-sm text-muted-foreground">
                  {course.title} · Module {module.position} · Leçon {position}
                </p>
                <h1 className="mt-1 text-2xl font-bold text-foreground">{lesson.title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMin)}
                  {lesson.access === "public" ? " · Aperçu gratuit" : ""}
                </p>
              </header>
              {lesson.summary && <p className="text-foreground">{lesson.summary}</p>}
              {lesson.type === "video" && (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                  {lesson.videoId
                    ? "La vidéo de la leçon s'affiche ici pour les apprenants."
                    : "Aucune vidéo pour l'instant."}
                </p>
              )}
              <ContentBlocks blocks={lesson.content} />
              {lesson.type === "quiz" && lesson.quiz.length > 0 && (
                <section aria-labelledby="preview-quiz">
                  <h2 id="preview-quiz" className="mb-4 text-lg font-semibold text-foreground">
                    Quiz
                  </h2>
                  <QuizRunner questions={lesson.quiz} alreadyPassed={false} onPass={() => undefined} />
                </section>
              )}
              {lesson.resources.length > 0 && (
                <section aria-labelledby="preview-resources">
                  <h2 id="preview-resources" className="mb-3 text-lg font-semibold text-foreground">
                    Ressources
                  </h2>
                  <ul className="space-y-2">
                    {lesson.resources.map((r, i) => {
                      const Icon = RESOURCE_ICONS[r.kind];
                      return (
                        <li
                          key={r.id ?? i}
                          className="flex items-center gap-3 rounded-lg border border-border p-3"
                        >
                          <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                          <span className="font-medium text-foreground">{r.name}</span>
                          <span className="text-sm text-muted-foreground">
                            {r.kind === "link" ? r.url : "Fichier à télécharger"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </article>
          )}
        </QueryState>
      </main>
    </div>
  );
}
