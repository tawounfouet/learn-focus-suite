/**
 * Extensions TipTap de l'éditeur de leçon : uniquement les blocs et mises en forme que le format
 * stocké connaît (voir `lib/content/tiptap.ts` et l'API, `catalog/content.py`).
 */
import { mergeAttributes, Node, type Extensions } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";

const ALLOWED_LINK = /^(https:\/\/|mailto:)/i;

/** Encadré (information, astuce, attention) : un paragraphe mis en évidence. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "paragraph",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (el) => el.getAttribute("data-variant") ?? "info",
        renderHTML: (attrs) => ({ "data-variant": attrs.variant }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-callout": "", class: "lh-callout" }), 0];
  },
});

/** Image déposée : non modifiable dans le texte ; texte alternatif et légende par une fenêtre. */
export const LessonImage = Node.create({
  name: "lessonImage",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      url: { default: null },
      key: { default: null },
      uploadId: { default: null },
      alt: { default: "" },
      caption: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: "figure[data-lesson-image]" }];
  },
  renderHTML({ node }) {
    const { url, alt, caption } = node.attrs as { url: string | null; alt: string; caption: string };
    const missing = !alt.trim();
    return [
      "figure",
      { "data-lesson-image": "", class: "lh-image", ...(missing ? { "data-missing-alt": "" } : {}) },
      ["img", { src: url ?? "", alt }],
      [
        "figcaption",
        {},
        missing
          ? "Texte alternatif manquant : sélectionnez l'image puis « Modifier l'image »."
          : caption || `Texte alternatif : ${alt}`,
      ],
    ];
  },
});

/** Vidéo YouTube : un repère dans l'éditeur, rien n'est chargé depuis YouTube. */
export const YouTube = Node.create({
  name: "youtube",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { videoId: { default: null } };
  },
  parseHTML() {
    return [{ tag: "div[data-youtube]" }];
  },
  renderHTML({ node }) {
    return [
      "div",
      { "data-youtube": node.attrs.videoId as string, class: "lh-youtube" },
      `Vidéo YouTube · ${node.attrs.videoId as string}`,
    ];
  },
});

/** Pas de listes imbriquées : Tab quitte l'éditeur au lieu de décaler l'élément (pas de piège clavier). */
const FlatListItem = ListItem.extend({
  addKeyboardShortcuts() {
    return { Enter: () => this.editor.commands.splitListItem(this.name) };
  },
});

/** Tableau sans raccourcis Tab : on navigue avec les flèches, Tab sort de l'éditeur. */
const PlainTable = Table.extend({
  addKeyboardShortcuts() {
    return {};
  },
});

export function lessonExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      strike: false,
      underline: false,
      listItem: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: "https",
        protocols: ["https", "mailto"],
        isAllowedUri: (url) => ALLOWED_LINK.test(url),
        HTMLAttributes: { rel: "noopener noreferrer", target: null },
      },
    }),
    FlatListItem,
    Callout,
    LessonImage,
    YouTube,
    PlainTable.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
  ];
}
