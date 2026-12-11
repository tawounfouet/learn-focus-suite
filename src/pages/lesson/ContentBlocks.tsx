import { Lightbulb } from "lucide-react";
import type { ContentBlock } from "@/domain/types";

/** Rendu des blocs de contenu d'une leçon (titres, paragraphes, listes, code, encadrés). */
export function ContentBlocks({ blocks }: { blocks: ContentBlock[] }) {
  return (
    <div className="prose prose-slate max-w-none dark:prose-invert prose-headings:font-semibold prose-pre:bg-foreground/95 prose-pre:text-background">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return <h3 key={i}>{block.text}</h3>;
          case "paragraph":
            return <p key={i}>{block.text}</p>;
          case "list":
            return (
              <ul key={i}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          case "code":
            return (
              // Bloc défilant : focalisable pour pouvoir le faire défiler au clavier (WCAG 2.1.1).
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              <pre key={i} tabIndex={0} role="region" aria-label={`Exemple de code ${block.language}`}>
                <code>{block.code}</code>
              </pre>
            );
          case "callout":
            return (
              <div
                key={i}
                className="not-prose my-4 flex gap-3 rounded-lg border border-primary/30 bg-accent/50 p-4 text-sm text-foreground"
              >
                <Lightbulb className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <p>{block.text}</p>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
