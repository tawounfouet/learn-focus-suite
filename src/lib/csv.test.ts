import { toCsv } from "./csv";

describe("toCsv", () => {
  it("échappe les séparateurs, guillemets et retours à la ligne", () => {
    expect(
      toCsv(
        ["a", "b"],
        [
          ["x;y", 'il a dit "oui"'],
          [1, null],
        ],
      ),
    ).toBe('a;b\r\n"x;y";"il a dit ""oui"""\r\n1;');
  });
});
