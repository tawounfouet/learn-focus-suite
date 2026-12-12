import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useForm, useWatch, type Control, type FieldValues } from "react-hook-form";
import type { Editor, JSONContent } from "@tiptap/react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ExternalLink, Save } from "lucide-react";
import { QueryState } from "@/components/common/QueryState";
import { UnsavedChangesGuard } from "@/components/common/UnsavedChangesGuard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ResourceDraft, StudioLesson } from "@/data/api";
import type { LessonAccess, LessonType, QuizQuestion } from "@/domain/types";
import { LESSON_TYPE_LABELS } from "@/domain/labels";
import { useSaveStudioLesson, useStudioLesson } from "@/hooks/queries";
import { blocksToDoc, docToBlocks } from "@/lib/content/tiptap";
import { errorMessage } from "@/lib/errors";
import { isLiveApi } from "@/lib/runtime";
import { LessonResourcesField } from "@/pages/instructor/LessonResourcesField";
import { LessonVideoField } from "@/pages/instructor/LessonVideoField";
import { LessonContentEditor } from "./editor/LessonContentEditor";
import { applySavedImageKeys } from "./editor/sync";
import { QuizBuilder } from "./QuizBuilder";
import { newQuestion, quizErrors } from "./quiz";

const AUTOSAVE_MS = 30_000;
const LESSON_TYPES: LessonType[] = ["video", "reading", "quiz", "exercise"];

interface MetaValues {
  lesson: {
    title: string;
    type: LessonType;
    access: LessonAccess;
    durationMin: number;
    summary: string;
    videoId?: string | null;
    video?: StudioLesson["lesson"]["video"];
    resources: ResourceDraft[];
  };
}

type SaveState =
  { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "error"; message: string };

export default function LessonEditor() {
  const { lessonId } = useParams();
  const query = useStudioLesson(lessonId);
  return (
    <QueryState query={query}>
      {(data) => <LessonEditorForm key={data.lesson.id} initial={data} />}
    </QueryState>
  );
}

function metaOf(lesson: StudioLesson["lesson"]): MetaValues {
  return {
    lesson: {
      title: lesson.title,
      type: lesson.type,
      access: lesson.access,
      durationMin: lesson.durationMin,
      summary: lesson.summary,
      videoId: lesson.videoId ?? null,
      video: lesson.video ?? null,
      resources: lesson.resources,
    },
  };
}

function LessonEditorForm({ initial }: { initial: StudioLesson }) {
  const id = useId();
  const navigate = useNavigate();
  const save = useSaveStudioLesson();
  const [context, setContext] = useState(initial);
  const { control, register, getValues, setValue, watch, formState } = useForm<MetaValues>({
    defaultValues: metaOf(initial.lesson),
  });
  const type = useWatch({ control, name: "lesson.type" });
  const title = useWatch({ control, name: "lesson.title" });
  const access = useWatch({ control, name: "lesson.access" });

  const docRef = useRef<JSONContent>(blocksToDoc(initial.lesson.content));
  const editorRef = useRef<Editor | null>(null);
  const [quiz, setQuiz] = useState<QuizQuestion[]>(initial.lesson.quiz);
  const [quizShowErrors, setQuizShowErrors] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });

  // Toute modification incrémente la version ; « enregistré » = version enregistrée atteinte.
  const [version, setVersion] = useState(0);
  const [savedVersion, setSavedVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const dirty = version !== savedVersion;
  const errors = useMemo(() => (quizShowErrors ? quizErrors(quiz) : {}), [quiz, quizShowErrors]);

  useEffect(() => {
    const sub = watch(() => bump());
    return () => sub.unsubscribe();
  }, [watch, bump]);

  const savingRef = useRef(false);
  const doSave = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}): Promise<boolean> => {
      if (savingRef.current) return false;
      const meta = getValues("lesson");
      const blocks = docToBlocks(docRef.current);
      if (meta.title.trim().length < 3) {
        setTitleError("Titre trop court (3 caractères minimum).");
        if (!silent) toast.error("Enregistrement impossible", { description: "Le titre est trop court." });
        return false;
      }
      setTitleError(null);
      if (blocks.some((b) => b.type === "image" && !b.alt)) {
        if (!silent)
          toast.error("Enregistrement impossible", {
            description: "Une image n'a pas de texte alternatif : sélectionnez-la puis « Modifier l'image ».",
          });
        return false;
      }
      if (Object.keys(quizErrors(quiz)).length > 0) {
        setQuizShowErrors(true);
        if (!silent)
          toast.error("Enregistrement impossible", { description: "Complétez les questions du quiz." });
        return false;
      }
      const atVersion = version;
      savingRef.current = true;
      setSaveState({ kind: "saving" });
      try {
        const saved = await save.mutateAsync({
          lessonId: initial.lesson.id,
          data: {
            title: meta.title.trim(),
            type: meta.type,
            access: meta.access,
            durationMin: Number(meta.durationMin) || 1,
            summary: meta.summary,
            content: blocks,
            quiz,
            resources: meta.resources ?? [],
            videoId: meta.videoId ?? null,
          },
        });
        // Les éléments créés reçoivent leur identifiant, sans remonter les composants.
        if (editorRef.current) applySavedImageKeys(editorRef.current, saved.lesson.content);
        setQuiz((current) =>
          current.map((q, i) =>
            q.id.startsWith("new-") && saved.lesson.quiz[i] ? { ...q, id: saved.lesson.quiz[i].id } : q,
          ),
        );
        saved.lesson.resources.forEach((r, i) => {
          if (!getValues(`lesson.resources.${i}.id`) && r.id) {
            setValue(`lesson.resources.${i}.id`, r.id);
            setValue(`lesson.resources.${i}.uploadId`, undefined);
            setValue(`lesson.resources.${i}.hasFile`, r.hasFile);
          }
        });
        setContext(saved);
        setSavedVersion((v) => Math.max(v, atVersion));
        setSaveState({ kind: "saved", at: new Date() });
        return true;
      } catch (e) {
        setSaveState({ kind: "error", message: errorMessage(e) });
        if (!silent) toast.error("Enregistrement impossible", { description: errorMessage(e) });
        return false;
      } finally {
        savingRef.current = false;
      }
    },
    [getValues, setValue, initial.lesson.id, quiz, save, version],
  );

  // Sauvegarde automatique, 30 secondes après la dernière modification.
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => void doSave({ silent: true }), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [dirty, version, doSave]);

  // Ctrl+S (ou Cmd+S) : enregistrer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void doSave();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doSave]);

  const goTo = async (lessonId: string | null) => {
    if (!lessonId) return;
    if (dirty && !(await doSave())) return;
    navigate(`/studio/lessons/${lessonId}`);
  };

  const openPreview = async () => {
    const preview = window.open("about:blank", "_blank");
    if (dirty && !(await doSave())) {
      preview?.close();
      return;
    }
    if (preview) {
      preview.opener = null;
      preview.location.href = `/studio/lessons/${initial.lesson.id}/preview`;
    }
  };

  const status =
    saveState.kind === "saving"
      ? "Enregistrement…"
      : dirty
        ? saveState.kind === "error"
          ? `Échec de l'enregistrement : ${saveState.message}`
          : "Modifications non enregistrées"
        : saveState.kind === "saved"
          ? `Enregistré à ${saveState.at.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
          : "Aucune modification";

  const course = context.course;
  const inReview = course.status === "review";

  return (
    <>
      <UnsavedChangesGuard when={dirty && saveState.kind !== "saving"} />
      <nav aria-label="Fil d'Ariane" className="mb-4 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link to="/instructor/courses" className="hover:underline">
              Mes cours
            </Link>
            <span aria-hidden="true"> › </span>
          </li>
          <li>
            <Link to={`/instructor/courses/${course.id}/edit`} className="hover:underline">
              {course.title}
            </Link>
            <span aria-hidden="true"> › </span>
          </li>
          <li>
            Module {context.module.position} : {context.module.title}
            <span aria-hidden="true"> › </span>
          </li>
          <li aria-current="page">Leçon {context.position}</li>
        </ol>
      </nav>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Modifier la leçon</h1>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite" id={`${id}-status`}>
            {status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void openPreview()}>
            <ExternalLink aria-hidden="true" />
            Aperçu<span className="sr-only"> (nouvel onglet)</span>
          </Button>
          <Button
            type="button"
            onClick={() => void doSave().then((ok) => ok && toast.success("Leçon enregistrée"))}
            disabled={saveState.kind === "saving" || inReview}
            aria-describedby={`${id}-status`}
          >
            <Save aria-hidden="true" />
            Enregistrer
          </Button>
        </div>
      </div>

      {inReview && (
        <p role="status" className="mb-6 rounded-lg bg-secondary p-4 text-sm text-foreground">
          Ce cours est en cours de modération : vous pourrez modifier ses leçons après la décision.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <div>
            <Label htmlFor={`${id}-title`}>Titre de la leçon</Label>
            <Input
              id={`${id}-title`}
              className="mt-1.5 text-lg"
              maxLength={120}
              aria-invalid={Boolean(titleError)}
              aria-describedby={titleError ? `${id}-title-error` : undefined}
              {...register("lesson.title")}
            />
            {titleError && (
              <p id={`${id}-title-error`} className="mt-1 text-sm text-destructive-strong">
                {titleError}
              </p>
            )}
          </div>

          <section aria-labelledby={`${id}-content`}>
            <h2 id={`${id}-content`} className="mb-2 font-semibold text-foreground">
              {type === "quiz" ? "Introduction du quiz (facultative)" : "Contenu"}
            </h2>
            <LessonContentEditor
              initialBlocks={initial.lesson.content}
              label={type === "quiz" ? "Introduction du quiz" : `Contenu de la leçon « ${title} »`}
              onReady={(editor) => {
                editorRef.current = editor;
              }}
              onChange={(doc) => {
                docRef.current = doc;
                bump();
              }}
            />
          </section>

          {(type === "quiz" || quiz.length > 0) && (
            <section aria-labelledby={`${id}-quiz`}>
              <h2 id={`${id}-quiz`} className="mb-2 font-semibold text-foreground">
                Questions du quiz
              </h2>
              <QuizBuilder
                questions={quiz}
                errors={errors}
                onChange={(next) => {
                  setQuiz(next);
                  bump();
                }}
              />
            </section>
          )}

          <nav
            aria-label="Leçons voisines"
            className="flex flex-wrap justify-between gap-2 border-t border-border pt-4"
          >
            <Button
              type="button"
              variant="ghost"
              disabled={!context.previousLessonId}
              onClick={() => void goTo(context.previousLessonId)}
            >
              <ArrowLeft aria-hidden="true" />
              Leçon précédente
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!context.nextLessonId}
              onClick={() => void goTo(context.nextLessonId)}
            >
              Leçon suivante
              <ArrowRight aria-hidden="true" />
            </Button>
          </nav>
        </div>

        <aside aria-label="Réglages de la leçon" className="space-y-6">
          <section className="card-flat space-y-4 p-4">
            <h2 className="font-semibold text-foreground">Réglages</h2>
            <div>
              <Label htmlFor={`${id}-type`}>Type</Label>
              <Select
                value={type}
                onValueChange={(v) => {
                  setValue("lesson.type", v as LessonType, { shouldDirty: true });
                  if (v === "quiz" && quiz.length === 0) setQuiz([newQuestion()]);
                }}
              >
                <SelectTrigger id={`${id}-type`} className="mt-1.5">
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
            </div>
            <div>
              <Label htmlFor={`${id}-duration`}>Durée (minutes)</Label>
              <Input
                id={`${id}-duration`}
                type="number"
                min={1}
                max={600}
                className="mt-1.5"
                {...register("lesson.durationMin", { valueAsNumber: true })}
              />
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-foreground">Accès</legend>
              <RadioGroup
                className="mt-2"
                value={access}
                onValueChange={(v) => setValue("lesson.access", v as LessonAccess, { shouldDirty: true })}
              >
                <Label htmlFor={`${id}-enrolled`} className="flex items-center gap-2 font-normal">
                  <RadioGroupItem id={`${id}-enrolled`} value="enrolled" />
                  Réservée aux inscrits
                </Label>
                <Label htmlFor={`${id}-public`} className="flex items-center gap-2 font-normal">
                  <RadioGroupItem id={`${id}-public`} value="public" />
                  Aperçu gratuit (visible sans inscription)
                </Label>
              </RadioGroup>
            </fieldset>
            <div>
              <Label htmlFor={`${id}-summary`}>Résumé</Label>
              <Textarea
                id={`${id}-summary`}
                rows={3}
                maxLength={500}
                className="mt-1.5"
                {...register("lesson.summary")}
              />
              <p className="mt-1 text-xs text-muted-foreground">Affiché dans le programme du cours.</p>
            </div>
          </section>

          {isLiveApi && type === "video" && (
            <section className="card-flat p-4">
              <h2 className="font-semibold text-foreground">Vidéo</h2>
              <LessonVideoField
                control={control as unknown as Control<FieldValues>}
                name="lesson"
                lessonLabel="leçon"
              />
            </section>
          )}

          <section className="card-flat p-4">
            <h2 className="font-semibold text-foreground">Fichiers et liens</h2>
            <LessonResourcesField
              control={control as unknown as Control<FieldValues>}
              name="lesson"
              lessonLabel="leçon"
            />
          </section>
          {formState.errors.lesson && (
            <p role="alert" className="text-sm text-destructive-strong">
              Vérifiez les réglages de la leçon.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
