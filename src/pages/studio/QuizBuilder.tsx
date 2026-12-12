import { useId } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { QuizQuestion } from "@/domain/types";
import { MAX_OPTIONS, MAX_QUESTIONS, MIN_OPTIONS, newQuestion } from "./quiz";
import { NBSP } from "@/lib/format";

/**
 * Constructeur de quiz : questions à choix unique, 2 à 6 réponses, bonne réponse, explication.
 * Correction côté serveur, seuil de réussite de 70 %.
 */
export function QuizBuilder({
  questions,
  onChange,
  errors,
}: {
  questions: QuizQuestion[];
  onChange: (questions: QuizQuestion[]) => void;
  errors: Record<string, string>;
}) {
  const update = (index: number, patch: Partial<QuizQuestion>) =>
    onChange(questions.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  const move = (from: number, to: number) => {
    const next = [...questions];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {questions.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Aucune question pour l'instant.
        </p>
      )}
      <ol className="space-y-4">
        {questions.map((q, i) => (
          <QuestionCard
            key={q.id}
            question={q}
            index={i}
            count={questions.length}
            error={errors[q.id]}
            onChange={(patch) => update(i, patch)}
            onMove={(to) => move(i, to)}
            onRemove={() => onChange(questions.filter((_, k) => k !== i))}
          />
        ))}
      </ol>
      <Button
        type="button"
        variant="outline"
        disabled={questions.length >= MAX_QUESTIONS}
        onClick={() => onChange([...questions, newQuestion()])}
      >
        <Plus aria-hidden="true" />
        Ajouter une question
      </Button>
      <p className="text-xs text-muted-foreground">
        Le quiz est réussi à partir de 70{NBSP}% de bonnes réponses ; {MAX_QUESTIONS} questions au plus.
      </p>
    </div>
  );
}

function QuestionCard({
  question,
  index,
  count,
  error,
  onChange,
  onMove,
  onRemove,
}: {
  question: QuizQuestion;
  index: number;
  count: number;
  error?: string;
  onChange: (patch: Partial<QuizQuestion>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const label = `question ${index + 1}`;
  const setOption = (k: number, value: string) =>
    onChange({ options: question.options.map((o, j) => (j === k ? value : o)) });
  const removeOption = (k: number) =>
    onChange({
      options: question.options.filter((_, j) => j !== k),
      answerIndex:
        question.answerIndex === k
          ? 0
          : question.answerIndex > k
            ? question.answerIndex - 1
            : question.answerIndex,
    });

  return (
    <li className="rounded-xl border border-border p-4">
      <fieldset aria-describedby={error ? `${id}-error` : undefined}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <legend className="font-medium text-foreground">Question {index + 1}</legend>
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={`Monter la ${label}`}
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
            >
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={`Descendre la ${label}`}
              disabled={index === count - 1}
              onClick={() => onMove(index + 1)}
            >
              <ArrowDown aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 hover:text-destructive-strong"
              aria-label={`Supprimer la ${label}`}
              onClick={onRemove}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="mb-3 text-sm text-destructive-strong">
            {error}
          </p>
        )}
        <Label htmlFor={`${id}-prompt`}>Énoncé de la {label}</Label>
        <Textarea
          id={`${id}-prompt`}
          className="mt-1.5"
          rows={2}
          maxLength={500}
          value={question.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
        />

        <fieldset className="mt-4">
          <legend className="text-sm font-medium text-foreground">Réponses (cochez la bonne)</legend>
          <ul className="mt-2 space-y-2">
            {question.options.map((option, k) => (
              <li key={k} className="flex items-center gap-2">
                <input
                  type="radio"
                  id={`${id}-correct-${k}`}
                  name={`${id}-correct`}
                  className="h-4 w-4 accent-primary"
                  checked={question.answerIndex === k}
                  onChange={() => onChange({ answerIndex: k })}
                />
                <Label htmlFor={`${id}-correct-${k}`} className="sr-only">
                  Réponse {k + 1} : bonne réponse
                </Label>
                <Label htmlFor={`${id}-option-${k}`} className="sr-only">
                  Texte de la réponse {k + 1} de la {label}
                </Label>
                <Input
                  id={`${id}-option-${k}`}
                  maxLength={200}
                  value={option}
                  placeholder={`Réponse ${k + 1}`}
                  onChange={(e) => setOption(k, e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  aria-label={`Retirer la réponse ${k + 1} de la ${label}`}
                  disabled={question.options.length <= MIN_OPTIONS}
                  onClick={() => removeOption(k)}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            disabled={question.options.length >= MAX_OPTIONS}
            onClick={() => onChange({ options: [...question.options, ""] })}
          >
            <Plus aria-hidden="true" />
            Ajouter une réponse<span className="sr-only"> à la {label}</span>
          </Button>
        </fieldset>

        <Label htmlFor={`${id}-explanation`} className="mt-4 block">
          Explication (affichée après la réponse)
        </Label>
        <Textarea
          id={`${id}-explanation`}
          className="mt-1.5"
          rows={2}
          maxLength={1000}
          value={question.explanation}
          onChange={(e) => onChange({ explanation: e.target.value })}
        />
      </fieldset>
    </li>
  );
}
