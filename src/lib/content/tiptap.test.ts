import { describe, expect, it } from "vitest";
import type { ContentBlock } from "@/domain/types";
import { blocksToDoc, docToBlocks, youtubeId } from "./tiptap";

const ALL: ContentBlock[] = [
  { type: "heading", text: "Introduction", level: 2 },
  { type: "heading", text: "Détail **important**", level: 3 },
  {
    type: "paragraph",
    text: "Du **gras**, de l'*italique*, du `code` et [un lien](https://docs.python.org).",
  },
  { type: "list", items: ["Premier", "Second *point*"], ordered: false },
  { type: "list", items: ["Un", "Deux"], ordered: true },
  { type: "code", language: "python", code: "for i in range(3):\n    print(i)" },
  { type: "callout", text: "Pensez à **sauvegarder**.", variant: "warning" },
  { type: "quote", text: "Simple vaut mieux que complexe." },
  { type: "divider" },
  {
    type: "table",
    header: true,
    rows: [
      ["Type", "Exemple"],
      ["int", "`42`"],
    ],
  },
  {
    type: "image",
    alt: "Schéma",
    caption: "Figure 1",
    key: "uploads/image/u/1/a.png",
    url: "https://x/a.png",
  },
  { type: "embed", provider: "youtube", videoId: "dQw4w9WgXcQ" },
];

describe("conversion blocs ↔ éditeur TipTap", () => {
  it("fait l'aller-retour sans perte sur tous les types de blocs", () => {
    expect(docToBlocks(blocksToDoc(ALL))).toEqual(ALL);
  });

  it("ignore les paragraphes vides et aplatit les listes imbriquées", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph" },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Parent" }] },
                {
                  type: "bulletList",
                  content: [
                    {
                      type: "listItem",
                      content: [{ type: "paragraph", content: [{ type: "text", text: "Enfant" }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(docToBlocks(doc)).toEqual([{ type: "list", items: ["Parent", "Enfant"], ordered: false }]);
  });

  it("garde les caractères spéciaux tapés dans l'éditeur", () => {
    const doc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "2 * 3 et [x] et `y`" }] }],
    };
    const [block] = docToBlocks(doc);
    expect(block).toEqual({ type: "paragraph", text: "2 \\* 3 et \\[x\\] et \\`y\\`" });
    expect(docToBlocks(blocksToDoc([block]))).toEqual([block]);
  });

  it("donne un document modifiable même sans contenu", () => {
    expect(blocksToDoc([])).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
  });

  it("reconnaît les adresses YouTube", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://vimeo.com/123")).toBeNull();
  });
});
