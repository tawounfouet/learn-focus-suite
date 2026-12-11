import type { QuizAnswer, QuizAttemptResult, QuizQuestion } from "./types";

/** Correction locale, à partir des réponses connues du navigateur (démonstration et tests).
 *  Avec l'API réelle, la correction se fait côté serveur (`POST /lessons/{id}/quiz-attempts`). */
export function gradeLocally(questions: QuizQuestion[], answers: QuizAnswer[]): QuizAttemptResult {
  const chosen = new Map(answers.map((a) => [a.questionId, a.optionIndex]));
  const results = questions.map((q) => ({
    questionId: q.id,
    correct: chosen.get(q.id) === q.answerIndex,
    answerIndex: q.answerIndex,
    explanation: q.explanation,
  }));
  return { score: results.filter((r) => r.correct).length, total: results.length, results };
}
