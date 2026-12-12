import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Copy,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton } from "@/components/common/Skeletons";
import { CourseCover } from "@/components/common/CourseCover";
import { CourseStatusBadge } from "@/components/common/Badges";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useArchiveCourse,
  useDuplicateCourse,
  useInstructorCourses,
  useRequestCourseReview,
} from "@/hooks/queries";
import type { InstructorCourseRow } from "@/data/api";
import type { CourseStatus } from "@/domain/types";
import { COURSE_STATUS_LABELS } from "@/domain/labels";
import { errorMessage } from "@/lib/errors";
import { formatMoney, formatPrice, formatRelative, NBSP, normalizeText, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = "all" | CourseStatus;
const FILTERS: Filter[] = ["all", "published", "review", "draft", "archived"];

export default function InstructorCourses() {
  const query = useInstructorCourses();
  const duplicate = useDuplicateCourse();
  const archive = useArchiveCourse();
  const requestReview = useRequestCourseReview();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [toArchive, setToArchive] = useState<InstructorCourseRow | null>(null);

  const rows = useMemo(() => query.data ?? [], [query.data]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, published: 0, review: 0, draft: 0, archived: 0 };
    for (const r of rows) {
      c[r.course.status] += 1;
      if (r.course.status !== "archived") c.all += 1;
    }
    return c;
  }, [rows]);

  const visible = rows.filter((r) => {
    if (filter === "all" ? r.course.status === "archived" : r.course.status !== filter) return false;
    return !q || normalizeText(r.course.title).includes(normalizeText(q));
  });

  const onDuplicate = (row: InstructorCourseRow) =>
    duplicate.mutate(row.course.id, {
      onSuccess: (copy) => {
        toast.success("Cours dupliqué", { description: "La copie est enregistrée en brouillon." });
        navigate(`/instructor/courses/${copy.id}/edit`);
      },
      onError: (e) => toast.error("Duplication impossible", { description: errorMessage(e) }),
    });

  const onArchive = (row: InstructorCourseRow, archived: boolean) =>
    archive.mutate(
      { courseId: row.course.id, archived },
      {
        onSuccess: () => toast.success(archived ? "Cours archivé" : "Cours restauré en brouillon"),
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  return (
    <>
      <PageHeader
        title="Mes cours"
        description="Créez, modifiez et suivez vos formations."
        actions={
          <Button asChild>
            <Link to="/instructor/courses/new">
              <Plus aria-hidden="true" />
              Créer un cours
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          role="group"
          aria-label="Filtrer par statut"
          className="relative flex gap-2 overflow-x-auto pb-1"
        >
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-ring",
                filter === f
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground hover:bg-secondary",
              )}
            >
              {f === "all" ? "Actifs" : COURSE_STATUS_LABELS[f]} ({counts[f]})
            </button>
          ))}
        </div>
        <div className="relative md:w-72">
          <label htmlFor="my-courses-search" className="sr-only">
            Rechercher un de mes cours
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="my-courses-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher…"
            className="pl-9"
          />
        </div>
      </div>

      <div className="mt-6">
        {query.isPending ? (
          <CardGridSkeleton count={3} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : visible.length === 0 ? (
          <div className="card-flat">
            <EmptyState
              icon={BookOpen}
              title={
                rows.length === 0 ? "Vous n'avez pas encore de cours" : "Aucun cours dans cette catégorie"
              }
              description={
                rows.length === 0
                  ? "Créez votre premier cours : il restera en brouillon tant que vous ne le soumettez pas."
                  : undefined
              }
              action={
                rows.length === 0 ? (
                  <Button asChild>
                    <Link to="/instructor/courses/new">Créer un cours</Link>
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((row) => {
              const { course } = row;
              return (
                <li key={course.id} className="card-flat flex flex-col overflow-hidden">
                  <div className="relative">
                    <CourseCover src={course.coverUrl} title={course.title} className="h-36 w-full" />
                    <div className="absolute left-3 top-3">
                      <CourseStatusBadge status={course.status} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-foreground">{course.title}</h2>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="-mr-2 -mt-1 h-9 w-9 shrink-0"
                            aria-label={`Actions pour ${course.title}`}
                          >
                            <MoreHorizontal aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link to={`/instructor/courses/${course.id}/edit`}>
                              <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
                              Modifier
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link to={`/courses/${course.id}`}>
                              <Eye className="mr-2 h-4 w-4" aria-hidden="true" />
                              {course.status === "published" ? "Voir la fiche" : "Aperçu"}
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onDuplicate(row)}>
                            <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                            Dupliquer
                          </DropdownMenuItem>
                          {course.status === "published" && !course.revisionRequestedAt && (
                            <DropdownMenuItem
                              onSelect={() =>
                                requestReview.mutate(course.id, {
                                  onSuccess: () =>
                                    toast.success("Revue demandée", {
                                      description: "Le cours reste en ligne pendant la revue.",
                                    }),
                                  onError: (e) =>
                                    toast.error("Demande impossible", { description: errorMessage(e) }),
                                })
                              }
                            >
                              <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                              Demander une revue
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          {course.status === "archived" ? (
                            <DropdownMenuItem onSelect={() => onArchive(row, false)}>
                              <ArchiveRestore className="mr-2 h-4 w-4" aria-hidden="true" />
                              Restaurer
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              onSelect={() => setToArchive(row)}
                              className="text-destructive-strong focus:text-destructive-strong"
                            >
                              <Archive className="mr-2 h-4 w-4" aria-hidden="true" />
                              Archiver
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {plural(row.lessonCount, "leçon")} · {formatPrice(course.priceEur)} · modifié{" "}
                      {formatRelative(course.updatedAt)}
                    </p>
                    {course.reviewNote && course.status === "draft" && (
                      <p className="mt-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive-strong">
                        Motif de la modération : {course.reviewNote}
                      </p>
                    )}
                    {course.revisionRequestedAt && course.status === "published" && (
                      <p className="mt-2 rounded-md bg-secondary p-2 text-xs text-foreground">
                        Revue demandée {formatRelative(course.revisionRequestedAt)}, le cours reste en ligne.
                      </p>
                    )}
                    <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-border pt-3 text-center">
                      <div className="flex flex-col-reverse">
                        <dt className="text-xs text-muted-foreground">Apprenants</dt>
                        <dd className="font-semibold text-foreground">{row.learnerCount}</dd>
                      </div>
                      <div className="flex flex-col-reverse">
                        <dt className="text-xs text-muted-foreground">Complétion</dt>
                        <dd className="font-semibold text-foreground">
                          {row.completionRate}
                          {NBSP}%
                        </dd>
                      </div>
                      <div className="flex flex-col-reverse">
                        <dt className="text-xs text-muted-foreground">Revenus</dt>
                        <dd className="font-semibold text-foreground">{formatMoney(row.revenue)}</dd>
                      </div>
                    </dl>
                    <Button asChild variant="outline" className="mt-4">
                      <Link to={`/instructor/courses/${course.id}/edit`}>
                        <Pencil aria-hidden="true" />
                        Modifier
                        <span className="sr-only"> {course.title}</span>
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={toArchive !== null}
        onOpenChange={(o) => !o && setToArchive(null)}
        title="Archiver ce cours ?"
        description={
          toArchive?.course.status === "published"
            ? "Le cours sera retiré du catalogue. Les apprenants déjà inscrits ne pourront plus le suivre depuis le catalogue. Vous pourrez le restaurer en brouillon."
            : "Le cours sera rangé dans les archives. Vous pourrez le restaurer en brouillon."
        }
        confirmLabel="Archiver"
        destructive
        onConfirm={() => toArchive && onArchive(toArchive, true)}
      />
    </>
  );
}
