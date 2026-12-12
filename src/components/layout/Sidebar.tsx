import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useModerationCourses } from "@/hooks/queries";
import { useDemoSession, ROLE_HOME } from "@/session/DemoSession";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV_GROUPS_BY_ROLE, SECONDARY_NAV } from "./nav-config";
import { NavList } from "./NavList";
import { RoleSwitcher } from "./RoleSwitcher";
import { isLiveApi } from "@/lib/runtime";
import { Logo } from "./Logo";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const SIDEBAR_SHORTCUT = isMac ? "⌘ B" : "Ctrl B";

export function usePendingReviewBadge(): Record<string, number> {
  const { role } = useDemoSession();
  const moderation = useModerationCourses();
  if (role !== "admin" || !moderation.data) return {};
  const pending = moderation.data.filter((c) => c.course.status === "review").length;
  return pending ? { "/studio/moderation": pending } : {};
}

/**
 * Contenu de navigation partagé entre la barre latérale et le tiroir mobile.
 * Priorité à la navigation : une seule liste (liens du rôle, puis Paramètres et Aide),
 * et un pied réduit au sélecteur de vue. Le profil est accessible par l'avatar du bandeau.
 */
export function SidebarContent({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { role } = useDemoSession();
  const badges = usePendingReviewBadge();
  return (
    <>
      <nav
        aria-label="Navigation principale"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-3",
          // Replié : pas de barre de défilement visible, elle décentrerait les icônes.
          collapsed
            ? "px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            : "px-3 [scrollbar-width:thin]",
        )}
      >
        {NAV_GROUPS_BY_ROLE[role].map((group, i) => (
          <div key={group.label} className={cn(i > 0 && "mt-4")}>
            {collapsed ? (
              i > 0 && <div className="mx-auto mb-3 h-px w-8 bg-sidebar-border" aria-hidden="true" />
            ) : (
              <p className="mb-1.5 px-3 text-xs font-medium text-muted-foreground">{group.label}</p>
            )}
            <NavList items={group.items} collapsed={collapsed} onNavigate={onNavigate} badges={badges} />
          </div>
        ))}
        <div
          className={cn("my-3 h-px bg-sidebar-border", collapsed ? "mx-auto w-8" : "mx-3")}
          aria-hidden="true"
        />
        <NavList items={SECONDARY_NAV} collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
      <div className={cn("shrink-0 border-t border-sidebar-border py-3", collapsed ? "px-2" : "px-3")}>
        {!isLiveApi && <RoleSwitcher collapsed={collapsed} onSwitched={onNavigate} />}
      </div>
    </>
  );
}

interface Props {
  collapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ collapsed, onToggle }: Props) {
  const { role } = useDemoSession();
  const toggleLabel = `${collapsed ? "Déplier" : "Réduire"} la barre latérale (${SIDEBAR_SHORTCUT})`;

  return (
    <aside
      id="app-sidebar"
      aria-label="Barre latérale"
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex print:hidden",
        collapsed ? "w-[72px]" : "w-56",
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-sidebar-border",
          collapsed ? "justify-center" : "px-4",
        )}
      >
        <Link to={ROLE_HOME[role]} className="rounded-lg focus-ring" aria-label="LearnHub, accueil">
          <Logo compact={collapsed} />
        </Link>
      </div>

      {/* Pastille de repli posée sur le bord : ne consomme aucune hauteur. */}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            className="absolute -right-3 top-[52px] z-50 flex h-6 w-6 items-center justify-center rounded-full border border-sidebar-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {toggleLabel}
        </TooltipContent>
      </Tooltip>

      <SidebarContent collapsed={collapsed} />
    </aside>
  );
}
