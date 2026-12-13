import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { BookOpen, Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CourseStatusBadge } from "@/components/common/Badges";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useAdminUsers,
  useArchiveCourse,
  useBulkStudioCourses,
  useCourseAction,
  type CourseAction,
  useDuplicateCourse,
  useRequestCourseReview,
  useStudioCourses,
} from "@/hooks/queries";
import type {
  CourseBulkAction,
  SortOrder,
  StudioCourseRow,
  StudioCourseSort,
  StudioCourseTab,
} from "@/data/api";
import { CATEGORIES, type Category } from "@/domain/types";
import { errorMessage } from "@/lib/errors";
import { fullName } from "@/domain/selectors";
import { formatDateTime, formatMoney, formatRelative, plural } from "@/lib/format";
import { COURSE_STATUS_LABELS } from "@/domain/labels";
import { cn } from "@/lib/utils";
import { useDemoSession } from "@/session/DemoSession";
import {
  NATIVE_SELECT,
  Pagination,
  PlainHeader,
  RowCheckbox,
  ScreenOptionsMenu,
  SortHeader,
  StatusTabs,
  type ColumnDef,
  type TabDef,
} from "./list/ListKit";
import { bulkToast } from "./list/bulk";
import { pageParam, useScreenOptions } from "./list/screen-options";

const TABS: TabDef<StudioCourseTab>[] = [
  { value: "all", label: "Tous" },
  { value: "published", label: "Publiés" },
  { value: "scheduled", label: "Planifiés" },
  { value: "draft", label: "Brouillons" },
  { value: "review", label: "En révision" },
  { value: "archived", label: "Archivés" },
  { value: "trash", label: "Corbeille" },
];
const TAB_VALUES = TABS.map((t) => t.value);
const SORTS: StudioCourseSort[] = ["updated", "title", "learners", "created"];

type BulkChoice = "" | "archive" | "unarchive" | "set_category" | "trash" | "restore" | "delete";

const BULK_DONE: Record<CourseBulkAction["action"], string> = {
  archive: "archivé(s)",
  unarchive: "restauré(s) en brouillon",
  set_category: "déplacé(s)",
  trash: "mis à la corbeille",
  restore: "restauré(s)",
  delete: "supprimé(s) définitivement",
};

/** Action d'une ligne : lien ou bouton, sous le titre (à la manière de WordPress). */
interface RowAction {
  label: string;
  to?: string;
  onClick?: () => void;
  danger?: boolean;
}

export default function StudioCourses() {
  const { role, userId } = useDemoSession();
  const isAdmin = role === "admin";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const columns: ColumnDef[] = [
    ...(isAdmin ? [{ id: "instructor", label: "Formateur" }] : []),
    { id: "status", label: "Statut" },
    { id: "category", label: "Catégorie" },
    { id: "lessons", label: "Leçons" },
    { id: "learners", label: "Apprenants" },
    { id: "revenue", label: "Revenus HT" },
    { id: "updated", label: "Modifié" },
  ];
  const [screen, setScreen] = useScreenOptions("courses", { hidden: [], pageSize: 25 });
  const shown = (id: string) => columns.some((c) => c.id === id) && !screen.hidden.includes(id);

  const tabParam = params.get("tab") as StudioCourseTab | null;
  const tab = tabParam && TAB_VALUES.includes(tabParam) ? tabParam : "all";
  const sortParam = params.get("sort") as StudioCourseSort | null;
  const sort = sortParam && SORTS.includes(sortParam) ? sortParam : "updated";
  const order: SortOrder =
    params.get("order") === "asc" || params.get("order") === "desc"
      ? (params.get("order") as SortOrder)
      : sort === "title"
        ? "asc"
        : "desc";
  const q = params.get("q") ?? "";
  const categoryParam = params.get("category") as Category | null;
  const category = categoryParam && CATEGORIES.includes(categoryParam) ? categoryParam : undefined;
  const instructorId = (isAdmin && params.get("instructor")) || undefined;
  const page = pageParam(params.get("page"));

  const list = useStudioCourses({
    tab,
    q: q || undefined,
    category,
    instructorId,
    sort,
    order,
    page,
    pageSize: screen.pageSize,
  });
  const users = useAdminUsers();
  const instructors = useMemo(
    () =>
      isAdmin
        ? (users.data ?? [])
            .filter((r) => r.user.role === "instructor" || r.coursesOwned > 0)
            .map((r) => r.user)
            .sort((a, b) => a.lastName.localeCompare(b.lastName, "fr"))
        : [],
    [isAdmin, users.data],
  );

  const bulk = useBulkStudioCourses();
  const duplicate = useDuplicateCourse();
  const archive = useArchiveCourse();
  const requestReview = useRequestCourseReview();

  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkChoice, setBulkChoice] = useState<BulkChoice>("");
  const [bulkCategory, setBulkCategory] = useState<Category | "">("");
  const [confirmBulk, setConfirmBulk] = useState<"archive" | "delete" | null>(null);
  const [toArchive, setToArchive] = useState<StudioCourseRow | null>(null);
  const [toDelete, setToDelete] = useState<StudioCourseRow | null>(null);
  const courseAction = useCourseAction();

  /** Change des paramètres d'URL ; tout changement de filtre revient à la page 1. */
  const setQuery = (changes: Record<string, string | undefined>, keepPage = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!keepPage) next.delete("page");
    setParams(next, { replace: true });
    setSelected([]);
  };

  const onSort = (column: StudioCourseSort) => {
    const nextOrder: SortOrder =
      sort === column ? (order === "asc" ? "desc" : "asc") : column === "title" ? "asc" : "desc";
    setQuery({ sort: column, order: nextOrder });
  };

  const rows = list.data?.items ?? [];
  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.course.id));
  const someChecked = rows.some((r) => selected.includes(r.course.id));

  const runBulk = (action: CourseBulkAction) =>
    bulk.mutate(
      { ids: selected, action },
      {
        onSuccess: (out) => {
          bulkToast(out, ["cours", "cours"], BULK_DONE[action.action]);
          setSelected(out.results.filter((r) => !r.ok).map((r) => r.id));
          setBulkChoice("");
        },
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const applyBulk = (e: FormEvent) => {
    e.preventDefault();
    if (!selected.length) return toast.info("Cochez au moins un cours.");
    if (bulkChoice === "archive" || bulkChoice === "delete") return setConfirmBulk(bulkChoice);
    if (bulkChoice === "unarchive" || bulkChoice === "trash" || bulkChoice === "restore")
      return runBulk({ action: bulkChoice });
    if (bulkChoice === "set_category") {
      if (!bulkCategory) return toast.info("Choisissez la nouvelle catégorie.");
      return runBulk({ action: "set_category", category: bulkCategory });
    }
    toast.info("Choisissez une action groupée.");
  };

  const onDuplicate = (row: StudioCourseRow) =>
    duplicate.mutate(row.course.id, {
      onSuccess: (copy) => {
        toast.success("Cours dupliqué", { description: "La copie est enregistrée en brouillon." });
        navigate(`/studio/courses/${copy.id}/edit`);
      },
      onError: (e) => toast.error("Duplication impossible", { description: errorMessage(e) }),
    });

  const onArchive = (row: StudioCourseRow, archived: boolean) =>
    archive.mutate(
      { courseId: row.course.id, archived },
      {
        onSuccess: () => toast.success(archived ? "Cours archivé" : "Cours restauré en brouillon"),
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const ACTION_DONE: Record<CourseAction, string> = {
    publishNow: "Cours publié",
    unschedule: "Planification annulée : le cours est en brouillon",
    trash: "Cours mis à la corbeille",
    restore: "Cours restauré",
    delete: "Cours supprimé définitivement",
  };
  const runAction = (row: StudioCourseRow, action: CourseAction) =>
    courseAction.mutate(
      { courseId: row.course.id, action },
      {
        onSuccess: () => toast.success(ACTION_DONE[action], { description: row.course.title }),
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const rowActions = (row: StudioCourseRow): RowAction[] => {
    const { course } = row;
    const edit = `/studio/courses/${course.id}/edit`;
    if (course.trashedAt)
      return [
        { label: "Restaurer", onClick: () => runAction(row, "restore") },
        { label: "Supprimer définitivement", onClick: () => setToDelete(row), danger: true },
      ];
    const own = course.instructorId === userId;
    const list: RowAction[] = [
      { label: "Modifier", to: edit },
      { label: course.status === "published" ? "Voir" : "Aperçu", to: `/courses/${course.id}` },
      { label: "Dupliquer", onClick: () => onDuplicate(row) },
    ];
    if (own && course.status === "published" && !course.revisionRequestedAt)
      list.push({ label: "Demander une revue", onClick: () => onRequestReview(row) });
    if (course.status === "scheduled")
      list.push({ label: "Publier maintenant", onClick: () => runAction(row, "publishNow") });
    if (course.status === "published" || course.status === "scheduled")
      list.push({ label: "Archiver", onClick: () => setToArchive(row), danger: true });
    if (course.status === "archived")
      list.push({ label: "Restaurer en brouillon", onClick: () => onArchive(row, false) });
    if (course.status === "draft" || course.status === "archived")
      list.push({ label: "Mettre à la corbeille", onClick: () => runAction(row, "trash"), danger: true });
    return list;
  };

  const onRequestReview = (row: StudioCourseRow) =>
    requestReview.mutate(row.course.id, {
      onSuccess: () =>
        toast.success("Revue demandée", { description: "Le cours reste en ligne pendant la revue." }),
      onError: (e) => toast.error("Demande impossible", { description: errorMessage(e) }),
    });

  const filtered = Boolean(q || category || instructorId || tab !== "all");
  const colCount = 2 + columns.filter((c) => shown(c.id)).length;

  return (
    <>
      <PageHeader
        title={isAdmin ? "Tous les cours" : "Mes cours"}
        description={
          isAdmin
            ? "Tous les cours de la plateforme. Vos modifications sur le cours d'un formateur sont journalisées."
            : "Créez, modifiez et suivez vos formations."
        }
        actions={
          <Button asChild>
            <Link to="/studio/courses/new">
              <Plus aria-hidden="true" />
              Créer un cours
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs
          label="Filtrer par statut"
          tabs={TABS}
          value={tab}
          counts={list.data?.counts}
          onChange={(v) => setQuery({ tab: v === "all" ? undefined : v })}
        />
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery({ q: search.trim() || undefined });
          }}
        >
          <label htmlFor="studio-courses-search" className="sr-only">
            Rechercher un cours
          </label>
          <Input
            id="studio-courses-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Titre ou adresse…"
            className="h-9 sm:w-60"
          />
          <Button type="submit" variant="outline" size="sm" className="h-9">
            <Search aria-hidden="true" />
            Rechercher
          </Button>
        </form>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <form onSubmit={applyBulk} className="flex flex-wrap items-center gap-2">
          <label htmlFor="studio-courses-bulk" className="sr-only">
            Action groupée
          </label>
          <select
            id="studio-courses-bulk"
            className={NATIVE_SELECT}
            value={bulkChoice}
            onChange={(e) => setBulkChoice(e.target.value as BulkChoice)}
          >
            <option value="">Actions groupées</option>
            {tab === "trash" ? (
              <>
                <option value="restore">Restaurer</option>
                <option value="delete">Supprimer définitivement</option>
              </>
            ) : (
              <>
                <option value="archive">Archiver</option>
                <option value="unarchive">Restaurer en brouillon</option>
                <option value="set_category">Changer de catégorie</option>
                <option value="trash">Mettre à la corbeille</option>
              </>
            )}
          </select>
          {bulkChoice === "set_category" && (
            <>
              <label htmlFor="studio-courses-bulk-category" className="sr-only">
                Nouvelle catégorie
              </label>
              <select
                id="studio-courses-bulk-category"
                className={NATIVE_SELECT}
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value as Category)}
              >
                <option value="">Nouvelle catégorie…</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </>
          )}
          <Button type="submit" variant="outline" size="sm" className="h-9" disabled={bulk.isPending}>
            Appliquer
          </Button>
        </form>

        <label htmlFor="studio-courses-category" className="sr-only">
          Filtrer par catégorie
        </label>
        <select
          id="studio-courses-category"
          className={NATIVE_SELECT}
          value={category ?? ""}
          onChange={(e) => setQuery({ category: e.target.value || undefined })}
        >
          <option value="">Toutes les catégories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {isAdmin && (
          <>
            <label htmlFor="studio-courses-instructor" className="sr-only">
              Filtrer par formateur
            </label>
            <select
              id="studio-courses-instructor"
              className={NATIVE_SELECT}
              value={instructorId ?? ""}
              onChange={(e) => setQuery({ instructor: e.target.value || undefined })}
            >
              <option value="">Tous les formateurs</option>
              {instructors.map((u) => (
                <option key={u.id} value={u.id}>
                  {fullName(u)}
                </option>
              ))}
            </select>
          </>
        )}
        <div className="ml-auto">
          <ScreenOptionsMenu columns={columns} options={screen} onChange={setScreen} />
        </div>
      </div>

      {selected.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
          {plural(selected.length, "cours sélectionné", "cours sélectionnés")}
        </p>
      )}

      <div className="mt-3">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <div className="card-flat relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm" aria-busy={list.isFetching}>
              <caption className="sr-only">
                Cours{tab !== "all" ? ` : ${TABS.find((t) => t.value === tab)?.label.toLowerCase()}` : ""}
              </caption>
              <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2">
                    <RowCheckbox
                      label="Tout sélectionner sur cette page"
                      checked={allChecked}
                      indeterminate={someChecked && !allChecked}
                      disabled={rows.length === 0}
                      onChange={(c) => setSelected(c ? rows.map((r) => r.course.id) : [])}
                    />
                  </th>
                  <SortHeader
                    label="Titre"
                    active={sort === "title"}
                    order={order}
                    onSort={() => onSort("title")}
                  />
                  {shown("instructor") && <PlainHeader>Formateur</PlainHeader>}
                  {shown("status") && <PlainHeader>Statut</PlainHeader>}
                  {shown("category") && <PlainHeader>Catégorie</PlainHeader>}
                  {shown("lessons") && <PlainHeader className="text-right">Leçons</PlainHeader>}
                  {shown("learners") && (
                    <SortHeader
                      label="Apprenants"
                      active={sort === "learners"}
                      order={order}
                      onSort={() => onSort("learners")}
                      className="text-right"
                    />
                  )}
                  {shown("revenue") && <PlainHeader className="text-right">Revenus HT</PlainHeader>}
                  {shown("updated") && (
                    <SortHeader
                      label="Modifié"
                      active={sort === "updated"}
                      order={order}
                      onSort={() => onSort("updated")}
                    />
                  )}
                </tr>
              </thead>
              <tbody>
                {list.isPending ? (
                  <tr>
                    <td colSpan={colCount} className="px-3 py-8 text-center text-muted-foreground">
                      Chargement des cours…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={colCount}>
                      <EmptyState
                        icon={BookOpen}
                        title={
                          tab === "trash" && !q
                            ? "La corbeille est vide"
                            : filtered
                              ? "Aucun cours ne correspond"
                              : "Aucun cours pour l'instant"
                        }
                        description={
                          tab === "trash" && !q
                            ? "Les cours mis à la corbeille y restent 30 jours, puis sont supprimés s'ils n'ont jamais eu d'inscrit (sinon archivés)."
                            : filtered
                              ? "Modifiez la recherche ou les filtres."
                              : "Créez votre premier cours : il restera en brouillon tant que vous ne le soumettez pas."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const { course } = row;
                    const own = course.instructorId === userId;
                    const checked = selected.includes(course.id);
                    return (
                      <tr
                        key={course.id}
                        className="group border-b border-border last:border-0 hover:bg-secondary/30"
                        aria-selected={checked}
                      >
                        <td className="px-3 py-3 align-top">
                          <RowCheckbox
                            label={`Sélectionner ${course.title}`}
                            checked={checked}
                            onChange={(c) =>
                              setSelected((s) => (c ? [...s, course.id] : s.filter((id) => id !== course.id)))
                            }
                          />
                        </td>
                        <td className="max-w-[22rem] px-3 py-3 align-top">
                          <Link
                            to={`/studio/courses/${course.id}/edit`}
                            className="inline-flex min-h-6 items-center font-semibold text-foreground hover:text-primary hover:underline focus-ring"
                          >
                            {course.title}
                          </Link>
                          {course.reviewNote && course.status === "draft" && (
                            <p className="mt-1 text-xs text-destructive-strong">
                              Motif de la modération : {course.reviewNote}
                            </p>
                          )}
                          {course.revisionRequestedAt && course.status === "published" && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Revue demandée {formatRelative(course.revisionRequestedAt)}, le cours reste en
                              ligne.
                            </p>
                          )}
                          {course.scheduledAt && course.status === "scheduled" && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Publication le {formatDateTime(course.scheduledAt)}
                            </p>
                          )}
                          {course.trashedAt && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              À la corbeille {formatRelative(course.trashedAt)} (
                              {COURSE_STATUS_LABELS[course.status].toLowerCase()})
                            </p>
                          )}
                          <ul
                            aria-label={`Actions pour ${course.title}`}
                            className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground"
                          >
                            {rowActions(row).map((a) => {
                              const cls = cn(
                                "inline-flex min-h-6 items-center hover:underline focus-ring",
                                a.danger ? "text-destructive-strong" : "text-primary",
                              );
                              const label = (
                                <>
                                  {a.label}
                                  <span className="sr-only"> {course.title}</span>
                                </>
                              );
                              return (
                                <li key={a.label}>
                                  {a.to ? (
                                    <Link to={a.to} className={cls}>
                                      {label}
                                    </Link>
                                  ) : (
                                    <button type="button" onClick={a.onClick} className={cls}>
                                      {label}
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </td>
                        {shown("instructor") && (
                          <td className="px-3 py-3 align-top text-foreground">
                            {own ? "Vous" : fullName(row.instructor)}
                          </td>
                        )}
                        {shown("status") && (
                          <td className="px-3 py-3 align-top">
                            <CourseStatusBadge status={course.status} />
                          </td>
                        )}
                        {shown("category") && (
                          <td className="px-3 py-3 align-top text-foreground">{course.category}</td>
                        )}
                        {shown("lessons") && (
                          <td className="px-3 py-3 text-right align-top tabular-nums">{row.lessonCount}</td>
                        )}
                        {shown("learners") && (
                          <td className="px-3 py-3 text-right align-top tabular-nums">{row.learnerCount}</td>
                        )}
                        {shown("revenue") && (
                          <td className="whitespace-nowrap px-3 py-3 text-right align-top tabular-nums">
                            {formatMoney(row.revenue)}
                          </td>
                        )}
                        {shown("updated") && (
                          <td className="whitespace-nowrap px-3 py-3 align-top text-muted-foreground">
                            {formatRelative(course.updatedAt)}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {list.data && (
        <div className="mt-3">
          <Pagination
            page={list.data.page}
            pageSize={list.data.pageSize}
            total={list.data.total}
            noun={["cours", "cours"]}
            onPage={(p) => setQuery({ page: p > 1 ? String(p) : undefined }, true)}
          />
        </div>
      )}

      <ConfirmDialog
        open={toArchive !== null}
        onOpenChange={(o) => !o && setToArchive(null)}
        title="Archiver ce cours ?"
        description={
          toArchive?.course.status === "scheduled"
            ? "La publication planifiée est annulée et le cours rangé dans les archives. Vous pourrez le restaurer en brouillon."
            : "Le cours sera retiré du catalogue ; les apprenants inscrits gardent leur accès. Vous pourrez le restaurer en brouillon."
        }
        confirmLabel="Archiver"
        destructive
        onConfirm={() => toArchive && onArchive(toArchive, true)}
      />
      <ConfirmDialog
        open={confirmBulk === "archive"}
        onOpenChange={(o) => !o && setConfirmBulk(null)}
        title={`Archiver ${plural(selected.length, "cours", "cours")} ?`}
        description="Les cours publiés seront retirés du catalogue (les inscrits gardent leur accès). Les cours en révision sont ignorés. Vous pourrez les restaurer en brouillon."
        confirmLabel="Archiver"
        destructive
        onConfirm={() => runBulk({ action: "archive" })}
      />
      <ConfirmDialog
        open={confirmBulk === "delete"}
        onOpenChange={(o) => !o && setConfirmBulk(null)}
        title={`Supprimer définitivement ${plural(selected.length, "cours", "cours")} ?`}
        description="Le programme, les leçons et les fichiers seront effacés, sans retour possible. Un cours qui a eu des inscrits ou des paiements ne peut pas être supprimé."
        confirmLabel="Supprimer définitivement"
        destructive
        onConfirm={() => runBulk({ action: "delete" })}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer définitivement ce cours ?"
        description={`« ${toDelete?.course.title ?? ""} » : programme, leçons et fichiers seront effacés, sans retour possible.`}
        confirmLabel="Supprimer définitivement"
        destructive
        onConfirm={() => toDelete && runAction(toDelete, "delete")}
      />
    </>
  );
}
