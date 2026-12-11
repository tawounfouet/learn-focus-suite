import { useNavigate } from "react-router";
import { ChevronsUpDown, Repeat } from "lucide-react";
import { ROLE_LABELS } from "@/domain/labels";
import type { Role } from "@/domain/types";
import { ROLE_HOME, useDemoSession } from "@/session/DemoSession";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const ROLES: Role[] = ["learner", "instructor", "admin"];
const SHORT: Record<Role, string> = { learner: "Apprenant", instructor: "Formateur", admin: "Admin" };

export function useSwitchRole() {
  const { setRole } = useDemoSession();
  const navigate = useNavigate();
  /** Change de vue puis navigue vers l'accueil du rôle (ou vers `to`). */
  return (role: Role, to: string = ROLE_HOME[role]) => {
    setRole(role);
    navigate(to);
  };
}

/** Sélecteur de vue de démonstration, sur une seule ligne : ouvre un menu des trois rôles. */
export function RoleSwitcher({
  collapsed = false,
  onSwitched,
}: {
  collapsed?: boolean;
  onSwitched?: () => void;
}) {
  const { role } = useDemoSession();
  const switchRole = useSwitchRole();
  const choose = (r: Role) => {
    if (r !== role) switchRole(r);
    onSwitched?.();
  };
  const label = `Changer de vue (démo), vue actuelle : ${ROLE_LABELS[role].toLowerCase()}`;

  const trigger = (
    <DropdownMenuTrigger
      // Déplié, le nom accessible reprend le texte visible (« Vue : … ») suivi de l'action.
      aria-label={collapsed ? label : undefined}
      className={cn(
        "flex items-center rounded-lg border border-dashed border-sidebar-border text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent",
        collapsed ? "mx-auto h-10 w-10 justify-center" : "h-10 w-full gap-2.5 px-3",
      )}
    >
      <Repeat className="h-4 w-4 shrink-0" aria-hidden="true" />
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate text-left">
            <span className="text-muted-foreground">Vue : </span>
            <span className="font-medium text-foreground">{SHORT[role]}</span>
          </span>
          <span className="sr-only"> — {ROLE_LABELS[role].toLowerCase()}, changer de vue (démo)</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </>
      )}
    </DropdownMenuTrigger>
  );

  return (
    <DropdownMenu>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            Changer de vue (démo)
          </TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent
        side={collapsed ? "right" : "top"}
        align={collapsed ? "end" : "start"}
        sideOffset={8}
        className="w-56"
      >
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          Vue de démonstration
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={role} onValueChange={(v) => choose(v as Role)}>
          {ROLES.map((r) => (
            <DropdownMenuRadioItem key={r} value={r}>
              {ROLE_LABELS[r]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
