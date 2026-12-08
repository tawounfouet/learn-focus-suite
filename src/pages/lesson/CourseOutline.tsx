import { Link } from "react-router";
import { CheckCircle2 } from "lucide-react";
import type { CourseDetail } from "@/data/api";
import { LESSON_ICONS } from "@/components/common/lesson-icons";
import { ProgressBar } from "@/components/common/ProgressBar";
import { formatDuration, NBSP } from "@/lib/format";
import { LESSON_TYPE_LABELS } from "@/domain/labels";
import { cn } from "@/lib/utils";

/** Sommaire du cours dans le lecteur : modules, leçons, état de chaque leçon. */
export function CourseOutline({
  data,
  currentLessonId,
  onNavigate,
}: {
  data: CourseDetail;
  currentLessonId: string;
  onNavigate?: () => void;
}) {
  const done = new Set(data.enrollment?.completedLessonIds ?? []);
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <p className="text-sm text-muted-foreground">
          {data.progress}
          {NBSP}% terminé · {data.completed}/{data.lessonCount} leçons
        </p>
        <ProgressBar value={data.progress} size="sm" label="Progression dans le cours" className="mt-2" />
      </div>
      <nav aria-label="Sommaire du cours" className="flex-1 overflow-y-auto">
        <ol>
          {data.modules.map((module, mi) => (
            <li key={module.id} className="border-b border-border">
              <div className="bg-secondary/40 px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Module {mi + 1}
                </p>
                <p className="font-medium text-foreground">{module.title}</p>
              </div>
              <ol>
                {module.lessons.map((lesson) => {
                  const Icon = LESSON_ICONS[lesson.type];
                  const current = lesson.id === currentLessonId;
                  const completed = done.has(lesson.id);
                  return (
                    <li key={lesson.id}>
                      <Link
                        to={`/courses/${data.course.id}/learn/${lesson.id}`}
                        onClick={onNavigate}
                        aria-current={current ? "page" : undefined}
                        className={cn(
                          "flex items-start gap-3 px-4 py-3 text-left hover:bg-secondary/60 focus-visible:bg-secondary focus-visible:outline-none",
                          current && "bg-accent",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                            completed
                              ? "bg-success text-success-foreground"
                              : current
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-muted-foreground",
                          )}
                        >
                          {completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Icon className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span
                            className={cn(
                              "block text-sm",
                              current ? "font-semibold text-foreground" : "text-foreground",
                            )}
                          >
                            {lesson.title}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {LESSON_TYPE_LABELS[lesson.type]} · {formatDuration(lesson.durationMin)}
                            {completed && <span className="sr-only"> · terminée</span>}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
