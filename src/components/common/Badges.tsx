import { CalendarClock, CheckCircle2, Clock, FileEdit, Archive } from "lucide-react";
import type { CourseLevel, CourseStatus, UserStatus } from "@/domain/types";
import { COURSE_STATUS_LABELS, LEVEL_LABELS, USER_STATUS_LABELS } from "@/domain/labels";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground",
  primary: "bg-accent text-accent-foreground",
  success: "bg-success/15 text-success-strong",
  warning: "bg-warning/15 text-warning-strong",
  danger: "bg-destructive/10 text-destructive-strong",
};

export function Pill({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const LEVEL_TONES: Record<CourseLevel, Tone> = {
  beginner: "success",
  intermediate: "warning",
  advanced: "danger",
};

export function LevelBadge({ level }: { level: CourseLevel }) {
  return <Pill tone={LEVEL_TONES[level]}>{LEVEL_LABELS[level]}</Pill>;
}

const STATUS_META: Record<CourseStatus, { tone: Tone; icon: typeof Clock }> = {
  published: { tone: "success", icon: CheckCircle2 },
  review: { tone: "warning", icon: Clock },
  scheduled: { tone: "primary", icon: CalendarClock },
  draft: { tone: "neutral", icon: FileEdit },
  archived: { tone: "neutral", icon: Archive },
};

export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  const { tone, icon: Icon } = STATUS_META[status];
  return (
    <Pill tone={tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {COURSE_STATUS_LABELS[status]}
    </Pill>
  );
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return <Pill tone={status === "active" ? "success" : "danger"}>{USER_STATUS_LABELS[status]}</Pill>;
}
