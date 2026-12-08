import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  /** Niveau du titre : `h1` quand l'état vide occupe toute la page. */
  titleAs?: "h1" | "h2" | "h3";
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  titleAs: Title = "h2",
}: Props) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-4 py-12 text-center", className)}>
      <div
        className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent"
        aria-hidden="true"
      >
        <Icon className="h-7 w-7 text-primary" />
      </div>
      <Title className="text-lg font-semibold text-foreground">{title}</Title>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
