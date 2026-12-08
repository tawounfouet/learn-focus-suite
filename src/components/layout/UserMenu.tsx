import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { HelpCircle, LogOut, Monitor, Moon, Settings, Sun, User as UserIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCurrentUser } from "@/hooks/queries";
import { useDemoSession } from "@/session/DemoSession";
import { fullName } from "@/domain/selectors";
import { ROLE_LABELS } from "@/domain/labels";
import type { Role } from "@/domain/types";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useSwitchRole } from "./RoleSwitcher";
import { ResetDemoDialog } from "./ResetDemoDialog";
import { useOptionalLiveAuth } from "@/session/LiveSession";
import { errorMessage } from "@/lib/errors";

export function UserMenu() {
  const user = useCurrentUser();
  const { role, mode } = useDemoSession();
  const live = useOptionalLiveAuth();
  const switchRole = useSwitchRole();
  const { theme, setTheme } = useTheme();
  const [confirmReset, setConfirmReset] = useState(false);
  if (!user.data) return <div className="h-9 w-9 rounded-full bg-muted" aria-hidden="true" />;
  const u = user.data;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="rounded-full focus-ring"
          aria-label={`Menu du compte de ${fullName(u)}`}
        >
          <UserAvatar user={u} size="sm" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="font-normal">
            <span className="block font-medium text-foreground">{fullName(u)}</span>
            <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/profile">
              <UserIcon className="mr-2 h-4 w-4" aria-hidden="true" />
              Mon profil
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings className="mr-2 h-4 w-4" aria-hidden="true" />
              Paramètres
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/help">
              <HelpCircle className="mr-2 h-4 w-4" aria-hidden="true" />
              Aide
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {mode === "demo" && (
            <>
              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                Vue de démonstration
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup value={role} onValueChange={(v) => v !== role && switchRole(v as Role)}>
                {(["learner", "instructor", "admin"] as Role[]).map((r) => (
                  <DropdownMenuRadioItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Thème</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
            <DropdownMenuRadioItem value="light">
              <Sun className="mr-2 h-4 w-4" aria-hidden="true" />
              Clair
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <Moon className="mr-2 h-4 w-4" aria-hidden="true" />
              Sombre
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <Monitor className="mr-2 h-4 w-4" aria-hidden="true" />
              Système
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              if (!live) return setConfirmReset(true);
              // La garde de session renvoie vers /login une fois la session effacée.
              live.signOut().catch((error: unknown) => toast.error(errorMessage(error)));
            }}
          >
            <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
            Se déconnecter
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ResetDemoDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Se déconnecter de la démo ?"
      />
    </>
  );
}
