import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type FieldValues,
  type UseFormRegister,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Eye, ImagePlus, Info, PenLine, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/common/PageHeader";
import { QueryState } from "@/components/common/QueryState";
import { TagInput } from "@/components/common/TagInput";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { UnsavedChangesGuard } from "@/components/common/UnsavedChangesGuard";
import { CourseStatusBadge } from "@/components/common/Badges";
import { CourseCover } from "@/components/common/CourseCover";
import { LESSON_ICONS } from "@/components/common/lesson-icons";
import { useCourseDraft, useSaveCourse } from "@/hooks/queries";
import type { CourseDraft } from "@/data/api";
import { CATEGORIES, type CourseStatus, type LessonType } from "@/domain/types";
import { LESSON_TYPE_LABELS, LEVEL_LABELS, LEVEL_ORDER } from "@/domain/labels";
import { errorMessage } from "@/lib/errors";
import { readImageFile } from "@/lib/image";
import { formatDuration } from "@/lib/format";
import { isLiveApi } from "@/lib/runtime";
import { LessonResourcesField, MAX_RESOURCES } from "./LessonResourcesField";
import { LessonVideoField } from "./LessonVideoField";
import { cn } from "@/lib/utils";

const LESSON_TYPES: LessonType[] = ["video", "reading", "quiz", "exercise"];

const lessonSchema = z.object({
  id: z.string().optional(),
  title: z
    .string()
    .trim()
    .min(3, "Titre trop court (3 caractères minimum).")
    .max(120, "120 caractères maximum."),
  type: z.enum(["video", "reading", "quiz", "exercise"]),
  durationMin: z.coerce
    .number({ message: "Indiquez une durée." })
    .int("Nombre entier attendu.")
    .min(1, "1 minute minimum.")
    .max(600, "600 minutes maximum."),
  // Mode réel : vidéo déposée pour la leçon (voir LessonVideoField).
  videoId: z.string().nullable().optional(),
  video: z
    .object({
      tier: z.enum(["public", "enrolled", "protected"]),
      status: z.enum(["uploading", "processing", "awaiting_youtube", "ready", "failed"]),
      youtubeId: z.string().optional(),
    })
    .nullable()
    .optional(),
  resources: z
    .array(
      z
        .object({
          id: z.string().optional(),
          name: z.string().trim().min(1, "Nommez la ressource.").max(200, "200 caractères maximum."),
          kind: z.enum(["pdf", "zip", "link"]),
          url: z.string().trim().max(2000, "2 000 caractères maximum.").optional(),
          hasFile: z.boolean().optional(),
          uploadId: z.string().optional(),
          fileName: z.string().optional(),
        })
        .superRefine((r, ctx) => {
          if (r.kind === "link" && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(r.url ?? ""))
            ctx.addIssue({ code: "custom", path: ["url"], message: "Lien https:// attendu." });
        }),
    )
    .max(MAX_RESOURCES, `${MAX_RESOURCES} ressources maximum.`)
    .optional(),
});

const moduleSchema = z.object({
  id: z.string().optional(),
  title: z
    .string()
    .trim()
    .min(3, "Titre trop court (3 caractères minimum).")
    .max(120, "120 caractères maximum."),
  lessons: z.array(lessonSchema),
});

const schema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, "Le titre doit compter au moins 5 caractères.")
      .max(100, "100 caractères maximum."),
    subtitle: z.string().trim().max(140, "140 caractères maximum."),
    description: z
      .string()
      .trim()
      .min(50, "Décrivez le cours en au moins 50 caractères.")
      .max(2000, "2 000 caractères maximum."),
    category: z.enum(CATEGORIES, { message: "Choisissez une catégorie." }),
    level: z.enum(["beginner", "intermediate", "advanced"]),
    tags: z.array(z.string()).max(8, "8 mots-clés maximum."),
    objectives: z.array(z.object({ value: z.string().trim().max(120, "120 caractères maximum.") })).max(6),
    price: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 999),
        "Prix entier entre 0 et 999 €, ou vide pour un cours gratuit.",
      ),
    coverUrl: z.string(),
    status: z.enum(["draft", "review"]),
    modules: z.array(moduleSchema).min(1, "Ajoutez au moins un module."),
  })
  .superRefine((v, ctx) => {
    if (v.status === "review" && !v.modules.some((m) => m.lessons.length > 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["modules"],
        message: "Ajoutez au moins une leçon avant de soumettre le cours.",
      });
    }
  });

type FormValues = z.input<typeof schema>;
type ParsedValues = z.output<typeof schema>;

const EMPTY: FormValues = {
  title: "",
  subtitle: "",
  description: "",
  category: "Data Science",
  level: "beginner",
  tags: [],
  objectives: [{ value: "" }],
  price: "",
  coverUrl: "",
  status: "draft",
  modules: [
    { title: "Introduction", lessons: [{ title: "Bienvenue dans le cours", type: "video", durationMin: 5 }] },
  ],
};

function toForm(d: CourseDraft): FormValues {
  return {
    title: d.title,
    subtitle: d.subtitle,
    description: d.description,
    category: d.category,
    level: d.level,
    tags: d.tags,
    objectives: d.objectives.length ? d.objectives.map((value) => ({ value })) : [{ value: "" }],
    price: d.priceEur ? String(d.priceEur) : "",
    coverUrl: d.coverUrl,
    status: d.status === "review" ? "review" : "draft",
    modules: d.modules,
  };
}

function toDraft(v: ParsedValues, id?: string): CourseDraft {
  return {
    id,
    title: v.title,
    subtitle: v.subtitle,
    description: v.description,
    category: v.category,
    level: v.level,
    tags: v.tags,
    objectives: v.objectives.map((o) => o.value).filter(Boolean),
    priceEur: v.price === "" ? null : Number(v.price),
    coverUrl: v.coverUrl,
    status: v.status,
    modules: v.modules,
  };
}

function ErrorText({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="mt-1 text-sm text-destructive-strong">
      {message}
    </p>
  ) : null;
}

export default function CourseEditor() {
  const { courseId } = useParams();
  const draft = useCourseDraft(courseId);
  if (!courseId) return <EditorForm initial={EMPTY} />;
  return (
    <QueryState query={draft}>
      {(d) => (
        <EditorForm
          key={d.id}
          initial={toForm(d)}
          courseId={d.id}
          currentStatus={d.status}
          reviewNote={d.reviewNote}
        />
      )}
    </QueryState>
  );
}

interface EditorProps {
  initial: FormValues;
  courseId?: string;
  currentStatus?: CourseStatus;
  reviewNote?: string;
}

function EditorForm({ initial, courseId, currentStatus, reviewNote }: EditorProps) {
  const navigate = useNavigate();
  const save = useSaveCourse();
  const fileRef = useRef<HTMLInputElement>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [moduleToDelete, setModuleToDelete] = useState<number | null>(null);
  const isEdit = Boolean(courseId);
  const published = currentStatus === "published";

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues, unknown, ParsedValues>({
    resolver: zodResolver(schema),
    defaultValues: initial,
    mode: "onTouched",
  });

  const modules = useFieldArray({ control, name: "modules" });
  const objectives = useFieldArray({ control, name: "objectives" });
  const cover = watch("coverUrl");
  const title = watch("title");
  const description = watch("description");

  const onSubmit = handleSubmit(
    (values) =>
      save.mutateAsync(toDraft(values, courseId)).then(
        (course) => {
          reset(values);
          toast.success(isEdit ? "Cours enregistré" : "Cours créé", {
            description:
              course.status === "review"
                ? "Il a été soumis à la modération."
                : course.status === "published"
                  ? "Les modifications sont en ligne."
                  : "Il est enregistré en brouillon.",
          });
          setTimeout(() => navigate("/instructor/courses"), 0);
        },
        (e) => toast.error("Enregistrement impossible", { description: errorMessage(e) }),
      ),
    () =>
      toast.error("Le formulaire contient des erreurs", {
        description: "Corrigez les champs signalés en rouge.",
      }),
  );

  const onPickCover = async (file: File | undefined) => {
    if (!file) return;
    try {
      setCoverError(null);
      setValue("coverUrl", await readImageFile(file, 800), { shouldDirty: true });
    } catch (e) {
      setCoverError(errorMessage(e));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const pageTitle = isEdit ? "Modifier le cours" : "Créer un cours";

  return (
    <>
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      <PageHeader
        title={pageTitle}
        documentTitle={isEdit ? `Modifier : ${initial.title}` : pageTitle}
        description={
          isEdit ? initial.title : "Renseignez les informations du cours puis construisez son programme."
        }
        breadcrumbs={[
          { label: "Mes cours", to: "/instructor/courses" },
          { label: isEdit ? initial.title : "Nouveau cours" },
        ]}
        actions={
          <>
            {isEdit ? (
              <Button asChild variant="outline">
                <Link to={`/courses/${courseId}`}>
                  <Eye aria-hidden="true" />
                  Aperçu
                </Link>
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    aria-disabled="true"
                    aria-describedby="preview-hint"
                    className="opacity-60"
                    onClick={() => toast.info("Enregistrez le cours une première fois pour voir l'aperçu")}
                  >
                    <Eye aria-hidden="true" />
                    Aperçu
                  </Button>
                </TooltipTrigger>
                <TooltipContent id="preview-hint">
                  Enregistrez le cours une première fois pour voir l'aperçu
                </TooltipContent>
              </Tooltip>
            )}
            <Button type="submit" form="course-editor" disabled={save.isPending}>
              {save.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </>
        }
      />

      {reviewNote && currentStatus === "draft" && (
        <div
          role="note"
          className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground"
        >
          <strong className="font-semibold">Cours refusé en modération :</strong> {reviewNote}
        </div>
      )}

      <form
        id="course-editor"
        onSubmit={onSubmit}
        noValidate
        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
      >
        <div className="space-y-6 lg:col-span-2">
          <section aria-labelledby="general-title" className="card-flat space-y-5 p-5 sm:p-6">
            <h2 id="general-title" className="font-semibold text-foreground">
              Informations générales
            </h2>
            <div>
              <Label htmlFor="title">
                Titre du cours <span aria-hidden="true">*</span>
              </Label>
              <Input
                id="title"
                className="mt-1.5"
                placeholder="Ex. : Python pour la data science"
                aria-required="true"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "title-error" : undefined}
                {...register("title")}
              />
              <ErrorText id="title-error" message={errors.title?.message} />
            </div>
            <div>
              <Label htmlFor="subtitle">Sous-titre</Label>
              <Input
                id="subtitle"
                className="mt-1.5"
                placeholder="Une phrase qui résume la promesse du cours"
                aria-invalid={Boolean(errors.subtitle)}
                aria-describedby={errors.subtitle ? "subtitle-error" : undefined}
                {...register("subtitle")}
              />
              <ErrorText id="subtitle-error" message={errors.subtitle?.message} />
            </div>
            <div>
              <Label htmlFor="description">
                Description <span aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="description"
                rows={5}
                className="mt-1.5"
                placeholder="Ce que les apprenants vont apprendre, pour qui, avec quels prérequis…"
                aria-required="true"
                aria-invalid={Boolean(errors.description)}
                aria-describedby="description-hint description-error"
                {...register("description")}
              />
              <p id="description-hint" className="mt-1 text-xs text-muted-foreground">
                {description.trim().length} caractères (50 minimum)
              </p>
              <ErrorText id="description-error" message={errors.description?.message} />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="category">Catégorie</Label>
                <Controller
                  control={control}
                  name="category"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="category" ref={field.ref} className="mt-1.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div>
                <Label htmlFor="level">Niveau</Label>
                <Controller
                  control={control}
                  name="level"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="level" ref={field.ref} className="mt-1.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LEVEL_ORDER.map((l) => (
                          <SelectItem key={l} value={l}>
                            {LEVEL_LABELS[l]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="tags">Mots-clés</Label>
              <div className="mt-1.5">
                <Controller
                  control={control}
                  name="tags"
                  render={({ field }) => (
                    <TagInput
                      id="tags"
                      value={field.value}
                      onChange={field.onChange}
                      max={8}
                      placeholder="Ex. : Python, puis Entrée"
                      describedBy="tags-hint"
                    />
                  )}
                />
              </div>
              <p id="tags-hint" className="mt-1 text-xs text-muted-foreground">
                Ils améliorent la recherche dans le catalogue. 8 au maximum.
              </p>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Objectifs pédagogiques</legend>
              <p className="mt-1 text-xs text-muted-foreground">
                Affichés dans « Ce que vous apprendrez ». 6 au maximum.
              </p>
              <ul className="mt-2 space-y-2">
                {objectives.fields.map((f, i) => (
                  <li key={f.id} className="flex items-start gap-2">
                    <div className="flex-1">
                      <Label htmlFor={`objective-${i}`} className="sr-only">
                        Objectif {i + 1}
                      </Label>
                      <Input
                        id={`objective-${i}`}
                        placeholder={`Objectif ${i + 1}`}
                        {...register(`objectives.${i}.value`)}
                        aria-invalid={Boolean(errors.objectives?.[i]?.value)}
                      />
                      <ErrorText
                        id={`objective-${i}-error`}
                        message={errors.objectives?.[i]?.value?.message}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Retirer l'objectif ${i + 1}`}
                      onClick={() => objectives.remove(i)}
                      disabled={objectives.fields.length === 1}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                disabled={objectives.fields.length >= 6}
                onClick={() => objectives.append({ value: "" })}
              >
                <Plus aria-hidden="true" />
                Ajouter un objectif
              </Button>
            </fieldset>
          </section>

          <section aria-labelledby="curriculum-title" className="card-flat space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="curriculum-title" className="font-semibold text-foreground">
                Programme du cours
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => modules.append({ title: `Module ${modules.fields.length + 1}`, lessons: [] })}
              >
                <Plus aria-hidden="true" />
                Ajouter un module
              </Button>
            </div>
            {errors.modules?.root?.message || errors.modules?.message ? (
              <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive-strong">
                {errors.modules?.root?.message ?? errors.modules?.message}
              </p>
            ) : null}
            <ol className="space-y-4">
              {modules.fields.map((m, mi) => (
                <ModuleEditor
                  key={m.id}
                  index={mi}
                  count={modules.fields.length}
                  control={control}
                  register={register}
                  errors={errors}
                  onMove={(to) => modules.move(mi, to)}
                  onRemove={() => setModuleToDelete(mi)}
                  courseDirty={isDirty}
                />
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="cover-title" className="card-flat space-y-3 p-5 sm:p-6">
            <h2 id="cover-title" className="font-semibold text-foreground">
              Image de couverture
            </h2>
            <input
              ref={fileRef}
              id="cover-input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choisir une image de couverture"
              onChange={(e) => onPickCover(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onPickCover(e.dataTransfer.files?.[0]);
              }}
              className="group relative block w-full overflow-hidden rounded-lg border-2 border-dashed border-border text-center transition-colors enabled:hover:border-primary/60 disabled:cursor-not-allowed focus-ring"
              aria-describedby="cover-hint"
            >
              {cover ? (
                <CourseCover src={cover} title={title} className="aspect-video w-full" />
              ) : (
                <span className="flex aspect-video flex-col items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
                  <ImagePlus className="h-8 w-8" aria-hidden="true" />
                  Glissez une image ici ou cliquez pour en choisir une
                </span>
              )}
              {cover && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
                  Changer l'image
                </span>
              )}
            </button>
            <p id="cover-hint" className="text-xs text-muted-foreground">
              PNG, JPEG, WebP ou GIF, 5 Mo maximum. Format conseillé : 16:9.
            </p>
            {cover && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setValue("coverUrl", "", { shouldDirty: true })}
              >
                <Trash2 aria-hidden="true" />
                Retirer l'image
              </Button>
            )}
            {coverError && (
              <p role="alert" className="text-sm text-destructive-strong">
                {coverError}
              </p>
            )}
          </section>

          <section aria-labelledby="price-title" className="card-flat space-y-3 p-5 sm:p-6">
            <h2 id="price-title" className="font-semibold text-foreground">
              Tarification
            </h2>
            <div>
              <Label htmlFor="price">Prix (€)</Label>
              <Input
                id="price"
                inputMode="numeric"
                className="mt-1.5"
                placeholder="Laisser vide pour un cours gratuit"
                aria-invalid={Boolean(errors.price)}
                aria-describedby={errors.price ? "price-error" : "price-hint"}
                {...register("price")}
              />
              <p id="price-hint" className="mt-1 text-xs text-muted-foreground">
                0 ou vide : cours gratuit.
              </p>
              <ErrorText id="price-error" message={errors.price?.message} />
            </div>
          </section>

          <section aria-labelledby="status-title" className="card-flat space-y-3 p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 id="status-title" className="font-semibold text-foreground">
                Publication
              </h2>
              {currentStatus && <CourseStatusBadge status={currentStatus} />}
            </div>
            {published ? (
              <p className="flex gap-2 rounded-lg bg-success/10 p-3 text-sm text-foreground">
                <Info className="h-4 w-4 shrink-0 text-success-strong" aria-hidden="true" />
                Ce cours est publié : vos modifications seront visibles dès l'enregistrement.
              </p>
            ) : (
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    aria-labelledby="status-title"
                    className="space-y-2"
                  >
                    {(
                      [
                        ["draft", "Enregistrer en brouillon", "Visible par vous seul."],
                        [
                          "review",
                          "Soumettre pour révision",
                          "Un administrateur valide le cours avant sa publication.",
                        ],
                      ] as const
                    ).map(([value, label, hint]) => (
                      <Label
                        key={value}
                        htmlFor={`status-${value}`}
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 font-normal has-[:checked]:border-primary has-[:checked]:bg-accent/50"
                      >
                        <RadioGroupItem id={`status-${value}`} value={value} className="mt-0.5" />
                        <span>
                          <span className="block font-medium">{label}</span>
                          <span className="block text-xs text-muted-foreground">{hint}</span>
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>
                )}
              />
            )}
            <Button type="submit" className="w-full" disabled={save.isPending}>
              {save.isPending ? "Enregistrement…" : "Enregistrer le cours"}
            </Button>
          </section>
        </div>
      </form>

      <ConfirmDialog
        open={moduleToDelete !== null}
        onOpenChange={(o) => !o && setModuleToDelete(null)}
        title="Supprimer ce module ?"
        description="Le module et toutes ses leçons seront retirés du programme à l'enregistrement."
        confirmLabel="Supprimer le module"
        destructive
        onConfirm={() => {
          if (moduleToDelete !== null) modules.remove(moduleToDelete);
          setModuleToDelete(null);
        }}
      />
    </>
  );
}

interface ModuleEditorProps {
  index: number;
  count: number;
  control: Control<FormValues, unknown, ParsedValues>;
  register: UseFormRegister<FormValues>;
  errors: FieldErrors<FormValues>;
  onMove: (to: number) => void;
  onRemove: () => void;
  /** Programme modifié et non enregistré : le contenu d'une leçon ne s'ouvre qu'après. */
  courseDirty: boolean;
}

function ModuleEditor({
  index,
  count,
  control,
  register,
  errors,
  onMove,
  onRemove,
  courseDirty,
}: ModuleEditorProps) {
  const lessons = useFieldArray({ control, name: `modules.${index}.lessons` });
  const moduleErrors = errors.modules?.[index];
  const moduleLabel = `module ${index + 1}`;
  const lessonValues = useWatch({ control, name: `modules.${index}.lessons` });
  const total = (lessonValues ?? []).reduce((s, l) => s + (Number(l.durationMin) || 0), 0);

  const removeLesson = (li: number) => {
    const removed = lessonValues?.[li];
    lessons.remove(li);
    if (removed) {
      toast("Leçon retirée", {
        description: removed.title,
        action: { label: "Annuler", onClick: () => lessons.insert(li, removed) },
      });
    }
  };

  return (
    <li className="overflow-hidden rounded-lg border border-border">
      <div className="flex flex-wrap items-start gap-2 bg-secondary/40 p-3 sm:flex-nowrap sm:items-center">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary"
          aria-hidden="true"
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <Label htmlFor={`module-${index}-title`} className="sr-only">
            Titre du {moduleLabel}
          </Label>
          <Input
            id={`module-${index}-title`}
            className="bg-card font-medium"
            aria-invalid={Boolean(moduleErrors?.title)}
            {...register(`modules.${index}.title`)}
          />
          <ErrorText id={`module-${index}-title-error`} message={moduleErrors?.title?.message} />
        </div>
        <span className="text-xs text-muted-foreground">
          {lessons.fields.length} leçon{lessons.fields.length > 1 ? "s" : ""} · {formatDuration(total)}
        </span>
        <div className="flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            aria-label={`Monter le ${moduleLabel}`}
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            aria-label={`Descendre le ${moduleLabel}`}
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 hover:text-destructive-strong"
            aria-label={`Supprimer le ${moduleLabel}`}
            disabled={count === 1}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      <ol className="divide-y divide-border">
        {lessons.fields.map((l, li) => {
          const lessonErrors = moduleErrors?.lessons?.[li];
          const prefix = `module-${index}-lesson-${li}`;
          const lessonLabel = `leçon ${li + 1} du ${moduleLabel}`;
          const type = (lessonValues?.[li]?.type ?? "video") as LessonType;
          const Icon = LESSON_ICONS[type];
          return (
            <li key={l.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start">
              <span
                className={cn(
                  "hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent sm:flex",
                )}
                aria-hidden="true"
              >
                <Icon className="h-4 w-4 text-primary" />
              </span>
              <div className="min-w-0 flex-1">
                <Label htmlFor={`${prefix}-title`} className="sr-only">
                  Titre de la {lessonLabel}
                </Label>
                <Input
                  id={`${prefix}-title`}
                  placeholder="Titre de la leçon"
                  aria-invalid={Boolean(lessonErrors?.title)}
                  {...register(`modules.${index}.lessons.${li}.title`)}
                />
                <ErrorText id={`${prefix}-title-error`} message={lessonErrors?.title?.message} />
                {isLiveApi && type === "video" && (
                  <LessonVideoField
                    control={control as unknown as Control<FieldValues>}
                    name={`modules.${index}.lessons.${li}`}
                    lessonLabel={lessonLabel}
                  />
                )}
                <LessonResourcesField
                  control={control as unknown as Control<FieldValues>}
                  name={`modules.${index}.lessons.${li}`}
                  lessonLabel={lessonLabel}
                />
                {lessonValues?.[li]?.id ? (
                  <Link
                    to={`/studio/lessons/${lessonValues[li].id}`}
                    className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    onClick={(e) => {
                      if (courseDirty) {
                        e.preventDefault();
                        toast.info("Enregistrez d'abord le cours", {
                          description: "Le programme a des modifications non enregistrées.",
                        });
                      }
                    }}
                  >
                    <PenLine className="h-4 w-4" aria-hidden="true" />
                    Modifier le contenu<span className="sr-only"> de la {lessonLabel}</span>
                  </Link>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enregistrez le cours pour rédiger le contenu de cette leçon.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <div className="w-32">
                  <Label htmlFor={`${prefix}-type`} className="sr-only">
                    Type de la {lessonLabel}
                  </Label>
                  <Controller
                    control={control}
                    name={`modules.${index}.lessons.${li}.type`}
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id={`${prefix}-type`} ref={field.ref}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LESSON_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                              {LESSON_TYPE_LABELS[t]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="w-24">
                  <Label htmlFor={`${prefix}-duration`} className="sr-only">
                    Durée en minutes de la {lessonLabel}
                  </Label>
                  <div className="relative">
                    <Input
                      id={`${prefix}-duration`}
                      inputMode="numeric"
                      className="pr-10"
                      aria-invalid={Boolean(lessonErrors?.durationMin)}
                      {...register(`modules.${index}.lessons.${li}.durationMin`)}
                    />
                    <span
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground"
                      aria-hidden="true"
                    >
                      min
                    </span>
                  </div>
                  <ErrorText id={`${prefix}-duration-error`} message={lessonErrors?.durationMin?.message} />
                </div>
                <div className="flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-10 w-9"
                    aria-label={`Monter la ${lessonLabel}`}
                    disabled={li === 0}
                    onClick={() => lessons.move(li, li - 1)}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-10 w-9"
                    aria-label={`Descendre la ${lessonLabel}`}
                    disabled={li === lessons.fields.length - 1}
                    onClick={() => lessons.move(li, li + 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-10 w-9 hover:text-destructive-strong"
                    aria-label={`Supprimer la ${lessonLabel}`}
                    onClick={() => removeLesson(li)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={() => lessons.append({ title: "", type: "video", durationMin: 10 })}
        className="flex w-full items-center justify-center gap-2 border-t border-border p-3 text-sm font-medium text-primary hover:bg-secondary/40 focus-visible:bg-secondary focus-visible:outline-none"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Ajouter une leçon au {moduleLabel}
      </button>
    </li>
  );
}
