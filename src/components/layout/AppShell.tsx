import { Suspense, useEffect, useRef, useState } from "react";
import { Outlet, ScrollRestoration, useLocation } from "react-router";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PageSkeleton } from "@/components/common/Skeletons";
import { BREAKPOINTS, useMediaQuery } from "@/hooks/use-media-query";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { cn } from "@/lib/utils";
import { Sidebar, SidebarContent } from "./Sidebar";
import { Topbar } from "./Topbar";
import { DemoBanner } from "./DemoBanner";
import { EmailVerificationBanner } from "./EmailVerificationBanner";
import { isLiveApi } from "@/lib/runtime";
import { CommandPaletteProvider } from "./CommandPalette";
import { Logo } from "./Logo";

/** Déplace le focus sur le contenu principal après chaque changement de page (lecteurs d'écran, clavier). */
export function useFocusMainOnNavigate() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [pathname]);
}

export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only z-[100] rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
    >
      Aller au contenu
    </a>
  );
}

export function AppShell() {
  const isXl = useMediaQuery(BREAKPOINTS.xl);
  // Préférence explicite de l'utilisateur ; à défaut, réduite entre 768 et 1279 px.
  const [collapsedPref, setCollapsedPref] = useLocalStorage<boolean | null>(
    "learnhub-demo:sidebar-collapsed",
    null,
  );
  const collapsed = collapsedPref ?? !isXl;
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  useFocusMainOnNavigate();

  useEffect(() => setMobileOpen(false), [pathname]);

  // Raccourci Ctrl/⌘ + B : replier ou déplier la barre latérale (hors champs de saisie).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "b" || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      setCollapsedPref(!collapsed);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed, setCollapsedPref]);

  return (
    <CommandPaletteProvider>
      <div className="min-h-screen bg-background">
        <SkipLink />
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsedPref(!collapsed)} />
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="flex w-64 max-w-[85vw] flex-col bg-sidebar p-0">
            <SheetHeader className="flex h-16 justify-center border-b border-sidebar-border px-4 text-left">
              <SheetTitle>
                <Logo />
              </SheetTitle>
              <SheetDescription className="sr-only">Menu de navigation</SheetDescription>
            </SheetHeader>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <div
          className={cn(
            "flex min-h-screen flex-col transition-[padding] duration-200 motion-reduce:transition-none print:pl-0",
            collapsed ? "md:pl-[72px]" : "md:pl-56",
          )}
        >
          {isLiveApi ? <EmailVerificationBanner /> : <DemoBanner />}
          <Topbar onOpenNav={() => setMobileOpen(true)} />
          <main
            id="main"
            tabIndex={-1}
            className="flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8 print:p-0"
          >
            <div className="mx-auto w-full max-w-7xl">
              <Suspense fallback={<PageSkeleton />}>
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>
      </div>
      <ScrollRestoration />
    </CommandPaletteProvider>
  );
}
