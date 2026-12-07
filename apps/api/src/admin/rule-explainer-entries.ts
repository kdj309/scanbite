import type { ConditionVariant } from "../database/schemas/rule-explainer.schema";
import { CONDITION_RULE_SEEDS } from "../workers/seed/condition-rules";

/** The condition rules an explainer covers (many: one per kind of food). */
function conditionRuleIds(pattern: RegExp): string[] {
  return CONDITION_RULE_SEEDS.map((rule) => rule.id).filter((id) =>
    pattern.test(id)
  );
}

/**
 * The English explainers, human-reviewed; seed-rule-explainers.ts writes them
 * to Mongo with their translations (rule-explainer-translations.ts), and
 * the local translation-review script reads them as the source text. Kept apart
 * from the seed script so reading them doesn't connect to Mongo.
 */
export type RuleExplainerEntry = {
  rule_ids: string[];
  title: string;
  explainer: string;
  condition_variants: ConditionVariant[];
  citations: string;
};

export const RULE_EXPLAINER_ENTRIES: RuleExplainerEntry[] = [
  {
    rule_ids: [
      "sugar_uk_fop",
      "fssai_cannot_claim_low_sugar",
      "sugar_uk_fop_liquid",
      "fssai_cannot_claim_low_sugar_liquid",
    ],
    title: "High sugar content",
    explainer:
      'Too much sugar, especially as a regular part of your diet, is linked to weight gain, type 2 diabetes, and cavities. This product is sweet enough to count as "high sugar" under UK labeling rules (over 22.5g per 100g for food, 11.25g per 100ml for drinks), or sweet enough that FSSAI wouldn\'t let it carry a "low sugar" label in India (over 5g per 100g, or 2.5g per 100ml). Neither number is a personal daily limit. What actually matters is how much of this you eat, and how often.',
    condition_variants: [
      {
        condition: "diabetic",
        addendum:
          "Sugar at this level can push your blood glucose up more than the general threshold accounts for. Worth talking to your doctor or dietitian about how it fits into your day.",
      },
    ],
    citations:
      "UK front-of-pack nutrition labelling guidance (2016); FSSAI Food Safety and Standards (Advertising & Claims) Regulations, 2018.",
  },
  {
    rule_ids: [
      "fssai_cannot_claim_low_sodium",
      "fssai_cannot_claim_low_sodium_liquid",
    ],
    title: "High sodium content",
    explainer:
      "Too much salt over time raises blood pressure for a lot of people, which raises the risk of heart disease and stroke down the line. This product has enough sodium that FSSAI wouldn't let it carry a \"low sodium\" label in India (over 120mg per 100g or 100ml). That's a labeling rule, not a personal safety limit — how much sodium is fine for you depends on your health and whatever else you eat that day.",
    condition_variants: [
      {
        condition: "hypertensive",
        addendum:
          "Cutting sodium is often part of managing high blood pressure. Check this against whatever limit your doctor's given you.",
      },
      {
        condition: "chronic_kidney_disease",
        addendum:
          "Cutting sodium is often part of managing kidney disease. Check this against whatever limit your doctor's given you.",
      },
    ],
    citations:
      "FSSAI Food Safety and Standards (Advertising & Claims) Regulations, 2018.",
  },
  {
    rule_ids: [
      "hypertensive_sodium_escalation",
      "hypertensive_sodium_escalation_liquid",
      "cardiovascular_sodium_escalation",
      "cardiovascular_sodium_escalation_liquid",
      "chronic_kidney_disease_sodium_escalation",
      "chronic_kidney_disease_sodium_escalation_liquid",
      "hypertensive_sodium_escalation_frozen_dessert",
      "hypertensive_sodium_escalation_curded_dessert",
      "cardiovascular_sodium_escalation_frozen_dessert",
      "cardiovascular_sodium_escalation_curded_dessert",
      "chronic_kidney_disease_sodium_escalation_frozen_dessert",
      "chronic_kidney_disease_sodium_escalation_curded_dessert",
    ],
    title: "High salt for your condition",
    explainer:
      "This product is above the level ICMR–NIN calls high in salt for packaged food: 625mg of salt per 100g (about 250mg sodium), or 175mg per 100ml for drinks (about 70mg sodium). India's dietary guidelines link high salt to high blood pressure, heart disease and extra strain on the kidneys, which is why we're stricter about it for you than for everyone else. It's a per-100g level, not a daily limit — how much of this you eat still matters most.",
    condition_variants: [
      {
        condition: "hypertensive",
        addendum:
          "Cutting salt is one of the most direct ways to help keep blood pressure down. Check this against whatever limit your doctor's given you.",
      },
      {
        condition: "cardiovascular",
        addendum:
          "Salt raises blood pressure, which puts more load on your heart. Check this against whatever limit your doctor's given you.",
      },
      {
        condition: "chronic_kidney_disease",
        addendum:
          "Your kidneys are what clear extra sodium, so cutting salt is often part of managing kidney disease. Check this against whatever limit your doctor's given you.",
      },
    ],
    citations:
      "ICMR–NIN Dietary Guidelines for Indians, 2024 (Table 15.1, nutrients of concern threshold criteria).",
  },
  {
    rule_ids: ["palm_oil"],
    title: "Contains palm oil",
    explainer:
      "Palm oil is cheap, lasts a long time on the shelf, and gives food a certain texture, which is why it's everywhere in packaged food. It's higher in saturated fat than most other vegetable oils, and growing it has driven a lot of tropical deforestation. On its own, palm oil isn't dangerous. We flag it so you can actually see it, since it's easy to miss in small print and the saturated fat adds up over time.",
    condition_variants: [
      {
        condition: "cardiovascular",
        addendum:
          "Saturated fats like palm oil are worth keeping in check if you're managing heart disease risk.",
      },
      {
        condition: "dyslipidemia",
        addendum:
          "Saturated fats like palm oil are worth keeping in check if you're managing cholesterol.",
      },
    ],
    citations:
      "A note on sourcing: unlike sugar or sodium, there's no single regulation behind this flag. This is general, well-established nutrition knowledge, not a specific legal threshold.",
  },
  {
    rule_ids: ["additives"],
    title: "High additive count",
    explainer:
      "This product lists four or more additives — preservatives, emulsifiers, colors, flavor enhancers, that kind of thing. That's more than you'd expect in a simple food. Every additive sold in India has to pass an FSSAI safety review, so a high count isn't a safety violation by itself. We flag it because more additives usually (not always) means more processing.",
    condition_variants: [],
    citations:
      "A note on sourcing: FSSAI sets limits for individual additives, but this flag is about how many are in the mix, not whether any specific one is unsafe.",
  },
  {
    rule_ids: ["nova4"],
    title: "NOVA group 4 (ultra-processed)",
    explainer:
      "NOVA classifies food by how much it's been processed, not by its nutrition numbers. Group 4, \"ultra-processed,\" means the ingredients go beyond what you'd use cooking at home — flavor enhancers, emulsifiers, ingredients broken down and rebuilt into something else. Diets heavy in ultra-processed food show up linked to higher rates of obesity and heart disease in population studies. Scientists are still working out exactly why, so take this as a signal worth noticing, not a verdict on this one product.",
    condition_variants: [
      {
        condition: "obesity",
        addendum:
          "This is one of the patterns worth watching if you're managing your weight. It's not proof this specific product will cause you harm — it's a pattern that shows up a lot in the research.",
      },
      {
        condition: "cardiovascular",
        addendum:
          "This is one of the patterns worth watching if you're managing heart health. It's not proof this specific product will cause you harm — it's a pattern that shows up a lot in the research.",
      },
    ],
    citations: "NOVA classification system (Monteiro et al., 2016/2019).",
  },
  {
    rule_ids: [
      "who_frozen_dessert_sugar",
      "who_frozen_dessert_sodium",
      "who_frozen_dessert_saturated_fat",
      "who_curded_dessert_sugar",
      "who_curded_dessert_sodium",
      "who_curded_dessert_saturated_fat",
    ],
    title: "Over the limit for a dessert",
    explainer:
      "Ice cream and dairy desserts are checked against the WHO's own limits for desserts in South-East Asia, not the ones for snacks or drinks. Per 100 g (or 100 ml, as the label gives it), ice cream and frozen desserts go over at 20 g sugar, 250 mg sodium or 3 g saturated fat; shrikhand, flavoured yoghurt and puddings at 6 g sugar, 250 mg sodium or 3 g saturated fat. These limits were set to decide which desserts are fine to advertise to children, so they're a fair line for an everyday treat, not a personal limit.",
    condition_variants: [
      {
        condition: "diabetic",
        addendum:
          "Over its sugar limit, a dessert can push your blood glucose up more than the general line accounts for. Worth talking to your doctor or dietitian about how often it fits in.",
      },
    ],
    citations:
      "WHO South-East Asia Nutrient Profile Model (2026), food categories 7 and 8.",
  },
  {
    rule_ids: conditionRuleIds(
      /_(who_sugar|who_added_sugar|icmr_added_sugar)_/
    ),
    title: "Sugar for your condition",
    explainer:
      "WHO's South-East Asia nutrient model (2026) sets a sugar limit for each kind of food: 6 g per 100 g for biscuits, sweets and sauces, 10 g for breakfast cereals, 20 g for ice cream, and 3 g per 100 ml for soft drinks. For milk drinks and juice it says there should be no added sugar at all. This product is over the limit for its kind. For salty snacks, nuts, drink powders and products WHO's groups don't fit, we use ICMR–NIN's level for high added sugar in packaged food (3 g per 100 g, 2 g per 100 ml). These limits were set for what's fine to advertise to children, so they're strict: a line worth knowing, not a daily limit.",
    condition_variants: [
      {
        condition: "diabetic",
        addendum:
          "Sugar over this line can push your blood glucose up. Worth talking to your doctor or dietitian about how it fits into your day.",
      },
      {
        condition: "obesity",
        addendum:
          "Sugary foods add calories without filling you up. WHO and India's obesity guidelines both advise cutting back on them.",
      },
      {
        condition: "fatty_liver",
        addendum:
          "Liver guidelines (INASL, EASL) single out sugary drinks as something to avoid with fatty liver.",
      },
    ],
    citations:
      "WHO South-East Asia Nutrient Profile Model (2026), Table 5; ICMR–NIN Dietary Guidelines for Indians, 2024 (Table 15.1); INASL (2023) and EASL–EASD–EASO (2024) guidance on fatty liver.",
  },
  {
    rule_ids: conditionRuleIds(/_who_saturated_fat_/),
    title: "Saturated fat for your condition",
    explainer:
      'Saturated fat raises LDL, the "bad" cholesterol. WHO advises keeping it under 10% of what you eat, and its South-East Asia nutrient model (2026) sets a limit for each kind of food: 3 g per 100 g for biscuits, snacks, sweets, desserts and sauces, 5 g for cereals, 6 g for ready meals, 2 g for processed meat and 33 g for oils and ghee. Cheese and nuts have no limit. This product is over the limit for its kind. It\'s a line for one food, not a daily limit.',
    condition_variants: [
      {
        condition: "dyslipidemia",
        addendum:
          "Cutting saturated fat is one of the main diet steps for high cholesterol. Check this against what your doctor has advised.",
      },
      {
        condition: "cardiovascular",
        addendum:
          "Less saturated fat means less LDL cholesterol, which is easier on your heart.",
      },
      {
        condition: "obesity",
        addendum:
          "Foods high in saturated fat are usually high in calories too.",
      },
      {
        condition: "fatty_liver",
        addendum:
          "Liver guidelines advise keeping saturated fat low with fatty liver.",
      },
    ],
    citations:
      "WHO South-East Asia Nutrient Profile Model (2026), Table 5; WHO guideline on saturated and trans fatty acid intake (2023); INASL (2023) guidance on fatty liver.",
  },
  {
    rule_ids: conditionRuleIds(/_hydrogenated_fat$/),
    title: "Made with vanaspati",
    explainer:
      "Vanaspati and other partially hydrogenated oils are the main source of industrial trans fat, which raises bad cholesterol and lowers good cholesterol. ICMR–NIN's dietary guidelines say to avoid them, and FSSAI caps trans fat at 2% of the fat in any food. A label can show 0 g trans fat and still use it, because small amounts round down, so we look for it in the ingredients.",
    condition_variants: [
      {
        condition: "dyslipidemia",
        addendum:
          "Trans fat is the fat most clearly linked to high cholesterol. It's worth avoiding altogether.",
      },
      {
        condition: "cardiovascular",
        addendum:
          "Trans fat is the fat most clearly linked to heart disease. It's worth avoiding altogether.",
      },
      {
        condition: "obesity",
        addendum:
          "India's obesity guideline asks for trans fat to be kept to a minimum.",
      },
    ],
    citations:
      "ICMR–NIN Dietary Guidelines for Indians, 2024; FSSAI trans fat regulation (2021, in force 2022); Endocrine Society of India obesity guideline (2022).",
  },
];
