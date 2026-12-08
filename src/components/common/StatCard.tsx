import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";

interface Props {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  /** Variation en % par rapport à la période précédente ; `null` = non calculable. */
  trend?: number | null;
  trendLabel?: string;
  tone?: "default" | "primary" | "success" | "warning";
  className?: string;
}

const TONES = {
  default: "bg-secondary text-muted-foreground",
  primary: "bg-accent text-primary",
  success: "bg-success/15 text-success-strong",
  warning: "bg-warning/15 text-warning-strong",
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendLabel = "vs mois dernier",
  tone = "default",
  className,
}: Props) {
  return (
    <div className={cn("stat-card", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="mt-1 text-2xl font-bold text-foreground sm:text-3xl">{value}</p>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          {trend !== undefined && trend !== null && (
            <p className="mt-2 flex items-center gap-1 text-xs">
              <span
                className={cn(
                  "font-semibold",
                  trend >= 0 ? "text-success-strong" : "text-destructive-strong",
                )}
              >
                {trend > 0 ? "+" : trend < 0 ? "−" : ""}
                {formatPercent(Math.abs(trend))}
              </span>
              <span className="text-muted-foreground">{trendLabel}</span>
            </p>
          )}
        </div>
        <div
          className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", TONES[tone])}
          aria-hidden="true"
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
