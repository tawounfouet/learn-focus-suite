import type { Editor } from "@tiptap/react";
import type { ContentBlock } from "@/domain/types";

/** Remplace les dépôts par les clés renvoyées par l'API, sans toucher au reste du document. */
export function applySavedImageKeys(editor: Editor, saved: ContentBlock[]) {
  const keys = saved.filter((b) => b.type === "image").map((b) => (b.type === "image" ? b.key : undefined));
  let index = 0;
  const { tr } = editor.state;
  let changed = false;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "lessonImage") return;
    const key = keys[index++];
    if (node.attrs.uploadId && key) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, key, uploadId: null });
      changed = true;
    }
  });
  if (changed) {
    tr.setMeta("addToHistory", false);
    editor.view.dispatch(tr);
  }
}
