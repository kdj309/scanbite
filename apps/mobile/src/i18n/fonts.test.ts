import { createElement } from "react";
import { scriptFont, scriptLineHeight, withScriptRoom } from "./fonts";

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

describe("withScriptRoom", () => {
  it("gives Hindi and Kannada plain text a trailing space", () => {
    expect(withScriptRoom("बेहतर विकल्प देखें", "hi")).toBe(
      "बेहतर विकल्प देखें "
    );
    expect(withScriptRoom(["ಹೆಚ್ಚು", " · ", 2], "kn")).toEqual([
      "ಹೆಚ್ಚು",
      " · ",
      2,
      " ",
    ]);
  });

  it("leaves English and nested text alone", () => {
    expect(withScriptRoom("See better options", "en")).toBe(
      "See better options"
    );
    const nested = [
      "Agree to the ",
      createElement("b", { key: "b" }, "policy"),
    ];
    expect(withScriptRoom(nested, "hi")).toBe(nested);
  });
});
