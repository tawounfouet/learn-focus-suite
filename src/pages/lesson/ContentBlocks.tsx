import { useState, type ReactNode } from "react";
import { AlertTriangle, Info, Lightbulb, Play } from "lucide-react";
import type { CalloutVariant, ContentBlock } from "@/domain/types";
import { parseInline, safeHref, type InlineRun } from "@/lib/inline";
import { cn } from "@/lib/utils";

/** Texte au balisage restreint (gras, italique, code, liens), rendu sans HTML brut. */
export function InlineText({ text }: { text: string }) {
  const runs = parseInline(text);
  const out: ReactNode[] = [];
  let i = 0;
  while (i < runs.length) {
    const href = linkOf(runs[i]);
    if (href === null) {
      out.push(<Styled key={i} run={runs[i]} />);
      i += 1;
      continue;
    }
    const group: InlineRun[] = [];
    const start = i;
    while (i < runs.length && linkOf(runs[i]) === href) group.push(runs[i++]);
    const safe = safeHref(href);
    const children = group.map((run, k) => <Styled key={k} run={run} />);
    out.push(
      safe ? (
        <a key={start} href={safe} target="_blank" rel="noopener noreferrer">
          {children}
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      ) : (
        <span key={start}>{children}</span>
      ),
    );
  }
  return <>{out}</>;
}

function linkOf(run: InlineRun): string | null {
  const link = run.marks.find((m) => m.type === "link");
  return link?.type === "link" ? link.href : null;
}

function Styled({ run }: { run: InlineRun }) {
  let node: ReactNode = run.text;
  if (run.marks.some((m) => m.type === "code")) node = <code>{node}</code>;
  if (run.marks.some((m) => m.type === "italic")) node = <em>{node}</em>;
  if (run.marks.some((m) => m.type === "bold")) node = <strong>{node}</strong>;
  return <>{node}</>;
}

const CALLOUTS: Record<CalloutVariant, { icon: typeof Info; label: string; tone: string }> = {
  info: { icon: Info, label: "Information", tone: "border-primary/30 bg-accent/50 [&_svg]:text-primary" },
  tip: {
    icon: Lightbulb,
    label: "Astuce",
    tone: "border-success/40 bg-success/10 [&_svg]:text-success-strong",
  },
  warning: {
    icon: AlertTriangle,
    label: "Attention",
    tone: "border-warning/50 bg-warning/10 [&_svg]:text-warning-strong",
  },
};

/** Vidéo YouTube chargée seulement au clic : rien n'est demandé à YouTube avant. */
function YouTubeEmbed({ videoId }: { videoId: string }) {
  const [playing, setPlaying] = useState(false);
  if (playing) {
    return (
      <div className="not-prose my-6 aspect-video overflow-hidden rounded-lg bg-black">
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
          title="Vidéo YouTube"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }
  return (
    <div className="not-prose my-6 flex aspect-video flex-col items-center justify-center gap-3 rounded-lg bg-foreground/90 p-6 text-center text-background">
      <button
        type="button"
        onClick={() => setPlaying(true)}
        className="inline-flex items-center gap-2 rounded-full bg-background px-5 py-2.5 font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background"
      >
        <Play className="h-4 w-4" aria-hidden="true" />
        Lire la vidéo YouTube
      </button>
      <p className="max-w-sm text-xs opacity-80">La vidéo est chargée depuis YouTube quand vous la lancez.</p>
    </div>
  );
}

/** Rendu des blocs de contenu d'une leçon. */
export function ContentBlocks({ blocks }: { blocks: ContentBlock[] }) {
  return (
    <div className="prose prose-slate max-w-none dark:prose-invert prose-headings:font-semibold prose-pre:bg-foreground/95 prose-pre:text-background">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            // Sous le titre de la leçon (h1) et de l'onglet : niveaux 3 et 4 de la page.
            return block.level === 3 ? (
              <h4 key={i}>
                <InlineText text={block.text} />
              </h4>
            ) : (
              <h3 key={i}>
                <InlineText text={block.text} />
              </h3>
            );
          case "paragraph":
            return block.text ? (
              <p key={i}>
                <InlineText text={block.text} />
              </p>
            ) : null;
          case "list": {
            const items = block.items.map((item, k) => (
              <li key={k}>
                <InlineText text={item} />
              </li>
            ));
            return block.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
          }
          case "code":
            return (
              // Bloc défilant : focalisable pour pouvoir le faire défiler au clavier (WCAG 2.1.1).
              <pre
                key={i}
                // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                tabIndex={0}
                role="region"
                aria-label={block.language ? `Exemple de code ${block.language}` : "Exemple de code"}
              >
                <code>{block.code}</code>
              </pre>
            );
          case "callout": {
            const { icon: Icon, label, tone } = CALLOUTS[block.variant ?? "info"];
            return (
              <div
                key={i}
                role="note"
                className={cn(
                  "not-prose my-4 flex gap-3 rounded-lg border p-4 text-sm text-foreground",
                  tone,
                )}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <p>
                  <span className="sr-only">{label} : </span>
                  <InlineText text={block.text} />
                </p>
              </div>
            );
          }
          case "quote":
            return (
              <blockquote key={i}>
                <p>
                  <InlineText text={block.text} />
                </p>
              </blockquote>
            );
          case "divider":
            return <hr key={i} />;
          case "table": {
            const head = block.header === false ? null : block.rows[0];
            const body = block.header === false ? block.rows : block.rows.slice(1);
            return (
              // Tableau large : défilable et focalisable au clavier.
              <div
                key={i}
                className="overflow-x-auto"
                // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                tabIndex={0}
                role="region"
                aria-label="Tableau"
              >
                <table>
                  {head && (
                    <thead>
                      <tr>
                        {head.map((cell, k) => (
                          <th key={k} scope="col">
                            <InlineText text={cell} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {body.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, k) => (
                          <td key={k}>
                            <InlineText text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          case "image":
            return block.url ? (
              <figure key={i}>
                <img src={block.url} alt={block.alt} loading="lazy" className="rounded-lg" />
                {block.caption && <figcaption>{block.caption}</figcaption>}
              </figure>
            ) : null;
          case "embed":
            return <YouTubeEmbed key={i} videoId={block.videoId} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
