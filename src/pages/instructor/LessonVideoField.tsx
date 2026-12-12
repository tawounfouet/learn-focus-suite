import { useId, useRef, useState } from "react";
import { useController, type Control, type FieldValues } from "react-hook-form";
import { toast } from "sonner";
import { Film, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { LessonVideoInfo } from "@/data/api";
import { uploadVideo, type VideoTier } from "@/data/http/uploads";
import { errorMessage } from "@/lib/errors";

const MAX_BYTES = 4 * 1024 * 1024 * 1024;

function videoLabel(video: LessonVideoInfo): string {
  if (video.tier === "enrolled") return "Vidéo réservée aux inscrits";
  if (video.youtubeId) return "Vidéo publique, sur YouTube";
  return "Vidéo publique, en attente de publication sur YouTube";
}

/**
 * Vidéo d'une leçon (mode réel) : dépôt d'un MP4 et choix de son niveau (R : Public ou Inscrits).
 * Le formulaire garde l'identifiant de la vidéo ; il est enregistré avec le cours.
 */
export function LessonVideoField({
  control,
  name,
  lessonLabel,
}: {
  /** Formulaire de l'éditeur ; la leçon est désignée par son chemin (`modules.0.lessons.1`). */
  control: Control<FieldValues>;
  name: string;
  lessonLabel: string;
}) {
  const videoId = useController({ control, name: `${name}.videoId` });
  const video = useController({ control, name: `${name}.video` });
  const info = video.field.value as LessonVideoInfo | null | undefined;
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [tier, setTier] = useState<VideoTier>("enrolled");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const close = (next: boolean) => {
    if (progress !== null) return; // pas de fermeture pendant l'envoi
    setOpen(next);
    if (!next) {
      setFile(null);
      setError(null);
      setTier("enrolled");
    }
  };

  const start = async () => {
    if (!file) {
      setError("Choisissez un fichier MP4.");
      return;
    }
    if (file.type !== "video/mp4") {
      setError("Seuls les fichiers MP4 (H.264) sont acceptés.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("La vidéo dépasse 4 Go.");
      return;
    }
    setError(null);
    setProgress(0);
    try {
      const uploaded = await uploadVideo(file, tier, setProgress);
      videoId.field.onChange(uploaded.videoId);
      video.field.onChange({ tier: uploaded.tier, status: uploaded.status });
      toast.success("Vidéo déposée", { description: "Enregistrez le cours pour la placer sur la leçon." });
      setProgress(null);
      close(false);
    } catch (e) {
      setProgress(null);
      setError(errorMessage(e));
    }
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <Film className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      <span className="text-muted-foreground">{info ? videoLabel(info) : "Aucune vidéo"}</span>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Upload aria-hidden="true" />
        {info ? "Remplacer" : "Déposer une vidéo"}
        <span className="sr-only"> pour la {lessonLabel}</span>
      </Button>
      {info && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            videoId.field.onChange(null);
            video.field.onChange(null);
          }}
        >
          <X aria-hidden="true" />
          Retirer
          <span className="sr-only"> la vidéo de la {lessonLabel}</span>
        </Button>
      )}

      <Dialog open={open} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vidéo de la {lessonLabel}</DialogTitle>
            <DialogDescription>Fichier MP4 (H.264), 4 Go au plus.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor={`${id}-file`}>Fichier vidéo</Label>
              <input
                id={`${id}-file`}
                ref={inputRef}
                type="file"
                accept="video/mp4"
                className="mt-1.5 block w-full text-sm"
                disabled={progress !== null}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-foreground">Qui peut la voir ?</legend>
              <RadioGroup
                value={tier}
                onValueChange={(v) => setTier(v as VideoTier)}
                className="mt-2"
                disabled={progress !== null}
              >
                <Label htmlFor={`${id}-enrolled`} className="flex items-start gap-2 font-normal">
                  <RadioGroupItem id={`${id}-enrolled`} value="enrolled" className="mt-0.5" />
                  <span>
                    Les inscrits au cours
                    <span className="block text-xs text-muted-foreground">
                      Lue depuis LearnHub, lien valable 2 h.
                    </span>
                  </span>
                </Label>
                <Label htmlFor={`${id}-public`} className="flex items-start gap-2 font-normal">
                  <RadioGroupItem id={`${id}-public`} value="public" className="mt-0.5" />
                  <span>
                    Tout le monde (à publier sur YouTube)
                    <span className="block text-xs text-muted-foreground">
                      L'équipe LearnHub la publie sur sa chaîne avant la mise en ligne du cours.
                    </span>
                  </span>
                </Label>
              </RadioGroup>
            </fieldset>
            {progress !== null && (
              <div>
                <div
                  role="progressbar"
                  aria-label="Envoi de la vidéo"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                  className="h-2 overflow-hidden rounded-full bg-secondary"
                >
                  <div
                    className="h-full bg-primary transition-[width]"
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
                  Envoi en cours : {Math.round(progress * 100)}
                  {" "}%
                </p>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive-strong">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)} disabled={progress !== null}>
              Annuler
            </Button>
            <Button type="button" onClick={() => void start()} disabled={progress !== null}>
              Déposer la vidéo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
