import type { QuizQuestion } from "@/domain/types";

export const MAX_QUESTIONS = 50;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

let counter = 0;
/** Identifiant provisoire d'une question pas encore enregistrée (préfixe « new- »). */
export function newQuestion(): QuizQuestion {
  counter += 1;
  return {
    id: `new-${Date.now()}-${counter}`,
    prompt: "",
    options: ["", ""],
    answerIndex: 0,
    explanation: "",
  };
}

/** Erreurs de saisie par question (mêmes règles que l'API). */
export function quizErrors(questions: QuizQuestion[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const q of questions) {
    if (q.prompt.trim().length < 3) errors[q.id] = "Rédigez la question (3 caractères au moins).";
    else if (q.options.some((o) => !o.trim())) errors[q.id] = "Chaque réponse doit avoir un texte.";
    else if (q.options.length < MIN_OPTIONS) errors[q.id] = "Proposez au moins deux réponses.";
  }
  return errors;
}
