import { FileText, HelpCircle, PenLine, PlayCircle } from "lucide-react";
import type { LessonType } from "@/domain/types";

export const LESSON_ICONS: Record<LessonType, typeof PlayCircle> = {
  video: PlayCircle,
  reading: FileText,
  quiz: HelpCircle,
  exercise: PenLine,
};
