import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { CourseCard } from "@/components/common/CourseCard";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton } from "@/components/common/Skeletons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useCatalog } from "@/hooks/queries";
import { fetchCatalogPage } from "@/data/http";
import { isLiveApi } from "@/lib/runtime";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { CATEGORIES, type CourseLevel } from "@/domain/types";
import { LEVEL_LABELS, LEVEL_ORDER } from "@/domain/labels";
import { fullName } from "@/domain/selectors";
import { isFree, normalizeText, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const SORTS = {
  popular: "Les plus suivis",
  rating: "Les mieux notés",
  recent: "Les plus récents",
  short: "Les plus courts",
} as const;
type SortKey = keyof typeof SORTS;

const PRICES = { all: "Tous", free: "Gratuits", paid: "Payants" } as const;
type PriceKey = keyof typeof PRICES;

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useLocalStorage<"grid" | "list">("learnhub-demo:catalog-view", "grid");

  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const levelParam = params.get("level") ?? "";
  const levels = useMemo(() => levelParam.split(",").filter(Boolean) as CourseLevel[], [levelParam]);
  const price = (params.get("price") as PriceKey) || "all";
  const sort = (params.get("sort") as SortKey) || "popular";
  const catalog = useCatalog(!isLiveApi);
  const liveCatalog = useInfiniteQuery({
    queryKey: ["catalog-live", q, category, levelParam, price, sort],
    enabled: isLiveApi,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      fetchCatalogPage({
        q: q || undefined,
        category: category || undefined,
        level: levels[0],
        free: price === "all" ? undefined : price === "free",
        sort: sort === "short" ? "popular" : sort,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
  const activeCatalog = isLiveApi ? liveCatalog : catalog;

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const activeFilters = levels.length + (price !== "all" ? 1 : 0);
  const hasAnyFilter = Boolean(q || category || activeFilters);

  const results = useMemo(() => {
    if (isLiveApi) return liveCatalog.data?.pages.flatMap((page) => page.items) ?? [];
    const items = catalog.data ?? [];
    const needle = normalizeText(q);
    const filtered = items.filter(({ course, instructor }) => {
      if (needle) {
        const haystack = normalizeText(
          [
            course.title,
            course.subtitle,
            course.description,
            course.tags.join(" "),
            fullName(instructor),
          ].join(" "),
        );
        if (!haystack.includes(needle)) return false;
      }
      if (category && course.category !== category) return false;
      if (levels.length && !levels.includes(course.level)) return false;
      if (price === "free" && !isFree(course.priceEur)) return false;
      if (price === "paid" && isFree(course.priceEur)) return false;
      return true;
    });
    const sorters: Record<SortKey, (a: (typeof items)[number], b: (typeof items)[number]) => number> = {
      popular: (a, b) => b.learnerCount - a.learnerCount,
      rating: (a, b) => b.course.rating - a.course.rating,
      recent: (a, b) => (b.course.publishedAt ?? "").localeCompare(a.course.publishedAt ?? ""),
      short: (a, b) => a.durationMin - b.durationMin,
    };
    return [...filtered].sort(sorters[sort] ?? sorters.popular);
  }, [catalog.data, liveCatalog.data, q, category, levels, price, sort]);

  const toggleLevel = (level: CourseLevel, checked: boolean) => {
    if (isLiveApi) {
      // L'API J1 filtre un niveau à la fois, contrairement à la maquette.
      update({ level: checked ? level : null });
      return;
    }
    const next = checked ? [...levels, level] : levels.filter((l) => l !== level);
    update({ level: LEVEL_ORDER.filter((l) => next.includes(l)).join(",") });
  };

  return (
    <>
      <PageHeader title="Catalogue" description="Des formations professionnelles, conçues par des experts." />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative flex-1 lg:max-w-md">
          <label htmlFor="catalog-search" className="sr-only">
            Rechercher dans le catalogue
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="catalog-search"
            type="search"
            value={q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder="Titre, sujet, formateur…"
            className="h-11 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={isLiveApi && sort === "short" ? "popular" : sort}
            onValueChange={(v) => update({ sort: v === "popular" ? null : v })}
          >
            <SelectTrigger className="h-11 w-48" aria-label="Trier les cours">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SORTS)
                .filter(([k]) => !isLiveApi || k !== "short")
                .map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="h-11">
                <SlidersHorizontal aria-hidden="true" />
                Filtres
                {activeFilters > 0 && (
                  <span className="ml-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                    {activeFilters}
                    <span className="sr-only"> actifs</span>
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent className="flex flex-col">
              <SheetHeader>
                <SheetTitle>Filtres</SheetTitle>
                <SheetDescription>
                  Affinez la liste des cours. Les résultats se mettent à jour immédiatement.
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-8 overflow-y-auto py-6">
                <fieldset>
                  <legend className="mb-3 text-sm font-semibold text-foreground">Niveau</legend>
                  <div className="space-y-3">
                    {LEVEL_ORDER.map((level) => (
                      <div key={level} className="flex items-center gap-3">
                        <Checkbox
                          id={`level-${level}`}
                          checked={levels.includes(level)}
                          onCheckedChange={(c) => toggleLevel(level, c === true)}
                        />
                        <Label htmlFor={`level-${level}`}>{LEVEL_LABELS[level]}</Label>
                      </div>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-3 text-sm font-semibold text-foreground">Prix</legend>
                  <RadioGroup value={price} onValueChange={(v) => update({ price: v === "all" ? null : v })}>
                    {Object.entries(PRICES).map(([k, label]) => (
                      <div key={k} className="flex items-center gap-3">
                        <RadioGroupItem id={`price-${k}`} value={k} />
                        <Label htmlFor={`price-${k}`}>{label}</Label>
                      </div>
                    ))}
                  </RadioGroup>
                </fieldset>
              </div>
              <SheetFooter>
                <Button
                  variant="outline"
                  disabled={activeFilters === 0}
                  onClick={() => update({ level: null, price: null })}
                >
                  Réinitialiser les filtres
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>

          <div
            role="group"
            aria-label="Mode d'affichage"
            className="flex overflow-hidden rounded-lg border border-input"
          >
            {(
              [
                ["grid", LayoutGrid, "Afficher en grille"],
                ["list", List, "Afficher en liste"],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                aria-label={label}
                onClick={() => setView(mode)}
                className={cn(
                  "flex h-11 w-11 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  view === mode ? "bg-primary text-primary-foreground" : "bg-card hover:bg-secondary",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div role="group" aria-label="Catégories" className="relative mt-4 flex gap-2 overflow-x-auto pb-1">
        {["", ...CATEGORIES].map((cat) => (
          <button
            key={cat || "all"}
            type="button"
            aria-pressed={category === cat}
            onClick={() => update({ category: cat || null })}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-ring",
              category === cat
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-foreground hover:bg-secondary",
            )}
          >
            {cat || "Toutes les catégories"}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {activeCatalog.isPending ? (
          <CardGridSkeleton />
        ) : activeCatalog.isError ? (
          <ErrorState error={activeCatalog.error} onRetry={() => activeCatalog.refetch()} />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {results.length === 0
                  ? "Aucun cours trouvé"
                  : isLiveApi
                    ? `${plural(results.length, "cours affiché", "cours affichés")}`
                    : `${plural(results.length, "cours trouvé", "cours trouvés")}`}
              </p>
              {hasAnyFilter && (
                <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
                  <X aria-hidden="true" />
                  Effacer la recherche et les filtres
                </Button>
              )}
            </div>
            {results.length === 0 ? (
              <div className="card-flat">
                <EmptyState
                  icon={Search}
                  title="Aucun cours ne correspond"
                  description="Essayez un autre mot-clé ou retirez un filtre."
                  action={
                    <Button onClick={() => setParams({}, { replace: true })}>Effacer la recherche</Button>
                  }
                />
              </div>
            ) : (
              <>
                <h2 className="sr-only">Résultats</h2>
                <ul
                  className={cn(
                    "grid gap-6",
                    view === "grid" ? "sm:grid-cols-2 xl:grid-cols-3" : "grid-cols-1",
                  )}
                >
                  {results.map((item, index) => (
                    <li key={item.course.id} className="flex">
                      <CourseCard
                        item={item}
                        priority={index < 3}
                        variant={view === "list" ? "compact" : "default"}
                        className="w-full"
                      />
                    </li>
                  ))}
                </ul>
                {isLiveApi && liveCatalog.hasNextPage && (
                  <div className="mt-6 flex justify-center">
                    <Button
                      variant="outline"
                      disabled={liveCatalog.isFetchingNextPage}
                      onClick={() => void liveCatalog.fetchNextPage()}
                    >
                      {liveCatalog.isFetchingNextPage ? "Chargement…" : "Charger plus de cours"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
