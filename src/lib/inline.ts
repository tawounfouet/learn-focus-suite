/**
 * Balisage restreint du texte des leçons (docs/STUDIO.md, section 4.4) : **gras**, *italique*,
 * `code` et [lien](https://…). Pas de HTML : le texte est découpé en segments mis en forme, puis
 * affiché en éléments React. `\` échappe un caractère spécial (`\*`, `` \` ``, `\[`, `\]`, `\\`).
 */

export type InlineMark =
  { type: "bold" } | { type: "italic" } | { type: "code" } | { type: "link"; href: string };

export interface InlineRun {
  text: string;
  marks: InlineMark[];
}

const SPECIAL = /([\\*`[\]])/g;
const MARK_ORDER = { link: 0, bold: 1, italic: 2, code: 3 } as const;

/** Liens acceptés à l'affichage (l'API n'accepte que https et mailto). */
export function safeHref(href: string): string | null {
  return /^(https?:\/\/|mailto:)/i.test(href) ? href : null;
}

function sortMarks(marks: InlineMark[]): InlineMark[] {
  return [...marks].sort((a, b) => MARK_ORDER[a.type] - MARK_ORDER[b.type]);
}

function sameMarks(a: InlineMark[], b: InlineMark[]): boolean {
  if (a.length !== b.length) return false;
  const key = (m: InlineMark) => (m.type === "link" ? `link:${m.href}` : m.type);
  const left = a.map(key).sort();
  const right = b.map(key).sort();
  return left.every((k, i) => k === right[i]);
}

/** Fusionne les segments voisins de même mise en forme et retire les segments vides. */
export function normalizeRuns(runs: InlineRun[]): InlineRun[] {
  const out: InlineRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = out.at(-1);
    if (last && sameMarks(last.marks, run.marks)) last.text += run.text;
    else out.push({ text: run.text, marks: sortMarks(run.marks) });
  }
  return out;
}

// ---------- Lecture ----------

interface Opener {
  id: number;
  type: "bold" | "italic";
  /** Position du segment au moment de l'ouverture, pour rendre le délimiteur s'il reste ouvert. */
  at: number;
  /** Marques actives à l'ouverture. */
  outer: number[];
}

interface Token {
  text: string;
  open: number[];
  extra: InlineMark[];
}

export function parseInline(source: string, inherited: InlineMark[] = []): InlineRun[] {
  const tokens: Token[] = [];
  const stack: Opener[] = [];
  const kinds = new Map<number, "bold" | "italic">();
  let nextId = 0;
  let buffer = "";

  const active = () => stack.map((s) => s.id);
  const flush = () => {
    if (buffer) tokens.push({ text: buffer, open: active(), extra: [] });
    buffer = "";
  };

  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === "\\" && i + 1 < source.length && /[\\*`[\]]/.test(source[i + 1])) {
      buffer += source[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      const end = source.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        tokens.push({ text: source.slice(i + 1, end), open: active(), extra: [{ type: "code" }] });
        i = end + 1;
        continue;
      }
    }
    if (ch === "[") {
      const link = matchLink(source, i);
      if (link) {
        flush();
        for (const run of parseInline(link.label)) {
          tokens.push({
            text: run.text,
            open: active(),
            extra: [...run.marks, { type: "link", href: link.href }],
          });
        }
        i = link.end;
        continue;
      }
    }
    if (ch === "*") {
      let n = 0;
      while (source[i + n] === "*") n += 1;
      flush();
      while (n > 0) {
        const top = stack.at(-1);
        if (top?.type === "italic") {
          stack.pop();
          n -= 1;
        } else if (top?.type === "bold" && n >= 2) {
          stack.pop();
          n -= 2;
        } else if (n >= 2 && !stack.some((s) => s.type === "bold")) {
          const id = nextId++;
          kinds.set(id, "bold");
          stack.push({ id, type: "bold", at: tokens.length, outer: active() });
          n -= 2;
        } else if (!stack.some((s) => s.type === "italic")) {
          const id = nextId++;
          kinds.set(id, "italic");
          stack.push({ id, type: "italic", at: tokens.length, outer: active() });
          n -= 1;
        } else {
          tokens.push({ text: "*", open: active(), extra: [] });
          n -= 1;
        }
      }
      i += source.slice(i).match(/^\*+/)?.[0].length ?? 1;
      continue;
    }
    buffer += ch;
    i += 1;
  }
  flush();

  // Délimiteurs restés ouverts : redeviennent du texte, sans mise en forme.
  const unclosed = new Set<number>();
  for (const opener of [...stack].reverse()) {
    unclosed.add(opener.id);
    tokens.splice(opener.at, 0, {
      text: opener.type === "bold" ? "**" : "*",
      open: opener.outer,
      extra: [],
    });
  }
  return normalizeRuns(
    tokens.map((t) => ({
      text: t.text,
      marks: [
        ...inherited,
        ...t.open.filter((id) => !unclosed.has(id)).map((id) => ({ type: kinds.get(id)! }) as InlineMark),
        ...t.extra,
      ],
    })),
  );
}

function matchLink(source: string, start: number): { label: string; href: string; end: number } | null {
  let depth = 0;
  for (let j = start; j < source.length; j += 1) {
    const ch = source[j];
    if (ch === "\\") {
      j += 1;
      continue;
    }
    if (ch === "[") depth += 1;
    if (ch === "]") {
      depth -= 1;
      if (depth === 0) {
        const rest = source.slice(j + 1).match(/^\(([^)\s]+)\)/);
        if (!rest) return null;
        return { label: source.slice(start + 1, j), href: rest[1], end: j + 1 + rest[0].length };
      }
    }
  }
  return null;
}

// ---------- Écriture ----------

export function escapeInline(text: string): string {
  return text.replace(SPECIAL, "\\$1");
}

function has(run: InlineRun, type: InlineMark["type"]): boolean {
  return run.marks.some((m) => m.type === type);
}

function hrefOf(run: InlineRun): string | null {
  const link = run.marks.find((m) => m.type === "link");
  return link?.type === "link" ? link.href : null;
}

function groupBy<T>(items: T[], key: (item: T) => string | boolean | null): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && key(last[0]) === key(item)) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

function writeCode(runs: InlineRun[]): string {
  return runs
    .map((r) => (has(r, "code") && !r.text.includes("`") ? `\`${r.text}\`` : escapeInline(r.text)))
    .join("");
}

function writeItalic(runs: InlineRun[]): string {
  return groupBy(runs, (r) => has(r, "italic"))
    .map((g) => (has(g[0], "italic") ? `*${writeCode(g)}*` : writeCode(g)))
    .join("");
}

function writeBold(runs: InlineRun[]): string {
  return groupBy(runs, (r) => has(r, "bold"))
    .map((g) => (has(g[0], "bold") ? `**${writeItalic(g)}**` : writeItalic(g)))
    .join("");
}

/** Segments mis en forme → balisage. Inverse de `parseInline` pour tout texte qu'il produit. */
export function serializeInline(runs: InlineRun[]): string {
  return groupBy(normalizeRuns(runs), hrefOf)
    .map((g) => {
      const href = hrefOf(g[0]);
      if (!href) return writeBold(g);
      const encoded = href.replace(/\)/g, "%29").replace(/\s/g, "%20");
      return `[${writeBold(g)}](${encoded})`;
    })
    .join("");
}

/** Texte sans balisage (lecteurs d'écran, résumés, recherche). */
export function plainInline(source: string): string {
  return parseInline(source)
    .map((r) => r.text)
    .join("");
}
