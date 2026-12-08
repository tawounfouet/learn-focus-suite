import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { ImageWithFallback } from "./ImageWithFallback";

interface Props {
  user: { firstName: string; lastName: string; avatarDataUrl?: string };
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  /** Avatar décoratif (le nom est affiché à côté) : masqué aux lecteurs d'écran. */
  decorative?: boolean;
}

const SIZES = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  xl: "h-28 w-28 text-3xl",
};

// Teinte stable dérivée du nom : chaque personne garde sa couleur.
const HUES = [213, 262, 330, 24, 142, 190, 280, 12];
function hueFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

export function UserAvatar({ user, size = "md", className, decorative = true }: Props) {
  const name = `${user.firstName} ${user.lastName}`;
  const hue = hueFor(name);
  // Les initiales sont dessinées en CSS (attr) : décoratives, elles ne polluent pas le nom accessible des boutons.
  const fallback = (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      data-initials={initials(user.firstName, user.lastName)}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold before:content-[attr(data-initials)]",
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: `hsl(${hue} 70% 92%)`, color: `hsl(${hue} 60% 28%)` }}
    />
  );
  return (
    <ImageWithFallback
      src={user.avatarDataUrl}
      alt={decorative ? "" : name}
      fallback={fallback}
      className={cn("shrink-0 rounded-full object-cover", SIZES[size], className)}
    />
  );
}
