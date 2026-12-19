import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { FileText, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBulkStudioLessons, useStudioCourses, useStudioLessons } from "@/hooks/queries";
import type { StudioLessonTab } from "@/data/api";
import type { LessonAccess } from "@/domain/types";
import { LESSON_TYPE_LABELS } from "@/domain/labels";
import { LESSON_ICONS } from "@/components/common/lesson-icons";
import { errorMessage } from "@/lib/errors";
import { formatDuration, plural } from "@/lib/format";
import {
  NATIVE_SELECT,
  Pagination,
  PlainHeader,
  RowCheckbox,
  ScreenOptionsMenu,
  StatusTabs,
  type ColumnDef,
  type TabDef,
} from "./list/ListKit";
import { bulkToast } from "./list/bulk";
import { pageParam, useScreenOptions } from "./list/screen-options";

const TABS: TabDef<StudioLessonTab>[] = [
  { value: "all", label: "Toutes" },
  { value: "video", label: "Vidéos" },
  { value: "reading", label: "Lectures" },
  { value: "quiz", label: "Quiz" },
  { value: "exercise", label: "Exercices" },
];
const TAB_VALUES = TABS.map((t) => t.value);
const ACCESS_LABELS: Record<LessonAccess, string> = {
  enrolled: "Inscrits",
  public: "Aperçu gratuit",
};

const COLUMNS: ColumnDef[] = [
  { id: "course", label: "Cours" },
  { id: "type", label: "Type" },
  { id: "access", label: "Accès" },
  { id: "duration", label: "Durée" },
  { id: "quiz", label: "Questions" },
];

type BulkChoice = "" | LessonAccess;

export default function StudioLessons() {
  const [params, setParams] = useSearchParams();
  const [screen, setScreen] = useScreenOptions("lessons", { hidden: [], pageSize: 25 });
  const shown = (id: string) => !screen.hidden.includes(id);

  const tabParam = params.get("tab") as StudioLessonTab | null;
  const tab = tabParam && TAB_VALUES.includes(tabParam) ? tabParam : "all";
  const q = params.get("q") ?? "";
  const courseId = params.get("course") || undefined;
  const accessParam = params.get("access");
  const access = accessParam === "public" || accessParam === "enrolled" ? accessParam : undefined;
  const page = pageParam(params.get("page"));

  const list = useStudioLessons({
    tab,
    q: q || undefined,
    courseId,
    access,
    page,
    pageSize: screen.pageSize,
  });
  // Choix du cours : les 100 premiers du périmètre, par titre.
  const courses = useStudioCourses({ sort: "title", order: "asc", pageSize: 100 });
  const bulk = useBulkStudioLessons();

  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkChoice, setBulkChoice] = useState<BulkChoice>("");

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

  const rows = list.data?.items ?? [];
  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const someChecked = rows.some((r) => selected.includes(r.id));

  const applyBulk = (e: FormEvent) => {
    e.preventDefault();
    if (!selected.length) return toast.info("Cochez au moins une leçon.");
    if (!bulkChoice) return toast.info("Choisissez une action groupée.");
    bulk.mutate(
      { ids: selected, action: { action: "set_access", access: bulkChoice } },
      {
        onSuccess: (out) => {
          bulkToast(out, ["leçon"], "mise(s) à jour");
          setSelected(out.results.filter((r) => !r.ok).map((r) => r.id));
          setBulkChoice("");
        },
        onError: (err) => toast.error("Action impossible", { description: errorMessage(err) }),
      },
    );
  };

  const filtered = Boolean(q || courseId || access || tab !== "all");
  const colCount = 2 + COLUMNS.filter((c) => shown(c.id)).length;

  return (
    <>
      <PageHeader
        title="Leçons"
        description="Toutes les leçons de vos cours, pour les retrouver et les modifier vite."
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <StatusTabs
          label="Filtrer par type"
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
          <label htmlFor="studio-lessons-search" className="sr-only">
            Rechercher une leçon
          </label>
          <Input
            id="studio-lessons-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Titre de la leçon…"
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
          <label htmlFor="studio-lessons-bulk" className="sr-only">
            Action groupée
          </label>
          <select
            id="studio-lessons-bulk"
            className={NATIVE_SELECT}
            value={bulkChoice}
            onChange={(e) => setBulkChoice(e.target.value as BulkChoice)}
          >
            <option value="">Actions groupées</option>
            <option value="public">Ouvrir en aperçu gratuit</option>
            <option value="enrolled">Réserver aux inscrits</option>
          </select>
          <Button type="submit" variant="outline" size="sm" className="h-9" disabled={bulk.isPending}>
            Appliquer
          </Button>
        </form>
        <label htmlFor="studio-lessons-course" className="sr-only">
          Filtrer par cours
        </label>
        <select
          id="studio-lessons-course"
          className={`${NATIVE_SELECT} max-w-[16rem]`}
          value={courseId ?? ""}
          onChange={(e) => setQuery({ course: e.target.value || undefined })}
        >
          <option value="">Tous les cours</option>
          {(courses.data?.items ?? []).map((r) => (
            <option key={r.course.id} value={r.course.id}>
              {r.course.title}
            </option>
          ))}
        </select>
        <label htmlFor="studio-lessons-access" className="sr-only">
          Filtrer par accès
        </label>
        <select
          id="studio-lessons-access"
          className={NATIVE_SELECT}
          value={access ?? ""}
          onChange={(e) => setQuery({ access: e.target.value || undefined })}
        >
          <option value="">Tous les accès</option>
          <option value="enrolled">{ACCESS_LABELS.enrolled}</option>
          <option value="public">{ACCESS_LABELS.public}</option>
        </select>
        <div className="ml-auto">
          <ScreenOptionsMenu columns={COLUMNS} options={screen} onChange={setScreen} />
        </div>
      </div>

      {selected.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
          {plural(selected.length, "leçon sélectionnée", "leçons sélectionnées")}
        </p>
      )}

      <div className="mt-3">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <div className="card-flat relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm" aria-busy={list.isFetching}>
              <caption className="sr-only">Leçons</caption>
              <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2">
                    <RowCheckbox
                      label="Tout sélectionner sur cette page"
                      checked={allChecked}
                      indeterminate={someChecked && !allChecked}
                      disabled={rows.length === 0}
                      onChange={(c) => setSelected(c ? rows.map((r) => r.id) : [])}
                    />
                  </th>
                  <PlainHeader>Titre</PlainHeader>
                  {shown("course") && <PlainHeader>Cours</PlainHeader>}
                  {shown("type") && <PlainHeader>Type</PlainHeader>}
                  {shown("access") && <PlainHeader>Accès</PlainHeader>}
                  {shown("duration") && <PlainHeader className="text-right">Durée</PlainHeader>}
                  {shown("quiz") && <PlainHeader className="text-right">Questions</PlainHeader>}
                </tr>
              </thead>
              <tbody>
                {list.isPending ? (
                  <tr>
                    <td colSpan={colCount} className="px-3 py-8 text-center text-muted-foreground">
                      Chargement des leçons…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={colCount}>
                      <EmptyState
                        icon={FileText}
                        title={filtered ? "Aucune leçon ne correspond" : "Aucune leçon pour l'instant"}
                        description={
                          filtered
                            ? "Modifiez la recherche ou les filtres."
                            : "Ajoutez des leçons depuis le programme d'un cours."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const Icon = LESSON_ICONS[row.type];
                    const checked = selected.includes(row.id);
                    return (
                      <tr
                        key={row.id}
                        className="border-b border-border last:border-0 hover:bg-secondary/30"
                        aria-selected={checked}
                      >
                        <td className="px-3 py-3 align-top">
                          <RowCheckbox
                            label={`Sélectionner ${row.title}`}
                            checked={checked}
                            onChange={(c) =>
                              setSelected((s) => (c ? [...s, row.id] : s.filter((id) => id !== row.id)))
                            }
                          />
                        </td>
                        <td className="max-w-[22rem] px-3 py-3 align-top">
                          <Link
                            to={`/studio/lessons/${row.id}`}
                            className="inline-flex min-h-6 items-center font-semibold text-foreground hover:text-primary hover:underline focus-ring"
                          >
                            {row.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Module {row.module.position} · leçon {row.position} - {row.module.title}
                          </p>
                        </td>
                        {shown("course") && (
                          <td className="max-w-[16rem] px-3 py-3 align-top">
                            <Link
                              to={`/studio/courses/${row.course.id}/edit`}
                              className="inline-flex min-h-6 items-center text-primary hover:underline focus-ring"
                            >
                              {row.course.title}
                            </Link>
                          </td>
                        )}
                        {shown("type") && (
                          <td className="whitespace-nowrap px-3 py-3 align-top">
                            <span className="inline-flex items-center gap-1.5">
                              <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                              {LESSON_TYPE_LABELS[row.type]}
                            </span>
                          </td>
                        )}
                        {shown("access") && (
                          <td className="whitespace-nowrap px-3 py-3 align-top">
                            {ACCESS_LABELS[row.access]}
                          </td>
                        )}
                        {shown("duration") && (
                          <td className="whitespace-nowrap px-3 py-3 text-right align-top tabular-nums">
                            {formatDuration(row.durationMin)}
                          </td>
                        )}
                        {shown("quiz") && (
                          <td className="px-3 py-3 text-right align-top tabular-nums">
                            {row.quizCount || "-"}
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
            noun={["leçon"]}
            onPage={(p) => setQuery({ page: p > 1 ? String(p) : undefined }, true)}
          />
        </div>
      )}
    </>
  );
}
