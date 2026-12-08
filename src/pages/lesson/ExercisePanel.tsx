import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLocalStorage } from "@/hooks/use-local-storage";

interface Props {
  lessonId: string;
  onSubmitted: () => void;
  disabled?: boolean;
}

const MIN_LENGTH = 20;

/** Zone de réponse d'un exercice : la réponse est conservée dans le navigateur. */
export function ExercisePanel({ lessonId, onSubmitted, disabled = false }: Props) {
  const [saved, setSaved] = useLocalStorage<string>(`learnhub-demo:exercise:${lessonId}`, "");
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (draft.trim().length < MIN_LENGTH) {
      setError(`Développez votre réponse (au moins ${MIN_LENGTH} caractères).`);
      return;
    }
    setError(null);
    setSaved(draft.trim());
    if (!disabled) onSubmitted();
  };

  return (
    <div className="space-y-3 rounded-xl border border-border p-5">
      <Label htmlFor={`answer-${lessonId}`} className="text-base font-semibold">
        Votre réponse
      </Label>
      <Textarea
        id={`answer-${lessonId}`}
        rows={8}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Décrivez votre démarche, collez votre code ou vos résultats…"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `answer-${lessonId}-error` : undefined}
        disabled={disabled}
      />
      {error && (
        <p id={`answer-${lessonId}-error`} className="text-sm text-destructive-strong">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={submit} disabled={disabled || draft.trim() === saved}>
          {saved ? "Mettre à jour ma réponse" : "Soumettre ma réponse"}
        </Button>
        {saved && draft.trim() === saved && (
          <p className="flex items-center gap-1 text-sm text-success-strong">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Réponse enregistrée
          </p>
        )}
        {disabled && (
          <p className="text-sm text-muted-foreground">Inscrivez-vous au cours pour soumettre une réponse.</p>
        )}
      </div>
    </div>
  );
}
