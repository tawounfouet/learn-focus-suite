import { AlertTriangle, Clock, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage, NotAvailableError } from "@/lib/errors";
import { cn } from "@/lib/utils";

interface Props {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
}

export function ErrorState({
  error,
  onRetry,
  title = "Impossible de charger ces données",
  className,
}: Props) {
  // Fonction pas encore branchée sur l'API réelle : ce n'est pas une panne, inutile de réessayer.
  if (error instanceof NotAvailableError) {
    return (
      <div
        role="status"
        className={cn(
          "card-flat flex flex-col items-center justify-center px-4 py-10 text-center",
          className,
        )}
      >
        <div
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10"
          aria-hidden="true"
        >
          <Clock className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-base font-semibold text-foreground">Bientôt disponible</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{error.message}</p>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className={cn("card-flat flex flex-col items-center justify-center px-4 py-10 text-center", className)}
    >
      <div
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10"
        aria-hidden="true"
      >
        <AlertTriangle className="h-6 w-6 text-destructive-strong" />
      </div>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          Réessayer
        </Button>
      )}
    </div>
  );
}
