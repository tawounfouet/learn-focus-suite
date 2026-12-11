import { Info, X } from "lucide-react";
import { useLocalStorage } from "@/hooks/use-local-storage";

export function DemoBanner() {
  const [dismissed, setDismissed] = useLocalStorage("learnhub-demo:banner-dismissed", false);
  if (dismissed) return null;
  return (
    <div className="flex items-start gap-3 border-b border-border bg-accent/60 px-4 py-2 text-sm text-accent-foreground sm:items-center print:hidden">
      <Info className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" aria-hidden="true" />
      <p className="flex-1">
        <strong className="font-semibold">Mode démonstration</strong> — les données sont fictives et
        enregistrées uniquement dans ce navigateur.
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Masquer le bandeau de démonstration"
        className="rounded p-1 hover:bg-accent focus-ring"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
