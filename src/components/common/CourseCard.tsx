import { Link } from "react-router";
import { Clock, Star, Users, PlayCircle, CheckCircle2 } from "lucide-react";
import type { CourseSummary, LearnerProgress } from "@/data/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatHours, formatNumber, formatPrice, isFree, plural } from "@/lib/format";
import { fullName } from "@/domain/selectors";
import { CourseCover } from "./CourseCover";
import { LevelBadge, Pill } from "./Badges";
import { ProgressBar } from "./ProgressBar";
import { UserAvatar } from "./UserAvatar";

type Item = CourseSummary & Partial<LearnerProgress>;

interface Props {
  item: Item;
  variant?: "default" | "progress" | "compact";
  className?: string;
  /** Carte visible au chargement de la page : image chargée en priorité. */
  priority?: boolean;
}

function lessonHref(item: Item) {
  return item.nextLessonId
    ? `/courses/${item.course.id}/learn/${item.nextLessonId}`
    : `/courses/${item.course.id}`;
}

/** Carte de cours. Un seul lien couvre la carte (motif « stretched link ») : aucune imbrication interactive. */
export function CourseCard({ item, variant = "default", className, priority = false }: Props) {
  const { course, instructor } = item;
  const enrolled = Boolean(item.enrollment);
  const done = Boolean(item.enrollment?.completedAt);
  const progress = item.progress ?? 0;

  if (variant === "compact") {
    return (
      <article className={cn("card-elevated group relative flex gap-4 p-4", className)}>
        <CourseCover
          src={course.coverUrl}
          title={course.title}
          priority={priority}
          className="h-20 w-28 shrink-0 rounded-lg sm:w-36"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Pill tone="primary">{course.category}</Pill>
            <LevelBadge level={course.level} />
          </div>
          <h3 className="font-semibold text-foreground">
            <Link
              to={`/courses/${course.id}`}
              className="after:absolute after:inset-0 after:rounded-xl group-hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {course.title}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{fullName(instructor)}</p>
          {enrolled ? (
            <div className="mt-2 flex items-center gap-3">
              <ProgressBar
                value={progress}
                size="sm"
                label={`Progression : ${progress} %`}
                className="max-w-48"
              />
              <span className="text-xs text-muted-foreground">{done ? "Terminé" : `${progress} %`}</span>
            </div>
          ) : (
            <p className="mt-2 text-sm font-semibold text-foreground">{formatPrice(course.priceEur)}</p>
          )}
        </div>
      </article>
    );
  }

  if (variant === "progress") {
    return (
      <article className={cn("card-elevated group relative flex flex-col overflow-hidden", className)}>
        <div className="relative">
          <CourseCover
            src={course.coverUrl}
            title={course.title}
            priority={priority}
            className="h-36 w-full"
          />
          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/20">
            <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <div className="flex flex-1 flex-col p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Pill tone="primary">{course.category}</Pill>
            <LevelBadge level={course.level} />
          </div>
          <h3 className="line-clamp-2 font-semibold text-foreground">
            <Link
              to={`/courses/${course.id}`}
              className="hover:text-primary focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {course.title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{fullName(instructor)}</p>
          <div className="mt-auto pt-4">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                {item.completed ?? 0} / {plural(item.lessonCount, "leçon")}
              </span>
              <span className="font-medium text-foreground">{progress} %</span>
            </div>
            <ProgressBar value={progress} label={`Progression du cours ${course.title}`} />
            <Button asChild className="mt-4 w-full">
              <Link to={lessonHref(item)}>
                <PlayCircle aria-hidden="true" />
                {progress === 0 ? "Commencer" : "Reprendre"}
                <span className="sr-only"> le cours {course.title}</span>
              </Link>
            </Button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className={cn("card-elevated group relative flex flex-col overflow-hidden", className)}>
      <div className="relative overflow-hidden">
        <CourseCover
          src={course.coverUrl}
          title={course.title}
          priority={priority}
          className="h-40 w-full transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <span
          className={cn(
            "absolute right-3 top-3 rounded-full px-3 py-1 text-sm font-semibold shadow-sm backdrop-blur",
            isFree(course.priceEur) ? "bg-card/95 text-success-strong" : "bg-card/95 text-foreground",
          )}
        >
          {formatPrice(course.priceEur)}
        </span>
        {enrolled && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-sm">
            {done ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            {done ? "Terminé" : `Inscrit · ${progress} %`}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Pill tone="primary">{course.category}</Pill>
          <LevelBadge level={course.level} />
        </div>
        <h3 className="line-clamp-2 font-semibold text-foreground">
          <Link
            to={`/courses/${course.id}`}
            className="after:absolute after:inset-0 after:rounded-xl group-hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {course.title}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{course.subtitle}</p>
        <div className="mt-3 flex items-center gap-2">
          <UserAvatar user={instructor} size="xs" />
          <span className="text-sm text-muted-foreground">{fullName(instructor)}</span>
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-border pt-3 text-sm text-muted-foreground">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Durée :</span>
              {formatHours(item.durationMin)}
            </span>
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Apprenants :</span>
              {formatNumber(item.learnerCount)}
            </span>
          </div>
          {course.reviewCount > 0 && (
            <span className="flex items-center gap-1">
              <Star className="h-4 w-4 fill-warning text-warning" aria-hidden="true" />
              <span className="font-medium text-foreground">{course.rating.toLocaleString("fr-FR")}</span>
              <span className="sr-only">sur 5</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
