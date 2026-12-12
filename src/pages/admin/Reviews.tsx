import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Eye, EyeOff, MessageSquareWarning, Search, Star } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/Skeletons";
import { UserAvatar } from "@/components/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAdminReviews, useSetReviewHidden } from "@/hooks/queries";
import type { AdminReviewRow } from "@/data/api";
import { fullName } from "@/domain/selectors";
import { errorMessage } from "@/lib/errors";
import { formatRelative, normalizeText } from "@/lib/format";

/** Modération des avis (R12) : un avis masqué quitte la fiche du cours et la note est recalculée. */
export default function AdminReviews() {
  const query = useAdminReviews();
  const setHidden = useSetReviewHidden();
  const [q, setQ] = useState("");
  const [hiding, setHiding] = useState<AdminReviewRow | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const all = query.data ?? [];
    const needle = normalizeText(q.trim());
    return needle
      ? all.filter((r) =>
          [r.body, r.course.title, fullName(r.author)].some((t) => normalizeText(t).includes(needle)),
        )
      : all;
  }, [query.data, q]);
  const visible = rows.filter((r) => !r.hidden);
  const hidden = rows.filter((r) => r.hidden);

  const closeDialog = () => {
    setHiding(null);
    setReason("");
    setReasonError(null);
  };

  const apply = (row: AdminReviewRow, hide: boolean, why?: string) =>
    setHidden.mutate(
      { reviewId: row.id, hidden: hide, reason: why },
      {
        onSuccess: () => {
          toast.success(hide ? "Avis masqué" : "Avis réaffiché", {
            description: `${row.course.title} · la note du cours est recalculée.`,
          });
          closeDialog();
        },
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const list = (items: AdminReviewRow[], empty: string) =>
    items.length === 0 ? (
      <div className="card-flat">
        <EmptyState icon={MessageSquareWarning} title={empty} />
      </div>
    ) : (
      <ul className="space-y-4">
        {items.map((row) => (
          <li key={row.id} className="card-flat flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
            <UserAvatar user={row.author} size="md" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-medium text-foreground">{fullName(row.author)}</span>
                <span className="inline-flex items-center gap-1 text-foreground">
                  <Star className="h-4 w-4 fill-warning text-warning" aria-hidden="true" />
                  {row.rating} / 5
                </span>
                <span className="text-xs text-muted-foreground">{formatRelative(row.updatedAt)}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                sur{" "}
                <Link
                  to={`/courses/${row.course.id}`}
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {row.course.title}
                </Link>
              </p>
              {row.body ? (
                <p className="mt-1 whitespace-pre-line text-sm text-foreground">{row.body}</p>
              ) : (
                <p className="mt-1 text-sm italic text-muted-foreground">Note sans commentaire.</p>
              )}
              {row.hiddenReason && (
                <p className="mt-2 text-xs text-destructive-strong">Masqué : {row.hiddenReason}</p>
              )}
            </div>
            {row.hidden ? (
              <Button
                size="sm"
                variant="outline"
                disabled={setHidden.isPending}
                onClick={() => apply(row, false)}
              >
                <Eye aria-hidden="true" />
                Réafficher
                <span className="sr-only"> l'avis de {fullName(row.author)}</span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={setHidden.isPending}
                onClick={() => setHiding(row)}
              >
                <EyeOff aria-hidden="true" />
                Masquer
                <span className="sr-only"> l'avis de {fullName(row.author)}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <PageHeader
        title="Modération des avis"
        description="Masquez les avis hors sujet ou abusifs. La note du cours ne tient compte que des avis visibles."
      />
      <div className="relative mb-6 md:w-80">
        <label htmlFor="reviews-search" className="sr-only">
          Rechercher un avis
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id="reviews-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Texte, cours ou auteur…"
          className="pl-9"
        />
      </div>
      {query.isPending ? (
        <TableSkeleton rows={4} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Tabs defaultValue="visible">
          <TabsList>
            <TabsTrigger value="visible">Visibles ({visible.length})</TabsTrigger>
            <TabsTrigger value="hidden">Masqués ({hidden.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="visible" className="mt-6">
            {list(visible, "Aucun avis visible")}
          </TabsContent>
          <TabsContent value="hidden" className="mt-6">
            {list(hidden, "Aucun avis masqué")}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={hiding !== null} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Masquer l'avis de {hiding ? fullName(hiding.author) : ""}</DialogTitle>
            <DialogDescription>
              L'avis disparaît de la fiche du cours et la note est recalculée. Vous pourrez le réafficher.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (reason.trim().length < 5) {
                setReasonError("Le motif doit compter au moins 5 caractères.");
                return;
              }
              if (hiding) apply(hiding, true, reason);
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="hide-reason">Motif du masquage</Label>
              <Textarea
                id="hide-reason"
                rows={3}
                className="mt-1.5"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setReasonError(null);
                }}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? "hide-reason-error" : undefined}
                placeholder="Ex. : propos injurieux, avis sans rapport avec le cours."
              />
              {reasonError && (
                <p id="hide-reason-error" className="mt-1 text-sm text-destructive-strong">
                  {reasonError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>
                Annuler
              </Button>
              <Button type="submit" variant="destructive" disabled={setHidden.isPending}>
                Masquer l'avis
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
