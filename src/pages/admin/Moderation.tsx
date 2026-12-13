import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { CheckCircle2, Eye, EyeOff, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/Skeletons";
import { CourseCover } from "@/components/common/CourseCover";
import { CourseStatusBadge } from "@/components/common/Badges";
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
import { useModerateCourse, useModerationCourses } from "@/hooks/queries";
import type { ModerationDecision, ModerationItem } from "@/data/api";
import { fullName } from "@/domain/selectors";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatDuration, formatPrice, formatRelative, plural } from "@/lib/format";

export default function Moderation() {
  const query = useModerationCourses();
  const moderate = useModerateCourse();
  // Refus et dépublication demandent un motif, envoyé au formateur.
  const [noteFor, setNoteFor] = useState<{ item: ModerationItem; decision: "reject" | "unpublish" } | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  // Vidéos publiques à publier sur la chaîne LearnHub : leur identifiant YouTube avant publication.
  const [youtubeFor, setYoutubeFor] = useState<ModerationItem | null>(null);
  const [youtubeIds, setYoutubeIds] = useState<Record<string, string>>({});
  const [youtubeError, setYoutubeError] = useState<string | null>(null);

  const closeNote = () => {
    setNoteFor(null);
    setNote("");
    setNoteError(null);
  };
  const closeYoutube = () => {
    setYoutubeFor(null);
    setYoutubeIds({});
    setYoutubeError(null);
  };

  const run = (
    item: ModerationItem,
    decision: ModerationDecision,
    extra: { note?: string; youtubeIds?: { videoId: string; youtubeId: string }[] } = {},
  ) =>
    moderate.mutate(
      { courseId: item.course.id, decision, ...extra },
      {
        onSuccess: (out) => {
          toast.success(
            {
              publish: out.status === "scheduled" ? "Cours validé et planifié" : "Cours publié",
              reject: "Cours refusé",
              unpublish: "Cours retiré du catalogue",
              approve_revision: "Revue validée",
            }[decision],
            { description: `${item.course.title} · le formateur a été prévenu.` },
          );
          closeNote();
          closeYoutube();
        },
        onError: (e) => toast.error("Action impossible", { description: errorMessage(e) }),
      },
    );

  const publish = (item: ModerationItem, decision: "publish" | "approve_revision") => {
    if (item.pendingYoutube.length > 0) setYoutubeFor(item);
    else run(item, decision);
  };

  const items = query.data ?? [];
  const toReview = (c: ModerationItem) =>
    c.course.status === "review" ||
    (c.course.status === "published" && Boolean(c.course.revisionRequestedAt));
  const pending = items.filter(toReview);
  // Les cours planifiés sont déjà validés : rangés avec les cours publiés.
  const published = items.filter(
    (c) => (c.course.status === "published" || c.course.status === "scheduled") && !toReview(c),
  );
  const drafts = items.filter((c) => c.course.status === "draft");

  const list = (rows: ModerationItem[], empty: string) =>
    rows.length === 0 ? (
      <div className="card-flat">
        <EmptyState icon={ShieldCheck} title={empty} />
      </div>
    ) : (
      <ul className="space-y-4">
        {rows.map((item) => {
          const { course } = item;
          const revision = course.status === "published" && Boolean(course.revisionRequestedAt);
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
                  {revision && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
                      Revue demandée
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {fullName(item.instructor)} · {course.category} · {plural(item.lessonCount, "leçon")} ·{" "}
                  {formatDuration(item.durationMin)} · {formatPrice(course.priceEur)}
                </p>
                <p className="text-xs text-muted-foreground">Modifié {formatRelative(course.updatedAt)}</p>
                {course.reviewNote && (
                  <p className="mt-1 text-xs text-destructive-strong">Dernier motif : {course.reviewNote}</p>
                )}
                {course.scheduledAt && course.status === "review" && (
                  <p className="mt-1 text-xs text-foreground">
                    Publication souhaitée le {formatDateTime(course.scheduledAt)}
                    {new Date(course.scheduledAt) > new Date()
                      ? ", planifiée dès la validation."
                      : " (date passée : publié dès la validation)."}
                  </p>
                )}
                {course.scheduledAt && course.status === "scheduled" && (
                  <p className="mt-1 text-xs text-foreground">
                    Publication planifiée le {formatDateTime(course.scheduledAt)}.
                  </p>
                )}
                {item.pendingYoutube.length > 0 && (
                  <p className="mt-1 text-xs text-foreground">
                    {plural(item.pendingYoutube.length, "vidéo")} à publier sur la chaîne YouTube avant la
                    publication.
                  </p>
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
                      onClick={() => setNoteFor({ item, decision: "reject" })}
                      disabled={moderate.isPending}
                    >
                      <XCircle aria-hidden="true" />
                      Refuser
                    </Button>
                    <Button size="sm" onClick={() => publish(item, "publish")} disabled={moderate.isPending}>
                      <CheckCircle2 aria-hidden="true" />
                      {course.scheduledAt && new Date(course.scheduledAt) > new Date()
                        ? "Valider et planifier"
                        : "Publier"}
                    </Button>
                  </>
                )}
                {revision && (
                  <Button
                    size="sm"
                    onClick={() => publish(item, "approve_revision")}
                    disabled={moderate.isPending}
                  >
                    <CheckCircle2 aria-hidden="true" />
                    Valider la revue
                  </Button>
                )}
                {(course.status === "published" || course.status === "scheduled") && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setNoteFor({ item, decision: "unpublish" })}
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

  const rejecting = noteFor?.decision === "reject";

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

      <Dialog open={noteFor !== null} onOpenChange={(o) => !o && closeNote()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {rejecting ? "Refuser" : "Dépublier"} « {noteFor?.item.course.title} »
            </DialogTitle>
            <DialogDescription>
              {rejecting
                ? "Le cours repasse en brouillon. Expliquez au formateur ce qu'il doit corriger."
                : "Le cours quitte le catalogue et repasse en brouillon. Les apprenants déjà inscrits gardent leur accès."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim().length < 10) {
                setNoteError("Le motif doit compter au moins 10 caractères.");
                return;
              }
              if (noteFor) run(noteFor.item, noteFor.decision, { note });
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="reject-note">
                {rejecting ? "Motif du refus" : "Motif de la dépublication"}
              </Label>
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
              <Button type="button" variant="outline" onClick={closeNote}>
                Annuler
              </Button>
              <Button type="submit" variant="destructive" disabled={moderate.isPending}>
                {rejecting ? "Refuser le cours" : "Dépublier le cours"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={youtubeFor !== null} onOpenChange={(o) => !o && closeYoutube()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vidéos à publier sur YouTube</DialogTitle>
            <DialogDescription>
              Publiez chaque vidéo sur la chaîne LearnHub, puis collez son identifiant : les 11 caractères qui
              suivent « v= » dans son adresse.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!youtubeFor) return;
              const entries = youtubeFor.pendingYoutube.map((v) => ({
                videoId: v.videoId,
                youtubeId: (youtubeIds[v.videoId] ?? "").trim(),
              }));
              if (entries.some((v) => !/^[A-Za-z0-9_-]{11}$/.test(v.youtubeId))) {
                setYoutubeError("Chaque identifiant compte 11 caractères (lettres, chiffres, - et _).");
                return;
              }
              run(youtubeFor, youtubeFor.course.status === "review" ? "publish" : "approve_revision", {
                youtubeIds: entries,
              });
            }}
            className="space-y-4"
          >
            {youtubeFor?.pendingYoutube.map((v) => (
              <div key={v.videoId}>
                <Label htmlFor={`yt-${v.videoId}`}>Identifiant YouTube · {v.lessonTitle}</Label>
                <Input
                  id={`yt-${v.videoId}`}
                  className="mt-1.5"
                  value={youtubeIds[v.videoId] ?? ""}
                  onChange={(e) => {
                    setYoutubeIds((ids) => ({ ...ids, [v.videoId]: e.target.value }));
                    setYoutubeError(null);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                />
                {v.downloadUrl && (
                  <a
                    href={v.downloadUrl}
                    download
                    className="mt-1 inline-block text-xs text-primary underline"
                  >
                    Télécharger le fichier
                  </a>
                )}
              </div>
            ))}
            {youtubeError && (
              <p role="alert" className="text-sm text-destructive-strong">
                {youtubeError}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeYoutube}>
                Annuler
              </Button>
              <Button type="submit" disabled={moderate.isPending}>
                Publier le cours
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
