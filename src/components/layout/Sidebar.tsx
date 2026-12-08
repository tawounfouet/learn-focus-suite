import { Link } from "react-router";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { useCurrentUser, useModerationCourses } from "@/hooks/queries";
import { useDemoSession, ROLE_HOME } from "@/session/DemoSession";
import { ROLE_LABELS } from "@/domain/labels";
import { fullName } from "@/domain/selectors";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV_BY_ROLE, SECONDARY_NAV } from "./nav-config";
import { NavList } from "./NavList";
import { RoleSwitcher } from "./RoleSwitcher";
import { Logo } from "./Logo";

export function usePendingReviewBadge(): Record<string, number> {
  const { role } = useDemoSession();
  const moderation = useModerationCourses();
  if (role !== "admin" || !moderation.data) return {};
  const pending = moderation.data.filter((c) => c.course.status === "review").length;
  return pending ? { "/admin/courses": pending } : {};
}

/** Contenu de navigation partagé entre la barre latérale et le tiroir mobile. */
export function SidebarContent({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { role } = useDemoSession();
  const user = useCurrentUser();
  const badges = usePendingReviewBadge();
  return (
    <>
      <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto p-3">
        <NavList items={NAV_BY_ROLE[role]} collapsed={collapsed} onNavigate={onNavigate} badges={badges} />
      </nav>
      {!collapsed && (
        <div className="px-3 pb-3">
          <RoleSwitcher onSwitched={onNavigate} />
        </div>
      )}
      <nav aria-label="Navigation secondaire" className="border-t border-sidebar-border p-3">
        <NavList items={SECONDARY_NAV} collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
      {user.data && (
        <div className="border-t border-sidebar-border p-3">
          <Link
            to="/profile"
            onClick={onNavigate}
            aria-label={collapsed ? `Mon profil : ${fullName(user.data)}` : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg p-2 hover:bg-sidebar-accent focus-ring",
              collapsed && "justify-center p-1",
            )}
          >
            <UserAvatar user={user.data} size="sm" />
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">
                  {fullName(user.data)}
                </span>
                <span className="block truncate text-xs text-muted-foreground">{ROLE_LABELS[role]}</span>
              </span>
            )}
          </Link>
        </div>
      )}
    </>
  );
}

interface Props {
  collapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ collapsed, onToggle }: Props) {
  const { role } = useDemoSession();
  const toggleLabel = collapsed ? "Déplier la barre latérale" : "Réduire la barre latérale";
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 motion-reduce:transition-none md:flex print:hidden",
        collapsed ? "w-[72px]" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex h-16 items-center border-b border-sidebar-border px-4",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        <Link to={ROLE_HOME[role]} className="rounded-lg focus-ring" aria-label="LearnHub, accueil">
          <Logo compact={collapsed} />
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            className="rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent focus-ring"
          >
            <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {collapsed && (
        <div className="flex justify-center border-b border-sidebar-border py-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggle}
                aria-label={toggleLabel}
                aria-expanded={!collapsed}
                className="rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent focus-ring"
              >
                <ChevronsRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{toggleLabel}</TooltipContent>
          </Tooltip>
        </div>
      )}
      <SidebarContent collapsed={collapsed} />
    </aside>
  );
}
