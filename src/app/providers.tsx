import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { DemoSessionProvider } from "@/session/DemoSession";
import { NotFoundError, ValidationError } from "@/data/api";
import type { Role } from "@/domain/types";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Une ressource introuvable ne réapparaîtra pas : inutile de réessayer.
        retry: (count, error) =>
          !(error instanceof NotFoundError || error instanceof ValidationError) && count < 1,
      },
    },
  });
}

export function AppProviders({
  children,
  queryClient,
  initialRole,
}: {
  children: ReactNode;
  queryClient: QueryClient;
  initialRole?: Role;
}) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="learnhub-demo:theme"
    >
      <QueryClientProvider client={queryClient}>
        <DemoSessionProvider initialRole={initialRole}>
          <TooltipProvider delayDuration={300}>
            {children}
            <Toaster richColors closeButton position="bottom-right" />
          </TooltipProvider>
        </DemoSessionProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
