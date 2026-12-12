import { useId, useRef, useState } from "react";
import { Controller, useFieldArray, useFormState, type Control, type FieldValues } from "react-hook-form";
import { toast } from "sonner";
import { FileArchive, FileText, Link2, Paperclip, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ResourceDraft } from "@/data/api";
import type { ResourceKind } from "@/domain/types";
import { uploadFile } from "@/data/http/uploads";
import { errorMessage } from "@/lib/errors";
import { isLiveApi } from "@/lib/runtime";

export const MAX_RESOURCES = 20;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const FILE_KINDS: Record<string, Exclude<ResourceKind, "link">> = {
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
};
const ICONS = { pdf: FileText, zip: FileArchive, link: Link2 } as const;

type FieldError = { message?: string } | undefined;
type ResourceErrors = { name?: FieldError; url?: FieldError }[] | (FieldError & { root?: FieldError });

function getPath(errors: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>((acc, key) => (acc as Record<string, unknown> | undefined)?.[key], errors);
}

/**
 * Ressources d'une leçon : liens https, et fichiers PDF ou ZIP (50 Mo au plus) en mode réel,
 * déposés dans le stockage puis placés sur la leçon à l'enregistrement du cours.
 */
export function LessonResourcesField({
  control,
  name,
  lessonLabel,
}: {
  /** Formulaire de l'éditeur ; la leçon est désignée par son chemin (`modules.0.lessons.1`). */
  control: Control<FieldValues>;
  name: string;
  lessonLabel: string;
}) {
  const path = `${name}.resources`;
  const { fields, append, remove } = useFieldArray({ control, name: path });
  const { errors } = useFormState({ control, name: path });
  const resourceErrors = getPath(errors, path) as ResourceErrors | undefined;
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const expanded = open || Boolean(resourceErrors);
  const full = fields.length >= MAX_RESOURCES;

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const kind = FILE_KINDS[file.type] ?? (file.name.toLowerCase().endsWith(".zip") ? "zip" : undefined);
    if (!kind) {
      toast.error("Fichier refusé", { description: "Seuls les fichiers PDF et ZIP sont acceptés." });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("Fichier trop lourd", {
        description: "Un fichier de ressource ne doit pas dépasser 50 Mo.",
      });
      return;
    }
    setProgress(0);
    try {
      const blob = file.type ? file : new Blob([file], { type: "application/zip" });
      const uploadId = await uploadFile(blob, "resource", file.name, setProgress);
      const resource: ResourceDraft = {
        name: file.name.replace(/\.(pdf|zip)$/i, ""),
        kind,
        uploadId,
        fileName: file.name,
      };
      append(resource);
      toast.success("Fichier déposé", { description: "Enregistrez le cours pour l'ajouter à la leçon." });
    } catch (e) {
      toast.error("Dépôt impossible", { description: errorMessage(e) });
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="mt-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-ml-2"
        aria-expanded={expanded}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen((o) => !o)}
      >
        <Paperclip aria-hidden="true" />
        Ressources ({fields.length})<span className="sr-only"> de la {lessonLabel}</span>
      </Button>
      {expanded && (
        <div id={`${id}-panel`} className="mt-2 space-y-3 rounded-lg border border-border p-3">
          {fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune ressource pour cette leçon.</p>
          ) : (
            <ul className="space-y-3">
              {fields.map((field, k) => {
                const resource = field as unknown as ResourceDraft & { id: string };
                const errs = Array.isArray(resourceErrors) ? resourceErrors[k] : undefined;
                const Icon = ICONS[resource.kind];
                const label = `ressource ${k + 1} de la ${lessonLabel}`;
                return (
                  <li key={field.id} className="flex items-start gap-2">
                    <Icon className="mt-2.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Label htmlFor={`${id}-${k}-name`} className="sr-only">
                        Nom de la {label}
                      </Label>
                      <Controlled
                        control={control}
                        name={`${path}.${k}.name`}
                        id={`${id}-${k}-name`}
                        placeholder="Nom de la ressource"
                        error={errs?.name?.message}
                      />
                      {resource.kind === "link" ? (
                        <>
                          <Label htmlFor={`${id}-${k}-url`} className="sr-only">
                            Lien de la {label}
                          </Label>
                          <Controlled
                            control={control}
                            name={`${path}.${k}.url`}
                            id={`${id}-${k}-url`}
                            placeholder="https://"
                            type="url"
                            error={errs?.url?.message}
                          />
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {resource.kind === "pdf" ? "PDF" : "ZIP"} ·{" "}
                          {resource.fileName ?? (resource.hasFile ? "fichier enregistré" : "lien")}
                          {resource.uploadId ? " (à enregistrer)" : ""}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 hover:text-destructive-strong"
                      aria-label={`Retirer la ${label}`}
                      onClick={() => remove(k)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {!Array.isArray(resourceErrors) && resourceErrors?.message && (
            <p className="text-sm text-destructive-strong">{resourceErrors.message}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={full}
              onClick={() => append({ name: "", kind: "link", url: "" } satisfies ResourceDraft)}
            >
              <Plus aria-hidden="true" />
              Ajouter un lien<span className="sr-only"> à la {lessonLabel}</span>
            </Button>
            {isLiveApi && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={full || progress !== null}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload aria-hidden="true" />
                  Déposer un fichier<span className="sr-only"> pour la {lessonLabel}</span>
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf,application/zip,.zip"
                  className="sr-only"
                  tabIndex={-1}
                  aria-label={`Fichier de ressource pour la ${lessonLabel}`}
                  onChange={(e) => void onFile(e.target.files?.[0])}
                />
              </>
            )}
            {progress !== null && (
              <span className="text-xs text-muted-foreground" aria-live="polite">
                Envoi : {Math.round(progress * 100)}
                {" "}%
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {isLiveApi ? "Liens https, fichiers PDF ou ZIP de 50 Mo au plus" : "Liens https"} ;{" "}
            {MAX_RESOURCES} ressources au plus par leçon.
          </p>
        </div>
      )}
    </div>
  );
}

function Controlled({
  control,
  name,
  id,
  placeholder,
  type = "text",
  error,
}: {
  control: Control<FieldValues>;
  name: string;
  id: string;
  placeholder: string;
  type?: string;
  error?: string;
}) {
  return (
    <>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Input
            id={id}
            type={type}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            value={(field.value as string | undefined) ?? ""}
            onChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
          />
        )}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive-strong">
          {error}
        </p>
      )}
    </>
  );
}
