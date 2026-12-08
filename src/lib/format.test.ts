import {
  formatDuration,
  formatHours,
  formatNumber,
  formatPercent,
  formatPrice,
  formatRelative,
  initials,
  isFree,
  normalizeText,
  plural,
} from "./format";

const NBSP_RE = /[\u00a0\u202f]/g;
const plain = (s: string) => s.replace(NBSP_RE, " ");

describe("format", () => {
  it("formate les nombres et les prix en français", () => {
    expect(plain(formatNumber(12540))).toBe("12 540");
    expect(plain(formatPrice(79))).toBe("79 €");
    expect(formatPrice(null)).toBe("Gratuit");
    expect(formatPrice(0)).toBe("Gratuit");
    expect(isFree(0)).toBe(true);
    expect(isFree(59)).toBe(false);
    expect(plain(formatPercent(75))).toBe("75 %");
  });

  it("formate les durées", () => {
    expect(plain(formatDuration(45))).toBe("45 min");
    expect(plain(formatDuration(120))).toBe("2 h");
    expect(plain(formatDuration(150))).toBe("2 h 30");
    expect(plain(formatHours(1440))).toBe("24 h");
    expect(plain(formatHours(30))).toBe("30 min");
  });

  it("formate les dates relatives", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    expect(formatRelative("2026-12-08T11:59:30Z", now)).toBe("à l'instant");
    expect(formatRelative("2026-12-08T10:00:00Z", now)).toBe("il y a 2 heures");
    expect(formatRelative("2026-12-07T12:00:00Z", now)).toBe("hier");
  });

  it("gère pluriels, initiales et recherche sans accents", () => {
    expect(plain(plural(1, "leçon"))).toBe("1 leçon");
    expect(plain(plural(3, "leçon"))).toBe("3 leçons");
    expect(initials("Marie", "Dupont")).toBe("MD");
    expect(normalizeText("  Développement Web ")).toBe("developpement web");
  });
});
