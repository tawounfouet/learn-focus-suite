import { NavLink } from "react-router";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { NavItem } from "./nav-config";

interface Props {
  items: NavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
  badges?: Record<string, number>;
}

export function NavList({ items, collapsed = false, onNavigate, badges = {} }: Props) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const badge = badges[item.to];
        const link = (
          <NavLink
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            aria-label={collapsed ? (badge ? `${item.label} (${badge})` : item.label) : undefined}
            className={({ isActive }) =>
              cn("nav-item focus-ring", isActive && "nav-item-active", collapsed && "justify-center px-0")
            }
          >
            <span className="relative">
              <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {collapsed && badge ? (
                <span
                  className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-sidebar"
                  aria-hidden="true"
                />
              ) : null}
            </span>
            {!collapsed && <span className="truncate">{item.label}</span>}
            {!collapsed && badge ? (
              <span className="ml-auto rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">
                {badge}
                <span className="sr-only"> en attente</span>
              </span>
            ) : null}
          </NavLink>
        );
        return (
          <li key={item.to}>
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            )}
          </li>
        );
      })}
    </ul>
  );
}
