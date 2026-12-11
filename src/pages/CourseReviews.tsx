import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/common/UserAvatar";
import { ErrorState } from "@/components/common/ErrorState";
import { Skeleton } from "@/components/common/Skeletons";
import { useDeleteReview, useReviews, useSaveReview } from "@/hooks/queries";
import type { ReviewView } from "@/data/api";
import { fullName } from "@/domain/selectors";
import { errorMessage } from "@/lib/errors";
import { formatNumber, formatRelative, NBSP, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const RATINGS = [5, 4, 3, 2, 1] as const;
const VISIBLE = 5;

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            "h-4 w-4",
            n <= Math.round(value) ? "fill-warning text-warning" : "text-muted-foreground/40",
          )}
        />
      ))}
    </span>
  );
}

function ReviewForm({ courseId, mine }: { courseId: string; mine?: ReviewView }) {
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [body, setBody] = useState(mine?.body ?? "");
  const save = useSaveReview();
  const remove = useDeleteReview();
  useEffect(() => {
    setRating(mine?.rating ?? 0);
    setBody(mine?.body ?? "");
  }, [mine?.id, mine?.rating, mine?.body]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { courseId, rating, body },
      {
        onSuccess: () => toast.success(mine ? "Avis modifié" : "Merci pour votre avis"),
        onError: (err) => toast.error("Enregistrement impossible", { description: errorMessage(err) }),
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-border p-4">
      <fieldset>
        <legend className="text-sm font-medium text-foreground">
          {mine ? "Votre avis" : "Donnez votre avis"}
        </legend>
        <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Note">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} étoile${n > 1 ? "s" : ""}`}
              onClick={() => setRating(n)}
              className="rounded p-0.5 focus-ring"
            >
              <Star
                className={cn(
                  "h-6 w-6",
                  n <= rating ? "fill-warning text-warning" : "text-muted-foreground/50",
                )}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={`review-${courseId}`}>Commentaire (facultatif)</Label>
        <Textarea
          id={`review-${courseId}`}
          rows={3}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={rating === 0 || save.isPending}>
          {save.isPending ? "Enregistrement…" : mine ? "Modifier mon avis" : "Publier mon avis"}
        </Button>
        {mine && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(courseId, {
                onSuccess: () => toast.success("Avis supprimé"),
                onError: (err) => toast.error("Suppression impossible", { description: errorMessage(err) }),
              })
            }
          >
            Supprimer mon avis
          </Button>
        )}
      </div>
    </form>
  );
}

/** Avis des apprenants (R12) : note affichée à partir de 3 avis, répartition, liste, formulaire. */
export function CourseReviews({ courseId, canReview }: { courseId: string; canReview: boolean }) {
  const reviews = useReviews(courseId);
  const [showAll, setShowAll] = useState(false);

  return (
    <section aria-labelledby="reviews-title" className="card-flat p-5 sm:p-6">
      <h2 id="reviews-title" className="mb-4 text-lg font-semibold text-foreground">
        Avis des apprenants
      </h2>
      {reviews.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={() => reviews.refetch()} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="shrink-0 text-center sm:w-40">
              {reviews.data.rating !== null ? (
                <>
                  <p className="text-4xl font-bold text-foreground">
                    {reviews.data.rating.toLocaleString("fr-FR")}
                    <span className="text-base font-normal text-muted-foreground">
                      {NBSP}/{NBSP}5
                    </span>
                  </p>
                  <Stars value={reviews.data.rating} className="mt-1 justify-center" />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Note affichée à partir de 3{NBSP}avis</p>
              )}
              <p className="mt-1 text-sm text-muted-foreground">
                {plural(reviews.data.reviewCount, "avis", "avis")}
              </p>
            </div>
            <ul className="flex-1 space-y-1.5" aria-label="Répartition des notes">
              {RATINGS.map((n) => {
                const total = Object.values(reviews.data.distribution).reduce((a, b) => a + b, 0);
                const pct = total ? Math.round((reviews.data.distribution[n] / total) * 100) : 0;
                return (
                  <li key={n} className="flex items-center gap-3 text-sm">
                    <span className="w-16 shrink-0 text-muted-foreground">
                      {n}
                      {NBSP}étoile{n > 1 ? "s" : ""}
                    </span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                      <span className="block h-full rounded-full bg-warning" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-10 shrink-0 text-right text-muted-foreground">
                      {pct}
                      {NBSP}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {canReview && <ReviewForm courseId={courseId} mine={reviews.data.mine} />}

          {reviews.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun avis pour l'instant.</p>
          ) : (
            <>
              <ul className="space-y-4">
                {(showAll ? reviews.data.items : reviews.data.items.slice(0, VISIBLE)).map((r) => (
                  <li
                    key={r.id}
                    className="flex gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0"
                  >
                    <UserAvatar user={r.author} size="md" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-medium text-foreground">{fullName(r.author)}</span>
                        <Stars value={r.rating} />
                        <span className="sr-only">
                          {r.rating}
                          {NBSP}sur 5
                        </span>
                        <time dateTime={r.updatedAt} className="text-xs text-muted-foreground">
                          {formatRelative(r.updatedAt)}
                        </time>
                      </p>
                      {r.body && <p className="mt-1 whitespace-pre-line text-sm text-foreground">{r.body}</p>}
                    </div>
                  </li>
                ))}
              </ul>
              {reviews.data.items.length > VISIBLE && (
                <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)}>
                  {showAll
                    ? "Afficher moins d'avis"
                    : `Afficher les ${formatNumber(reviews.data.items.length)} avis`}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
