/**
 * Conversion entre nos blocs de contenu (format stocké, validé par l'API) et le document de
 * l'éditeur TipTap. Le format stocké reste la référence : l'éditeur n'en est qu'une vue.
 */
import type { JSONContent } from "@tiptap/react";
import type { CalloutVariant, ContentBlock } from "@/domain/types";
import { parseInline, serializeInline, type InlineMark, type InlineRun } from "@/lib/inline";

// ---------- Blocs → document ----------

function inline(text: string): JSONContent[] | undefined {
  const nodes = parseInline(text).map((run) => ({
    type: "text",
    text: run.text,
    ...(run.marks.length
      ? {
          marks: run.marks.map((m) =>
            m.type === "link" ? { type: "link", attrs: { href: m.href } } : { type: m.type },
          ),
        }
      : {}),
  }));
  return nodes.length ? nodes : undefined;
}

function paragraph(text: string): JSONContent {
  const content = inline(text);
  return content ? { type: "paragraph", content } : { type: "paragraph" };
}

export function blocksToDoc(blocks: ContentBlock[]): JSONContent {
  const content: JSONContent[] = blocks.map((block): JSONContent => {
    switch (block.type) {
      case "heading":
        return { type: "heading", attrs: { level: block.level ?? 2 }, content: inline(block.text) };
      case "paragraph":
        return paragraph(block.text);
      case "list":
        return {
          type: block.ordered ? "orderedList" : "bulletList",
          content: block.items.map((item) => ({ type: "listItem", content: [paragraph(item)] })),
        };
      case "code":
        return {
          type: "codeBlock",
          attrs: { language: block.language || null },
          content: block.code ? [{ type: "text", text: block.code }] : undefined,
        };
      case "callout":
        return {
          type: "callout",
          attrs: { variant: block.variant ?? "info" },
          content: [paragraph(block.text)],
        };
      case "quote":
        return { type: "blockquote", content: [paragraph(block.text)] };
      case "divider":
        return { type: "horizontalRule" };
      case "table":
        return {
          type: "table",
          content: block.rows.map((row, r) => ({
            type: "tableRow",
            content: row.map((cell) => ({
              type: block.header !== false && r === 0 ? "tableHeader" : "tableCell",
              content: [paragraph(cell)],
            })),
          })),
        };
      case "image":
        return {
          type: "lessonImage",
          attrs: {
            url: block.url ?? null,
            key: block.key ?? null,
            uploadId: block.uploadId ?? null,
            alt: block.alt,
            caption: block.caption ?? "",
          },
        };
      case "embed":
        return { type: "youtube", attrs: { videoId: block.videoId } };
    }
  });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

// ---------- Document → blocs ----------

function marksOf(node: JSONContent): InlineMark[] {
  const marks: InlineMark[] = [];
  for (const m of node.marks ?? []) {
    if (m.type === "bold" || m.type === "italic" || m.type === "code") marks.push({ type: m.type });
    if (m.type === "link" && typeof m.attrs?.href === "string")
      marks.push({ type: "link", href: m.attrs.href });
  }
  return marks;
}

/** Texte au balisage restreint d'un nœud de texte (paragraphe, titre…). */
function textOf(node: JSONContent | undefined): string {
  const runs: InlineRun[] = [];
  for (const child of node?.content ?? []) {
    if (child.type === "text") runs.push({ text: child.text ?? "", marks: marksOf(child) });
    else if (child.type === "hardBreak") runs.push({ text: " ", marks: [] });
  }
  return serializeInline(runs).trim();
}

/** Texte de tous les paragraphes d'un conteneur (élément de liste, citation, cellule…), en une ligne. */
function joinedText(node: JSONContent): string {
  return (node.content ?? [])
    .filter((c) => c.type === "paragraph" || c.type === "heading")
    .map(textOf)
    .filter(Boolean)
    .join(" ");
}

/** Éléments d'une liste ; une liste imbriquée (collage) est aplatie. */
function listItems(list: JSONContent): string[] {
  const items: string[] = [];
  for (const item of list.content ?? []) {
    const text = joinedText(item);
    if (text) items.push(text);
    for (const child of item.content ?? []) {
      if (child.type === "bulletList" || child.type === "orderedList") items.push(...listItems(child));
    }
  }
  return items;
}

function plainText(node: JSONContent): string {
  return (node.content ?? []).map((c) => (c.type === "text" ? (c.text ?? "") : "\n")).join("");
}

export function docToBlocks(doc: JSONContent): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  for (const node of doc.content ?? []) {
    switch (node.type) {
      case "paragraph": {
        const text = textOf(node);
        if (text) blocks.push({ type: "paragraph", text });
        break;
      }
      case "heading": {
        const text = textOf(node);
        if (text) blocks.push({ type: "heading", text, level: node.attrs?.level === 3 ? 3 : 2 });
        break;
      }
      case "bulletList":
      case "orderedList": {
        const items = listItems(node);
        if (items.length) blocks.push({ type: "list", items, ordered: node.type === "orderedList" });
        break;
      }
      case "codeBlock": {
        const code = plainText(node);
        if (code.trim())
          blocks.push({ type: "code", language: String(node.attrs?.language ?? "").toLowerCase(), code });
        break;
      }
      case "callout": {
        const text = joinedText(node);
        const variant = (["info", "tip", "warning"] as const).includes(node.attrs?.variant)
          ? (node.attrs?.variant as CalloutVariant)
          : "info";
        if (text) blocks.push({ type: "callout", text, variant });
        break;
      }
      case "blockquote": {
        const text = joinedText(node);
        if (text) blocks.push({ type: "quote", text });
        break;
      }
      case "horizontalRule":
        blocks.push({ type: "divider" });
        break;
      case "table": {
        const rowsNodes = node.content ?? [];
        const rows = rowsNodes.map((row) => (row.content ?? []).map(joinedText));
        const width = Math.max(0, ...rows.map((r) => r.length));
        if (rows.length && width) {
          const header = (rowsNodes[0].content ?? []).every((c) => c.type === "tableHeader");
          blocks.push({
            type: "table",
            header,
            rows: rows.map((r) => [...r, ...Array<string>(width - r.length).fill("")]),
          });
        }
        break;
      }
      case "lessonImage": {
        const a = node.attrs ?? {};
        blocks.push({
          type: "image",
          alt: String(a.alt ?? "").trim(),
          caption: String(a.caption ?? "").trim(),
          ...(a.url ? { url: String(a.url) } : {}),
          ...(a.key ? { key: String(a.key) } : {}),
          ...(a.uploadId ? { uploadId: String(a.uploadId) } : {}),
        });
        break;
      }
      case "youtube":
        if (node.attrs?.videoId)
          blocks.push({ type: "embed", provider: "youtube", videoId: node.attrs.videoId });
        break;
    }
  }
  return blocks;
}

/** Identifiant d'une vidéo YouTube à partir de son adresse (ou de l'identifiant lui-même). */
export function youtubeId(input: string): string | null {
  const value = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = url.pathname.slice(1);
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ?? null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
