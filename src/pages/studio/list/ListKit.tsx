import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SortOrder, StudioPageSize } from "@/data/api";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PAGE_SIZES, type ScreenOptions } from "./screen-options";

// Briques des listes du Studio, à la manière de WordPress : onglets de statut avec compteurs,
// actions groupées, options d'écran, en-têtes triables et pagination.

export interface TabDef<T extends string> {
  value: T;
  label: string;
}

export function StatusTabs<T extends string>({
  label,
  tabs,
  value,
  counts,
  onChange,
}: {
  label: string;
  tabs: TabDef<T>[];
  value: T;
  counts?: Record<string, number>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
      {tabs.map((t, i) => (
        <span key={t.value} className="flex items-center gap-1">
          {i > 0 && (
            <span className="text-border" aria-hidden="true">
              |
            </span>
          )}
          <button
            type="button"
            aria-pressed={value === t.value}
            onClick={() => onChange(t.value)}
            className={cn(
              "rounded px-1.5 py-1 focus-ring",
              value === t.value
                ? "font-semibold text-foreground"
                : "text-primary hover:text-primary/80 hover:underline",
            )}
          >
            {t.label} <span className="font-normal text-muted-foreground">({counts?.[t.value] ?? 0})</span>
          </button>
        </span>
      ))}
    </div>
  );
}

export interface ColumnDef {
  id: string;
  label: string;
}

export function ScreenOptionsMenu({
  columns,
  options,
  onChange,
}: {
  columns: ColumnDef[];
  options: ScreenOptions;
  onChange: (next: ScreenOptions) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings2 aria-hidden="true" />
          Options d'écran
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Colonnes</DropdownMenuLabel>
        {columns.map((c) => (
          <DropdownMenuCheckboxItem
            key={c.id}
            checked={!options.hidden.includes(c.id)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(checked) =>
              onChange({
                ...options,
                hidden: checked ? options.hidden.filter((h) => h !== c.id) : [...options.hidden, c.id],
              })
            }
          >
            {c.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Lignes par page</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={String(options.pageSize)}
          onValueChange={(v) => onChange({ ...options, pageSize: Number(v) as StudioPageSize })}
        >
          {PAGE_SIZES.map((n) => (
            <DropdownMenuRadioItem key={n} value={String(n)}>
              {n}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** En-tête de colonne triable : `aria-sort` sur la cellule, bouton pour changer l'ordre. */
export function SortHeader({
  label,
  active,
  order,
  onSort,
  className,
}: {
  label: string;
  active: boolean;
  order: SortOrder;
  onSort: () => void;
  className?: string;
}) {
  const Icon = !active ? ArrowUpDown : order === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (order === "asc" ? "ascending" : "descending") : undefined}
      className={cn("px-3 py-2 font-medium", className)}
    >
      <button
        type="button"
        onClick={onSort}
        className="inline-flex items-center gap-1 rounded hover:text-foreground focus-ring"
      >
        {label}
        <Icon className={cn("h-3.5 w-3.5", !active && "opacity-50")} aria-hidden="true" />
        <span className="sr-only">
          {active ? (order === "asc" ? ", tri croissant" : ", tri décroissant") : ", trier"}
        </span>
      </button>
    </th>
  );
}

export function PlainHeader({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn("px-3 py-2 font-medium", className)}>
      {children}
    </th>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  noun,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  /** Nom des éléments, au singulier (« cours », « leçon »). */
  noun: [string, string?];
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <p aria-live="polite">{plural(total, noun[0], noun[1])}</p>
      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            aria-label="Page précédente"
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span>
            Page {page} sur {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
            aria-label="Page suivante"
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}

/** Case à cocher native : fiable au clavier et pour les lecteurs d'écran. */
export function RowCheckbox({
  label,
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = indeterminate;
      }}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 cursor-pointer rounded border-input accent-primary focus-ring disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

export const NATIVE_SELECT =
  "h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
