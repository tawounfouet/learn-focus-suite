import { useNavigate } from "react-router";
import { ROLE_LABELS } from "@/domain/labels";
import type { Role } from "@/domain/types";
import { ROLE_HOME, useDemoSession } from "@/session/DemoSession";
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

export function RoleSwitcher({ onSwitched }: { onSwitched?: () => void }) {
  const { role } = useDemoSession();
  const switchRole = useSwitchRole();
  return (
    <div className="rounded-lg border border-border bg-accent/40 p-3">
      <p id="role-switcher-label" className="mb-2 text-xs font-medium text-muted-foreground">
        Démo : changer de vue
      </p>
      <div role="group" aria-labelledby="role-switcher-label" className="grid grid-cols-3 gap-1">
        {ROLES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={role === r}
            title={ROLE_LABELS[r]}
            onClick={() => {
              if (r !== role) switchRole(r);
              onSwitched?.();
            }}
            className={cn(
              "rounded-md px-1 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              role === r ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary",
            )}
          >
            {SHORT[r]}
          </button>
        ))}
      </div>
    </div>
  );
}
