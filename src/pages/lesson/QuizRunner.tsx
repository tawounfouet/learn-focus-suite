import { useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { gradeLocally } from "@/domain/quiz";
import type { QuizAnswer, QuizAttemptResult, QuizQuestion } from "@/domain/types";
import { errorMessage } from "@/lib/errors";
import { NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";

export const PASS_THRESHOLD = 70;

interface Props {
  questions: QuizQuestion[];
  /** Appelé quand le score atteint le seuil de réussite. */
  onPass: () => void;
  alreadyPassed: boolean;
  disabled?: boolean;
  /** Correction des réponses : côté serveur avec l'API réelle. Par défaut, locale. */
  grade?: (answers: QuizAnswer[]) => Promise<QuizAttemptResult>;
}

export function QuizRunner({ questions, onPass, alreadyPassed, disabled = false, grade }: Props) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);

  const submitted = result !== null;
  const byQuestion = new Map(result?.results.map((r) => [r.questionId, r]));
  const correct = result?.score ?? 0;
  const score = result && result.total ? Math.round((result.score / result.total) * 100) : 0;
  const passed = score >= PASS_THRESHOLD;
  const unanswered = questions.filter((q) => answers[q.id] === undefined).length;

  const submit = async () => {
    if (unanswered > 0) {
      setShowMissing(true);
      return;
    }
    const list = Object.entries(answers).map(([questionId, optionIndex]) => ({ questionId, optionIndex }));
    setPending(true);
    setError(null);
    try {
      const graded = grade ? await grade(list) : gradeLocally(questions, list);
      setResult(graded);
      const ok = graded.total > 0 && (graded.score / graded.total) * 100 >= PASS_THRESHOLD;
      if (ok && !alreadyPassed && !disabled) onPass();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  };

  const reset = () => {
    setAnswers({});
    setResult(null);
    setError(null);
    setShowMissing(false);
  };

  return (
    <div className="space-y-6">
      {alreadyPassed && !submitted && (
        <p className="rounded-lg bg-success/10 p-3 text-sm text-success-strong">
          Vous avez déjà validé ce quiz. Vous pouvez le refaire pour réviser.
        </p>
      )}
      <ol className="space-y-6">
        {questions.map((q, qi) => {
          const chosen = answers[q.id];
          const verdict = byQuestion.get(q.id);
          const isRight = verdict?.correct ?? false;
          const missing = showMissing && chosen === undefined;
          return (
            <li
              key={q.id}
              className={cn("rounded-xl border p-5", missing ? "border-destructive" : "border-border")}
            >
              <fieldset disabled={submitted}>
                <legend id={`${q.id}-legend`} className="mb-4 font-medium text-foreground">
                  <span className="text-muted-foreground">
                    Question {qi + 1}
                    {NBSP}/{NBSP}
                    {questions.length}.{" "}
                  </span>
                  {q.prompt}
                </legend>
                <RadioGroup
                  aria-labelledby={`${q.id}-legend`}
                  value={chosen === undefined ? "" : String(chosen)}
                  onValueChange={(v) => setAnswers((a) => ({ ...a, [q.id]: Number(v) }))}
                  className="space-y-2"
                >
                  {q.options.map((opt, oi) => {
                    const id = `${q.id}-o${oi}`;
                    const showRight = submitted && oi === verdict?.answerIndex;
                    const showWrong = submitted && oi === chosen && !isRight;
                    return (
                      <div
                        key={id}
                        className={cn(
                          "flex items-center gap-3 rounded-lg border p-3 transition-colors",
                          showRight
                            ? "border-success bg-success/10"
                            : showWrong
                              ? "border-destructive bg-destructive/10"
                              : "border-border hover:bg-secondary/60",
                        )}
                      >
                        <RadioGroupItem id={id} value={String(oi)} />
                        <Label htmlFor={id} className="flex-1 cursor-pointer font-normal leading-snug">
                          {opt}
                        </Label>
                        {showRight && (
                          <CheckCircle2 className="h-4 w-4 text-success-strong" aria-label="Bonne réponse" />
                        )}
                        {showWrong && (
                          <XCircle
                            className="h-4 w-4 text-destructive-strong"
                            aria-label="Votre réponse, incorrecte"
                          />
                        )}
                      </div>
                    );
                  })}
                </RadioGroup>
                {missing && <p className="mt-2 text-sm text-destructive-strong">Choisissez une réponse.</p>}
                {submitted && verdict?.explanation && (
                  <p className="mt-3 text-sm text-muted-foreground">{verdict.explanation}</p>
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>

      <div aria-live="polite">
        {submitted ? (
          <div
            className={cn(
              "flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center",
              passed ? "bg-success/10" : "bg-warning/10",
            )}
          >
            <div className="flex-1">
              <p className="text-lg font-semibold text-foreground">
                Score : {correct}
                {NBSP}/{NBSP}
                {result?.total ?? questions.length} ({score}
                {NBSP}%)
              </p>
              <p className="text-sm text-muted-foreground">
                {passed
                  ? disabled
                    ? "Quiz réussi. Inscrivez-vous au cours pour enregistrer votre progression."
                    : "Bravo, la leçon est validée !"
                  : `Il faut au moins ${PASS_THRESHOLD}${NBSP}% de bonnes réponses. Relisez les explications et réessayez.`}
              </p>
            </div>
            <Button variant="outline" onClick={reset}>
              <RotateCcw aria-hidden="true" />
              Recommencer
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void submit()} disabled={pending}>
              {pending ? "Correction…" : "Valider mes réponses"}
            </Button>
            {error && (
              <p role="alert" className="text-sm text-destructive-strong">
                {error}
              </p>
            )}
            {showMissing && unanswered > 0 && (
              <p className="text-sm text-destructive-strong">
                {unanswered} question{unanswered > 1 ? "s" : ""} sans réponse.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
