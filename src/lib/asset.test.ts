import { assetUrl } from "./asset";

describe("assetUrl", () => {
  it("préfixe les chemins publics avec la base du build", () => {
    expect(assetUrl("/images/a.svg")).toBe(`${import.meta.env.BASE_URL}images/a.svg`);
  });
  it("laisse intactes les data URL et les adresses externes", () => {
    expect(assetUrl("data:image/png;base64,xx")).toBe("data:image/png;base64,xx");
    expect(assetUrl("https://example.com/a.png")).toBe("https://example.com/a.png");
  });
});
