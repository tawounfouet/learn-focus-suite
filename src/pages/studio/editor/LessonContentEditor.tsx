import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import {
  Bold,
  Code,
  Code2,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Table2,
  Undo2,
  Youtube,
  MessageSquareWarning,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ContentBlock } from "@/domain/types";
import { blocksToDoc, youtubeId } from "@/lib/content/tiptap";
import { dataUrlToBlob, uploadFile } from "@/data/http/uploads";
import { errorMessage } from "@/lib/errors";
import { readImageFile } from "@/lib/image";
import { isLiveApi } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import { lessonExtensions } from "./extensions";

const LANGUAGES = [
  ["", "Texte brut"],
  ["python", "Python"],
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["bash", "Bash"],
  ["sql", "SQL"],
  ["html", "HTML"],
  ["css", "CSS"],
  ["json", "JSON"],
  ["yaml", "YAML"],
  ["java", "Java"],
  ["c", "C"],
  ["cpp", "C++"],
  ["go", "Go"],
  ["rust", "Rust"],
  ["php", "PHP"],
] as const;

const CALLOUT_VARIANTS = [
  ["info", "Information"],
  ["tip", "Astuce"],
  ["warning", "Attention"],
] as const;

/**
 * Barre d'outils au clavier (motif ARIA « toolbar ») : un seul arrêt de tabulation, puis les
 * flèches gauche et droite, Début et Fin, pour passer d'un bouton à l'autre.
 */
function Toolbar({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const controls = () =>
    Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not([disabled]), select") ?? []);
  useLayoutEffect(() => {
    const items = controls();
    if (!items.some((el) => el.tabIndex === 0)) items.forEach((el, i) => (el.tabIndex = i === 0 ? 0 : -1));
  });
  const onFocus = (e: React.FocusEvent) => {
    const items = controls();
    if (items.includes(e.target as HTMLElement))
      items.forEach((el) => (el.tabIndex = el === e.target ? 0 : -1));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLSelectElement && (e.key === "ArrowUp" || e.key === "ArrowDown")) return;
    const items = controls();
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    const next =
      e.key === "ArrowRight"
        ? (index + 1) % items.length
        : e.key === "ArrowLeft"
          ? (index - 1 + items.length) % items.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : -1;
    if (next >= 0) {
      e.preventDefault();
      items[next].focus();
    }
  };
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={label}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      className={cn("flex flex-wrap items-center gap-0.5", className)}
    >
      {children}
    </div>
  );
}

function ToolButton({
  label,
  icon: Icon,
  onClick,
  active,
  disabled,
  shortcut,
}: {
  label: string;
  icon: typeof Bold;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  shortcut?: string;
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="icon"
      className="h-9 w-9"
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      aria-keyshortcuts={shortcut}
      title={shortcut ? `${label} (${shortcut.replace("Control", "Ctrl")})` : label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // garde la sélection dans l'éditeur
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

function Separator() {
  return <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />;
}

type DialogKind = "link" | "image" | "editImage" | "youtube" | null;

/**
 * Avant une insertion : si une image ou une vidéo est sélectionnée, place le curseur dans un
 * paragraphe juste après elle (sinon l'insertion la remplacerait).
 */
function leaveAtom(editor: Editor) {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && selection.node.isAtom) {
    const after = selection.to;
    editor
      .chain()
      .insertContentAt(after, { type: "paragraph" })
      .setTextSelection(after + 1)
      .run();
  }
}

export function LessonContentEditor({
  initialBlocks,
  onChange,
  onReady,
  label = "Contenu de la leçon",
}: {
  initialBlocks: ContentBlock[];
  onChange: (doc: JSONContent) => void;
  onReady?: (editor: Editor) => void;
  label?: string;
}) {
  const hintId = useId();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const editor = useEditor({
    extensions: lessonExtensions(),
    content: blocksToDoc(initialBlocks),
    immediatelyRender: true,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        "aria-describedby": hintId,
        class:
          "lh-editor prose prose-slate max-w-none dark:prose-invert min-h-[320px] px-4 py-3 focus:outline-none",
      },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
          setDialog("link");
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.getJSON()),
  });

  useEffect(() => {
    if (editor) onReady?.(editor);
  }, [editor, onReady]);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      callout: e.isActive("callout"),
      codeBlock: e.isActive("codeBlock"),
      table: e.isActive("table"),
      image: e.isActive("lessonImage"),
      youtube: e.isActive("youtube"),
      language: (e.getAttributes("codeBlock").language as string | null) ?? "",
      variant: (e.getAttributes("callout").variant as string | undefined) ?? "info",
      headerRow: e.isActive("tableHeader"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  if (!editor || !state) return null;
  const chain = () => {
    leaveAtom(editor);
    return editor.chain().focus();
  };

  return (
    <div className="rounded-lg border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
      <div className="sticky top-0 z-10 space-y-1 rounded-t-lg border-b border-border bg-background p-1">
        <Toolbar label="Mise en forme du contenu">
          <ToolButton
            label="Titre"
            icon={Heading2}
            active={state.h2}
            onClick={() => chain().toggleHeading({ level: 2 }).run()}
          />
          <ToolButton
            label="Sous-titre"
            icon={Heading3}
            active={state.h3}
            onClick={() => chain().toggleHeading({ level: 3 }).run()}
          />
          <Separator />
          <ToolButton
            label="Gras"
            icon={Bold}
            shortcut="Control+B"
            active={state.bold}
            onClick={() => chain().toggleBold().run()}
          />
          <ToolButton
            label="Italique"
            icon={Italic}
            shortcut="Control+I"
            active={state.italic}
            onClick={() => chain().toggleItalic().run()}
          />
          <ToolButton
            label="Code dans le texte"
            icon={Code}
            shortcut="Control+E"
            active={state.code}
            onClick={() => chain().toggleCode().run()}
          />
          <ToolButton
            label="Lien"
            icon={Link2}
            shortcut="Control+K"
            active={state.link}
            onClick={() => setDialog("link")}
          />
          <Separator />
          <ToolButton
            label="Liste à puces"
            icon={List}
            active={state.bullet}
            onClick={() => chain().toggleBulletList().run()}
          />
          <ToolButton
            label="Liste numérotée"
            icon={ListOrdered}
            active={state.ordered}
            onClick={() => chain().toggleOrderedList().run()}
          />
          <ToolButton
            label="Citation"
            icon={Quote}
            active={state.quote}
            onClick={() => chain().toggleBlockquote().run()}
          />
          <ToolButton
            label="Encadré"
            icon={MessageSquareWarning}
            active={state.callout}
            onClick={() => (state.callout ? chain().lift("callout").run() : chain().wrapIn("callout").run())}
          />
          <ToolButton
            label="Bloc de code"
            icon={Code2}
            active={state.codeBlock}
            onClick={() => chain().toggleCodeBlock().run()}
          />
          <Separator />
          <ToolButton label="Image" icon={ImagePlus} onClick={() => setDialog("image")} />
          <ToolButton label="Vidéo YouTube" icon={Youtube} onClick={() => setDialog("youtube")} />
          <ToolButton
            label="Tableau"
            icon={Table2}
            disabled={state.table}
            onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          />
          <ToolButton label="Séparateur" icon={Minus} onClick={() => chain().setHorizontalRule().run()} />
          <Separator />
          <ToolButton
            label="Annuler"
            icon={Undo2}
            shortcut="Control+Z"
            disabled={!state.canUndo}
            onClick={() => chain().undo().run()}
          />
          <ToolButton
            label="Rétablir"
            icon={Redo2}
            shortcut="Control+Shift+Z"
            disabled={!state.canRedo}
            onClick={() => chain().redo().run()}
          />
        </Toolbar>

        {(state.table || state.codeBlock || state.callout || state.image || state.youtube) && (
          <Toolbar label="Options du bloc" className="border-t border-border pt-1 text-sm">
            {state.table && (
              <>
                <Button type="button" variant="ghost" size="sm" onClick={() => chain().addRowAfter().run()}>
                  Ajouter une ligne
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => chain().addColumnAfter().run()}
                >
                  Ajouter une colonne
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => chain().deleteRow().run()}>
                  Supprimer la ligne
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => chain().deleteColumn().run()}>
                  Supprimer la colonne
                </Button>
                <Button
                  type="button"
                  variant={state.headerRow ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={state.headerRow}
                  onClick={() => chain().toggleHeaderRow().run()}
                >
                  Ligne d'en-tête
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => chain().deleteTable().run()}>
                  Supprimer le tableau
                </Button>
              </>
            )}
            {state.codeBlock && (
              <label className="flex items-center gap-2 px-2">
                <span>Langage</span>
                <select
                  className="h-8 rounded-md border border-input bg-background px-2"
                  value={state.language}
                  onChange={(e) =>
                    chain()
                      .updateAttributes("codeBlock", { language: e.target.value || null })
                      .run()
                  }
                >
                  {LANGUAGES.map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {state.callout && (
              <label className="flex items-center gap-2 px-2">
                <span>Type d'encadré</span>
                <select
                  className="h-8 rounded-md border border-input bg-background px-2"
                  value={state.variant}
                  onChange={(e) => chain().updateAttributes("callout", { variant: e.target.value }).run()}
                >
                  {CALLOUT_VARIANTS.map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {state.image && (
              <>
                <Button type="button" variant="ghost" size="sm" onClick={() => setDialog("editImage")}>
                  Modifier l'image
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => editor.chain().focus().deleteSelection().run()}
                >
                  Supprimer l'image
                </Button>
              </>
            )}
            {state.youtube && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => editor.chain().focus().deleteSelection().run()}
              >
                Supprimer la vidéo
              </Button>
            )}
          </Toolbar>
        )}
      </div>
      <EditorContent editor={editor} />
      <p id={hintId} className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
        Ctrl+B gras, Ctrl+I italique, Ctrl+K lien, Ctrl+Z annuler. Tab quitte l'éditeur ; dans un tableau, les
        flèches passent d'une cellule à l'autre.
      </p>

      <LinkDialog editor={editor} open={dialog === "link"} onClose={() => setDialog(null)} />
      <ImageDialog editor={editor} open={dialog === "image"} onClose={() => setDialog(null)} />
      <EditImageDialog editor={editor} open={dialog === "editImage"} onClose={() => setDialog(null)} />
      <YouTubeDialog editor={editor} open={dialog === "youtube"} onClose={() => setDialog(null)} />
    </div>
  );
}

// ---------- Fenêtres ----------

interface DialogProps {
  editor: Editor;
  open: boolean;
  onClose: () => void;
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p id={id} role="alert" className="mt-1 text-sm text-destructive-strong">
      {message}
    </p>
  ) : null;
}

function LinkDialog({ editor, open, onClose }: DialogProps) {
  const id = useId();
  const [href, setHref] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setHref((editor.getAttributes("link").href as string | undefined) ?? "https://");
      setError(null);
    }
  }, [open, editor]);
  const apply = () => {
    const value = href.trim();
    if (!/^(https:\/\/\S+\.\S+|mailto:\S+@\S+)$/.test(value)) {
      setError("Saisissez une adresse commençant par https:// ou mailto:.");
      return;
    }
    const { empty } = editor.state.selection;
    if (empty && !editor.isActive("link")) {
      editor
        .chain()
        .focus()
        .insertContent({ type: "text", text: value, marks: [{ type: "link", attrs: { href: value } }] })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: value }).run();
    }
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Lien</DialogTitle>
          <DialogDescription>
            Adresse https:// ou mailto:. Sans texte sélectionné, l'adresse est insérée.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor={`${id}-href`}>Adresse du lien</Label>
            <Input
              id={`${id}-href`}
              type="url"
              className="mt-1.5"
              value={href}
              onChange={(e) => {
                setHref(e.target.value);
                setError(null);
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            <FieldError id={`${id}-error`} message={error} />
          </div>
          <DialogFooter>
            {editor.isActive("link") && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  editor.chain().focus().extendMarkRange("link").unsetLink().run();
                  onClose();
                }}
              >
                Retirer le lien
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit">Appliquer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImageDialog({ editor, open, onClose }: DialogProps) {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [errors, setErrors] = useState<{ file?: string; alt?: string }>({});
  const [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    if (open) {
      setFile(null);
      setAlt("");
      setCaption("");
      setErrors({});
      setProgress(null);
    }
  }, [open]);
  const insert = async () => {
    const next: typeof errors = {};
    if (!file) next.file = "Choisissez une image (PNG, JPEG ou WebP, 5 Mo au plus).";
    if (!alt.trim()) next.alt = "Décrivez l'image pour les personnes qui ne la voient pas.";
    setErrors(next);
    if (!file || next.alt) return;
    try {
      setProgress(0);
      const url = await readImageFile(file, 1600);
      let uploadId: string | null = null;
      if (isLiveApi) uploadId = await uploadFile(dataUrlToBlob(url), "image", file.name, setProgress);
      leaveAtom(editor);
      editor
        .chain()
        .focus()
        .insertContent({
          type: "lessonImage",
          attrs: { url, uploadId, key: null, alt: alt.trim(), caption: caption.trim() },
        })
        .run();
      onClose();
    } catch (e) {
      setProgress(null);
      setErrors({ file: errorMessage(e) });
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && progress === null && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insérer une image</DialogTitle>
          <DialogDescription>L'image est réduite à 1 600 pixels au plus avant l'envoi.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void insert();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor={`${id}-file`}>Image</Label>
            <input
              id={`${id}-file`}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="mt-1.5 block w-full text-sm"
              aria-invalid={Boolean(errors.file)}
              aria-describedby={errors.file ? `${id}-file-error` : undefined}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <FieldError id={`${id}-file-error`} message={errors.file ?? null} />
          </div>
          <div>
            <Label htmlFor={`${id}-alt`}>Texte alternatif (obligatoire)</Label>
            <Input
              id={`${id}-alt`}
              className="mt-1.5"
              value={alt}
              maxLength={300}
              onChange={(e) => setAlt(e.target.value)}
              aria-invalid={Boolean(errors.alt)}
              aria-describedby={errors.alt ? `${id}-alt-error` : undefined}
            />
            <FieldError id={`${id}-alt-error`} message={errors.alt ?? null} />
          </div>
          <div>
            <Label htmlFor={`${id}-caption`}>Légende (facultative)</Label>
            <Input
              id={`${id}-caption`}
              className="mt-1.5"
              value={caption}
              maxLength={300}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          {progress !== null && (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Envoi : {Math.round(progress * 100)}
              {" "}%
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={progress !== null}>
              Annuler
            </Button>
            <Button type="submit" disabled={progress !== null}>
              Insérer l'image
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditImageDialog({ editor, open, onClose }: DialogProps) {
  const id = useId();
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      const attrs = editor.getAttributes("lessonImage");
      setAlt((attrs.alt as string) ?? "");
      setCaption((attrs.caption as string) ?? "");
      setError(null);
    }
  }, [open, editor]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifier l'image</DialogTitle>
          <DialogDescription>Le texte alternatif décrit l'image pour les lecteurs d'écran.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!alt.trim()) {
              setError("Décrivez l'image pour les personnes qui ne la voient pas.");
              return;
            }
            editor
              .chain()
              .focus()
              .updateAttributes("lessonImage", { alt: alt.trim(), caption: caption.trim() })
              .run();
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor={`${id}-alt`}>Texte alternatif (obligatoire)</Label>
            <Input
              id={`${id}-alt`}
              className="mt-1.5"
              value={alt}
              maxLength={300}
              onChange={(e) => setAlt(e.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            <FieldError id={`${id}-error`} message={error} />
          </div>
          <div>
            <Label htmlFor={`${id}-caption`}>Légende (facultative)</Label>
            <Input
              id={`${id}-caption`}
              className="mt-1.5"
              value={caption}
              maxLength={300}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit">Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function YouTubeDialog({ editor, open, onClose }: DialogProps) {
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setValue("");
      setError(null);
    }
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insérer une vidéo YouTube</DialogTitle>
          <DialogDescription>
            Les apprenants lancent la vidéo d'un clic ; rien n'est chargé depuis YouTube avant.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const videoId = youtubeId(value);
            if (!videoId) {
              setError("Adresse YouTube non reconnue (youtube.com/watch?v=…, youtu.be/…).");
              return;
            }
            leaveAtom(editor);
            editor.chain().focus().insertContent({ type: "youtube", attrs: { videoId } }).run();
            toast.success("Vidéo insérée");
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor={`${id}-url`}>Adresse de la vidéo</Label>
            <Input
              id={`${id}-url`}
              className="mt-1.5"
              value={value}
              placeholder="https://www.youtube.com/watch?v=…"
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            <FieldError id={`${id}-error`} message={error} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit">Insérer la vidéo</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
