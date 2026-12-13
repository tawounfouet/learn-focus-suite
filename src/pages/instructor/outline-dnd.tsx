import type { CSSProperties, ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

// Glisser-déposer du programme (Studio, lot 3). Identifiants : `m:<clé>` pour un module,
// `l:<clé>` pour une leçon, `d:<clé du module>` pour la zone de dépôt d'un module vide.
// Les boutons Monter / Descendre et « Déplacer vers… » restent l'équivalent clavier explicite.

/** Élément triable : la poignée est rendue par l'appelant, à l'endroit voulu. */
export function SortableItem({
  id,
  className,
  children,
  handleLabel,
}: {
  id: string;
  className?: string;
  handleLabel: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="élément déplaçable"
      aria-label={handleLabel}
      data-drag-handle={id}
      className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground active:cursor-grabbing focus-ring"
    >
      <GripVertical className="h-4 w-4" aria-hidden="true" />
    </button>
  );
  return (
    <li ref={setNodeRef} style={style} className={cn(className, isDragging && "relative z-10 opacity-60")}>
      {children(handle)}
    </li>
  );
}

/** Zone de dépôt d'un module sans leçon. */
export function EmptyModuleDrop({ id, label }: { id: string; label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "m-3 rounded-md border-2 border-dashed border-border p-3 text-center text-xs text-muted-foreground",
        isOver && "border-primary bg-accent/50 text-foreground",
      )}
    >
      {label}
    </div>
  );
}
