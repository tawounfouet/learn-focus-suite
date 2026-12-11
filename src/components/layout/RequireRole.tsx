import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/EmptyState";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { ROLE_LABELS } from "@/domain/labels";
import type { Role } from "@/domain/types";
import { useDemoSession } from "@/session/DemoSession";
import { useSwitchRole } from "./RoleSwitcher";

const AUDIENCE: Record<Role, string> = {
  learner: "aux apprenants",
  instructor: "aux formateurs",
  admin: "aux administrateurs",
};

/** Garde de démonstration : sur une page d'un autre rôle, explique et propose de changer de vue. */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const session = useDemoSession();
  const switchRole = useSwitchRole();
  const location = useLocation();
  const allowed = session.role === role;
  useDocumentTitle(allowed ? undefined : "Accès réservé");
  if (allowed) return <>{children}</>;
  return (
    <EmptyState
      icon={ShieldAlert}
      titleAs="h1"
      title="Accès réservé"
      description={
        session.mode === "demo"
          ? `Cette page est réservée ${AUDIENCE[role]}. Vous êtes actuellement en vue ${ROLE_LABELS[session.role].toLowerCase()}.`
          : `Cette page est réservée ${AUDIENCE[role]}. Votre compte a le rôle ${ROLE_LABELS[session.role].toLowerCase()}.`
      }
      action={
        session.mode === "demo" ? (
          <Button onClick={() => switchRole(role, location.pathname + location.search)}>
            Passer en vue {ROLE_LABELS[role].toLowerCase()} (démo)
          </Button>
        ) : undefined
      }
    />
  );
}
