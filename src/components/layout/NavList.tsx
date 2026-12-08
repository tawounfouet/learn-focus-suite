import { Link, useMatch, useResolvedPath } from "react-router";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { NavItem } from "./nav-config";

interface ItemProps {
  item: NavItem;
  collapsed: boolean;
  badge?: number;
  onNavigate?: () => void;
}

// L'état actif est calculé ici, et la classe passée sous forme de chaîne : un `className` fonction
// (comme celui de NavLink) serait converti en texte par le Slot de Radix (infobulle en mode replié).
function NavItemLink({ item, collapsed, badge, onNavigate }: ItemProps) {
  const resolved = useResolvedPath(item.to);
  const active = Boolean(useMatch({ path: resolved.pathname, end: item.end ?? false }));
  const label = badge ? `${item.label} (${badge} en attente)` : item.label;

  const link = (
    <Link
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "group/nav relative flex items-center rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        collapsed ? "mx-auto h-10 w-10 justify-center" : "h-9 gap-3 px-3",
        active
          ? "bg-sidebar-accent text-sidebar-primary"
          : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
      )}
    >
      {active && !collapsed && (
        <span
          className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-sidebar-primary"
          aria-hidden="true"
        />
      )}
      <span className="relative flex shrink-0">
        <item.icon className="h-5 w-5" aria-hidden="true" />
        {collapsed && badge ? (
          <span
            className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-sidebar"
            aria-hidden="true"
          />
        ) : null}
      </span>
      {!collapsed && <span className={cn("truncate", active && "font-semibold")}>{item.label}</span>}
      {!collapsed && badge ? (
        <span
          className="ml-auto rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground"
          aria-hidden="true"
        >
          {badge}
        </span>
      ) : null}
      {!collapsed && badge ? <span className="sr-only"> ({badge} en attente)</span> : null}
    </Link>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

interface Props {
  items: NavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
  badges?: Record<string, number>;
}

export function NavList({ items, collapsed = false, onNavigate, badges = {} }: Props) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <li key={item.to}>
          <NavItemLink item={item} collapsed={collapsed} badge={badges[item.to]} onNavigate={onNavigate} />
        </li>
      ))}
    </ul>
  );
}
