import { downloadCsv } from "./csv";
import { errorMessage } from "./errors";
import {
  formatDate,
  formatMoney,
  formatMoneyCompact,
  formatMonthShort,
  formatMonthYear,
  formatShortDate,
} from "./format";
import { cn } from "./utils";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("utilitaires", () => {
  it("formate dates et montants", () => {
    expect(formatDate("2026-12-08T10:00:00Z")).toBe("8 décembre 2026");
    expect(formatShortDate("2026-12-08T10:00:00Z")).toMatch(/^8 déc\.? 2026$/);
    expect(formatMonthYear("2026-12-08T10:00:00Z")).toBe("décembre 2026");
    expect(formatMonthShort(new Date(2026, 6, 1))).toBe("Juil.");
    expect(plain(formatMoney(2645))).toBe("2 645 €");
    expect(plain(formatMoneyCompact(2500))).toMatch(/2,5 k €/);
  });

  it("produit un message d'erreur lisible", () => {
    expect(errorMessage(new Error("Oups"))).toBe("Oups");
    expect(errorMessage("x")).toBe("Une erreur inattendue s'est produite.");
  });

  it("fusionne les classes Tailwind", () => {
    const hidden = false;
    expect(cn("p-2", "p-4", hidden && "hidden")).toBe("p-4");
  });

  it("déclenche le téléchargement d'un CSV", () => {
    const create = vi.fn(() => "blob:fake");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadCsv("test.csv", ["a"], [[1]]);
    expect(create).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
  });
});
