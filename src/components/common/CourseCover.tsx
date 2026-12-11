import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";
import { ImageWithFallback } from "./ImageWithFallback";
import { assetUrl } from "@/lib/asset";

interface Props {
  src: string;
  title: string;
  className?: string;
  /** Vrai si le titre du cours est affiché juste à côté (image décorative). */
  decorative?: boolean;
  /** Image visible dès l'arrivée sur la page : chargée immédiatement et en priorité. */
  priority?: boolean;
}

export function CourseCover({ src, title, className, decorative = true, priority = false }: Props) {
  return (
    <ImageWithFallback
      src={assetUrl(src)}
      alt={decorative ? "" : `Illustration du cours ${title}`}
      className={cn("object-cover", className)}
      width={800}
      height={450}
      {...(priority ? { loading: "eager" as const, fetchPriority: "high" as const } : {})}
      fallback={
        <div
          aria-hidden="true"
          className={cn(
            "flex items-center justify-center bg-gradient-to-br from-primary/80 to-primary/40",
            className,
          )}
        >
          <GraduationCap className="h-10 w-10 text-primary-foreground/90" />
        </div>
      }
    />
  );
}
