import { cn } from "@/lib/utils";

interface Props {
  value: number;
  label: string;
  size?: "sm" | "md" | "lg";
  tone?: "primary" | "success";
  className?: string;
}

/** Barre de progression accessible (role="progressbar"). `value` est en % (0 à 100). */
export function ProgressBar({ value, label, size = "md", tone = "primary", className }: Props) {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn(
        "w-full overflow-hidden rounded-full bg-secondary",
        size === "sm" && "h-1.5",
        size === "md" && "h-2",
        size === "lg" && "h-3",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
          tone === "primary" ? "bg-primary" : "bg-success",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
