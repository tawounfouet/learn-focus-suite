import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Role } from "@/domain/types";

// Session de démonstration : pas d'authentification réelle, un compte fictif par rôle.
// Le rôle est choisi explicitement et persisté ; il ne dépend plus de l'URL.

const ROLE_KEY = "learnhub-demo:role";

export const DEMO_ACCOUNTS: Record<Role, string> = {
  learner: "u-marie",
  instructor: "u-jean",
  admin: "u-camille",
};

export const ROLE_HOME: Record<Role, string> = {
  learner: "/",
  instructor: "/instructor",
  admin: "/admin",
};

export interface DemoSessionValue {
  /** `demo` : rôle choisi librement (maquette) ; `live` : rôle du compte connecté (API réelle). */
  mode: "demo" | "live";
  role: Role;
  userId: string;
  setRole: (role: Role) => void;
  /** API réelle sans compte : seules les leçons publiques sont ouvertes (aperçu). */
  visitor?: boolean;
}

export const DemoSessionContext = createContext<DemoSessionValue | null>(null);

function readRole(): Role {
  try {
    const value = localStorage.getItem(ROLE_KEY);
    if (value === "learner" || value === "instructor" || value === "admin") return value;
  } catch {
    // ignoré
  }
  return "learner";
}

export function DemoSessionProvider({ children, initialRole }: { children: ReactNode; initialRole?: Role }) {
  const [role, setRoleState] = useState<Role>(() => initialRole ?? readRole());

  const setRole = useCallback((next: Role) => {
    setRoleState(next);
    try {
      localStorage.setItem(ROLE_KEY, next);
    } catch {
      // ignoré
    }
  }, []);

  const value = useMemo(
    () => ({ mode: "demo" as const, role, userId: DEMO_ACCOUNTS[role], setRole }),
    [role, setRole],
  );
  return <DemoSessionContext.Provider value={value}>{children}</DemoSessionContext.Provider>;
}

export function useDemoSession(): DemoSessionValue {
  const ctx = useContext(DemoSessionContext);
  if (!ctx) throw new Error("useDemoSession doit être utilisé dans <DemoSessionProvider>.");
  return ctx;
}

export function clearDemoRole() {
  try {
    localStorage.removeItem(ROLE_KEY);
  } catch {
    // ignoré
  }
}
