import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiProblemError } from "@/data/http/client";
import { errorMessage } from "@/lib/errors";

/**
 * Reporte une erreur de l'API sur le formulaire : chaque champ en erreur reçoit son message,
 * et le message général est renvoyé pour l'afficher en tête du formulaire.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | null {
  if (error instanceof ApiProblemError) {
    let placed = false;
    for (const field of fields) {
      const message = error.fieldError(field);
      if (message) {
        // Le détail du serveur est plus précis que le message générique par champ.
        setError(field, { message: error.problem.errors?.length === 1 ? error.message : message });
        placed = true;
      }
    }
    if (placed) return null;
  }
  return errorMessage(error);
}
