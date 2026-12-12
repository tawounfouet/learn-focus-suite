import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Menu, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDemoSession, ROLE_HOME } from "@/session/DemoSession";
import { NotificationsMenu } from "./NotificationsMenu";
import { UserMenu } from "./UserMenu";
import { usePalette } from "./CommandPalette";
import { Logo } from "./Logo";

export function Topbar({ onOpenNav }: { onOpenNav: () => void }) {
  const navigate = useNavigate();
  const palette = usePalette();
  const { role } = useDemoSession();
  const studio = role !== "learner";
  const [q, setQ] = useState("");
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = q.trim();
    navigate(value ? `/catalog?q=${encodeURIComponent(value)}` : "/catalog");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-card/95 px-3 backdrop-blur sm:px-6 print:hidden">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onOpenNav}
        aria-label="Ouvrir le menu de navigation"
      >
        <Menu aria-hidden="true" />
      </Button>
      <Link to={ROLE_HOME[role]} className="rounded-lg focus-ring md:hidden" aria-label="LearnHub, accueil">
        <Logo />
      </Link>

      {studio ? (
        // Studio : la recherche globale (cours, leçons, personnes) passe par la palette.
        <button
          type="button"
          onClick={palette.open}
          className="hidden h-10 max-w-xl flex-1 items-center gap-2 rounded-lg bg-secondary px-3 text-left text-sm text-muted-foreground hover:text-foreground focus-ring sm:flex"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="flex-1 truncate">Rechercher dans le Studio…</span>
          <kbd className="hidden rounded border border-border bg-card px-2 py-0.5 text-xs font-medium lg:inline">
            {isMac ? "⌘" : "Ctrl"} K
          </kbd>
        </button>
      ) : (
        <form role="search" onSubmit={submit} className="hidden max-w-xl flex-1 sm:block">
          <label htmlFor="global-search" className="sr-only">
            Rechercher un cours
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="global-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Rechercher un cours, un formateur…"
              className="h-10 w-full rounded-lg border border-transparent bg-secondary pl-9 pr-20 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
            <button
              type="button"
              onClick={palette.open}
              // Le raccourci est affiché en CSS : le nom accessible reste « Recherche rapide (Ctrl + K) ».
              data-shortcut={`${isMac ? "⌘" : "Ctrl"} K`}
              className="absolute right-1.5 top-1/2 hidden h-7 min-w-7 -translate-y-1/2 items-center rounded border border-border bg-card px-2 text-xs font-medium text-muted-foreground before:content-[attr(data-shortcut)] hover:text-foreground focus-ring lg:inline-flex"
              aria-label={`Recherche rapide (${isMac ? "Cmd" : "Ctrl"} + K)`}
            />
          </div>
        </form>
      )}

      <div className="ml-auto flex items-center gap-1">
        {studio && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="mr-1">
                <Plus aria-hidden="true" />
                <span className="hidden sm:inline">Nouveau</span>
                <span className="sr-only sm:hidden">Nouveau</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link to="/studio/courses/new">Cours</Link>
              </DropdownMenuItem>
              {role === "admin" && (
                <DropdownMenuItem asChild>
                  <Link to="/studio/users?new=1">Utilisateur</Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="sm:hidden"
          onClick={palette.open}
          aria-label="Rechercher"
        >
          <Search aria-hidden="true" />
        </Button>
        <NotificationsMenu />
        <UserMenu />
      </div>
    </header>
  );
}
