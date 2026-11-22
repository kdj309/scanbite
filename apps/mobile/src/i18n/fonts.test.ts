import { scriptFont, scriptLineHeight } from "./fonts";

describe("script fonts", () => {
  it("draws Hindi and Kannada in Noto Sans at the same weight", () => {
    expect(scriptFont("Manrope_800ExtraBold", "hi")).toBe(
      "NotoSansDevanagari_800ExtraBold"
    );
    expect(scriptFont("Manrope_500Medium", "kn")).toBe(
      "NotoSansKannada_500Medium"
    );
  });

  it("keeps Manrope for English, and for anything unknown", () => {
    expect(scriptFont("Manrope_700Bold", "en")).toBe("Manrope_700Bold");
    expect(scriptFont("Manrope_700Bold", "fr")).toBe("Manrope_700Bold");
    expect(scriptLineHeight(24, "fr")).toBe(24);
  });

  it("gives the taller scripts more line height", () => {
    expect(scriptLineHeight(24, "hi")).toBe(30);
    expect(scriptLineHeight(24, "en")).toBe(24);
  });
});
