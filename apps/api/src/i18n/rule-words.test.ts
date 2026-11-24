import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyAllergies } from "../allergens/apply-allergies";
import { submissionMessage } from "../push/submission-message";
import { translator } from "./i18n";
import { ruleWords } from "./rule-words";

describe("API text in the user's language", () => {
  it("translates a rule label by its English text, every variant alike", () => {
    assert.equal(ruleWords("High sugar", "hi"), "ज़्यादा चीनी");
    assert.equal(ruleWords("High sugar", "kn"), "ಹೆಚ್ಚು ಸಕ್ಕರೆ");
    assert.equal(ruleWords("High sugar", "en"), "High sugar");
  });

  it("keeps a rule's English until its new text is translated", () => {
    assert.equal(ruleWords("Some new rule", "hi"), "Some new rule");
  });

  it("names allergens in the language, lowercased only in English", () => {
    const evidence = {
      findings: {
        peanuts: { presence: "contains" as const, ingredient: null },
      },
      hasIngredientList: true,
    };
    const label = (language: "en" | "hi") =>
      applyAllergies(["peanuts"], evidence, translator(language)).flags[0]
        .label;
    assert.equal(label("en"), "Contains peanuts");
    assert.equal(label("hi"), "इसमें मूँगफली है");
  });

  it("writes push messages in the account's language", () => {
    assert.deepEqual(submissionMessage("failed", null, translator("kn")), {
      title: "ಆ ಫೋಟೋಗಳನ್ನು ಓದಲಾಗಲಿಲ್ಲ",
      body: "ಲೇಬಲ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ, ಚೆನ್ನಾಗಿ ಬೆಳಕಿನಲ್ಲಿ ಇಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    });
  });
});
