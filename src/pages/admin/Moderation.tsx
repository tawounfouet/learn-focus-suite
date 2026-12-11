import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { CheckCircle2, Eye, ShieldCheck, XCircle, EyeOff } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/Skeletons";
import { CourseCover } from "@/components/common/CourseCover";
import { CourseStatusBadge } from "@/components/common/Badges";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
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
import { useModerateCourse, useModerationCourses } from "@/hooks/queries";
import type { CourseSummary } from "@/data/api";
import { fullName } from "@/domain/selectors";
import { errorMessage } from "@/lib/errors";
import { formatDuration, formatPrice, formatRelative, plural } from "@/lib/format";

export default function Moderation() {
  const query = useModerationCourses();
  const moderate = useModerateCourse();
  const [rejecting, setRejecting] = useState<CourseSummary | null>(null);
  const [unpublishing, setUnpublishing] = useState<CourseSummary | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  const run = (item: CourseSummary, decision: "publish" | "reject" | "unpublish", reason?: string) =>
    moderate.mutate(
      { courseId: item.course.id, decision, note: reason },
      {
        onSuccess: () => {
          toast.success(
            decision === "publish"
              ? "Cours publié"
              : decision === "reject"
                ? "Cours refusé"
                : "Cours retiré du catalogue",
            {
              description: `${item.course.title} · le formateur a été prévenu.`,
            },
          );
          setRejecting(null);
          setNote("");
        },
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const items = query.data ?? [];
  const pending = items.filter((c) => c.course.status === "review");
  const published = items.filter((c) => c.course.status === "published");
  const drafts = items.filter((c) => c.course.status === "draft");

  const list = (rows: CourseSummary[], empty: string) =>
    rows.length === 0 ? (
      <div className="card-flat">
        <EmptyState icon={ShieldCheck} title={empty} />
      </div>
    ) : (
      <ul className="space-y-4">
        {rows.map((item) => {
          const { course } = item;
          return (
            <li key={course.id} className="card-flat flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <CourseCover
                src={course.coverUrl}
                title={course.title}
                className="h-24 w-full shrink-0 rounded-lg sm:h-20 sm:w-32"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-foreground">{course.title}</h2>
                  <CourseStatusBadge status={course.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {fullName(item.instructor)} · {course.category} · {plural(item.lessonCount, "leçon")} ·{" "}
                  {formatDuration(item.durationMin)} · {formatPrice(course.priceEur)}
                </p>
                <p className="text-xs text-muted-foreground">Modifié {formatRelative(course.updatedAt)}</p>
                {course.reviewNote && (
                  <p className="mt-1 text-xs text-destructive-strong">Dernier refus : {course.reviewNote}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to={`/courses/${course.id}`}>
                    <Eye aria-hidden="true" />
                    Aperçu
                    <span className="sr-only"> de {course.title}</span>
                  </Link>
                </Button>
                {course.status === "review" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setRejecting(item)}
                      disabled={moderate.isPending}
                    >
                      <XCircle aria-hidden="true" />
                      Refuser
                    </Button>
                    <Button size="sm" onClick={() => run(item, "publish")} disabled={moderate.isPending}>
                      <CheckCircle2 aria-hidden="true" />
                      Publier
                    </Button>
                  </>
                )}
                {course.status === "published" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setUnpublishing(item)}
                    disabled={moderate.isPending}
                  >
                    <EyeOff aria-hidden="true" />
                    Dépublier
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );

  return (
    <>
      <PageHeader
        title="Modération des formations"
        description="Validez les cours soumis par les formateurs avant leur publication."
      />
      {query.isPending ? (
        <TableSkeleton rows={4} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <Tabs defaultValue="pending">
          <TabsList>
            <TabsTrigger value="pending">À valider ({pending.length})</TabsTrigger>
            <TabsTrigger value="published">Publiés ({published.length})</TabsTrigger>
            <TabsTrigger value="drafts">Brouillons ({drafts.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="pending" className="mt-6">
            {list(pending, "Aucun cours en attente de validation")}
          </TabsContent>
          <TabsContent value="published" className="mt-6">
            {list(published, "Aucun cours publié")}
          </TabsContent>
          <TabsContent value="drafts" className="mt-6">
            <p className="mb-4 text-sm text-muted-foreground">
              Les brouillons sont en cours de rédaction : ils ne peuvent pas être publiés avant d'être soumis.
            </p>
            {list(drafts, "Aucun brouillon")}
          </TabsContent>
        </Tabs>
      )}

      <Dialog
        open={rejecting !== null}
        onOpenChange={(o) => {
          if (!o) {
            setRejecting(null);
            setNote("");
            setNoteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refuser « {rejecting?.course.title} »</DialogTitle>
            <DialogDescription>
              Le cours repasse en brouillon. Expliquez au formateur ce qu'il doit corriger.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim().length < 10) {
                setNoteError("Le motif doit compter au moins 10 caractères.");
                return;
              }
              if (rejecting) run(rejecting, "reject", note);
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="reject-note">Motif du refus</Label>
              <Textarea
                id="reject-note"
                rows={4}
                className="mt-1.5"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setNoteError(null);
                }}
                aria-invalid={Boolean(noteError)}
                aria-describedby={noteError ? "reject-note-error" : undefined}
                placeholder="Ex. : ajoutez au moins un exercice pratique par module."
              />
              {noteError && (
                <p id="reject-note-error" className="mt-1 text-sm text-destructive-strong">
                  {noteError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejecting(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="destructive" disabled={moderate.isPending}>
                Refuser le cours
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={unpublishing !== null}
        onOpenChange={(o) => !o && setUnpublishing(null)}
        title="Retirer ce cours du catalogue ?"
        description="Il repasse en brouillon. Les apprenants déjà inscrits gardent leur accès."
        confirmLabel="Dépublier"
        destructive
        onConfirm={() => unpublishing && run(unpublishing, "unpublish")}
      />
    </>
  );
}
