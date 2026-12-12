import { describe, expect, it } from "vitest";
import { parseInline, plainInline, serializeInline, type InlineRun } from "./inline";

const b = { type: "bold" } as const;
const i = { type: "italic" } as const;
const c = { type: "code" } as const;
const link = (href: string) => ({ type: "link", href }) as const;

describe("balisage restreint du texte des leçons", () => {
  it("lit le gras, l'italique, le code et les liens", () => {
    expect(parseInline("Du **gras**, de l'*italique*, du `code` et [un lien](https://x.org).")).toEqual([
      { text: "Du ", marks: [] },
      { text: "gras", marks: [b] },
      { text: ", de l'", marks: [] },
      { text: "italique", marks: [i] },
      { text: ", du ", marks: [] },
      { text: "code", marks: [c] },
      { text: " et ", marks: [] },
      { text: "un lien", marks: [link("https://x.org")] },
      { text: ".", marks: [] },
    ]);
  });

  it("imbrique les marques, y compris dans un lien", () => {
    expect(parseInline("***tout*** et [**fort** lien](https://x.org)")).toEqual([
      { text: "tout", marks: [b, i] },
      { text: " et ", marks: [] },
      { text: "fort", marks: [link("https://x.org"), b] },
      { text: " lien", marks: [link("https://x.org")] },
    ]);
  });

  it("garde le texte tel quel quand un délimiteur reste ouvert ou est échappé", () => {
    expect(plainInline("2 * 3 = 6")).toBe("2 * 3 = 6");
    expect(plainInline("**pas fermé")).toBe("**pas fermé");
    expect(plainInline("\\*littéral\\* et \\[crochets\\]")).toBe("*littéral* et [crochets]");
    expect(plainInline("[sans lien] et `ouvert")).toBe("[sans lien] et `ouvert");
  });

  it("n'interprète rien comme du HTML", () => {
    expect(parseInline("<b>non</b>")).toEqual([{ text: "<b>non</b>", marks: [] }]);
  });

  const cases: InlineRun[][] = [
    [{ text: "simple", marks: [] }],
    [
      { text: "a", marks: [b] },
      { text: "b", marks: [b, i] },
      { text: "c", marks: [] },
    ],
    [
      { text: "a", marks: [i] },
      { text: "b", marks: [i, b] },
    ],
    [
      { text: "x", marks: [c] },
      { text: " * [crochets] \\ `", marks: [] },
    ],
    [
      { text: "lien ", marks: [link("https://x.org/a)b")] },
      { text: "gras", marks: [link("https://x.org/a)b"), b] },
    ],
    [{ text: "écrire", marks: [link("mailto:contact@example.org")] }],
  ];

  it.each(cases.map((runs) => [serializeInline(runs), runs]))("aller-retour : %s", (written, runs) => {
    const back = parseInline(written as string);
    const expected = (runs as InlineRun[]).map((r) => ({
      ...r,
      marks: r.marks.map((m) => (m.type === "link" ? { ...m, href: m.href.replace(")", "%29") } : m)),
    }));
    expect(back.map((r) => r.text).join("")).toBe(expected.map((r) => r.text).join(""));
    expect(serializeInline(back)).toBe(written);
  });
});
