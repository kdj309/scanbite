/**
 * Second-opinion review of the Hindi and Kannada drafts with Sarvam's
 * sarvam-105b, before a native speaker's review (it doesn't replace that).
 *
 * Every string the app and API show is sent next to its English, with what
 * ScanBite is for, what that screen does and the whole catalogue, so the
 * reviewer judges meaning, tone and fit rather than words alone. Placeholders,
 * numbers and missing keys are also checked locally, exactly. Nothing is
 * changed: it writes a report of what to look at, with suggested fixes.
 *
 *   node --env-file=apps/api/.env scripts/review-translations.ts \
 *     [--lang hi|kn] [--only app|api|rules|explainers] [--section verdict] [--effort low|medium|high] [--dry]
 *
 * Needs SARVAM_API_KEY. Reports go to docs/research/translation-review/.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { en as appEn } from "../apps/mobile/src/i18n/locales/en.ts";
import { hi as appHi } from "../apps/mobile/src/i18n/locales/hi.ts";
import { kn as appKn } from "../apps/mobile/src/i18n/locales/kn.ts";
import { en as apiEn } from "../apps/api/src/i18n/locales/en.ts";
import { hi as apiHi } from "../apps/api/src/i18n/locales/hi.ts";
import { kn as apiKn } from "../apps/api/src/i18n/locales/kn.ts";
import { RULE_WORDS } from "../apps/api/src/i18n/rule-words.ts";
import { RULE_EXPLAINER_ENTRIES } from "../apps/api/src/admin/rule-explainer-entries.ts";
import { EXPLAINER_TRANSLATIONS } from "../apps/api/src/admin/rule-explainer-translations.ts";

type Lang = "hi" | "kn";
type Source = "app" | "api" | "rules" | "explainers";
type Strings = Record<string, string>;
type Unit = {
  source: Source;
  section: string;
  note: string;
  english: Strings;
  translated: Strings;
};
type Verdict = "ok" | "minor" | "wrong";
type ItemReview = {
  key: string;
  verdict: Verdict;
  back_translation: string;
  problem: string;
  suggestion: string;
};
type LocalIssue = { source: Source; key: string; problem: string };

const MODEL = "sarvam-105b";
const CONCURRENCY = 3;
const ENDPOINT = "https://api.sarvam.ai/v1/chat/completions";
const LANG_NAME: Record<Lang, string> = { hi: "Hindi", kn: "Kannada" };

// ---------------------------------------------------------------- context

const APP_BRIEF = `ScanBite is an Indian mobile app for families who buy packaged food. Someone scans a product's barcode in a shop or at home, and the app says whether it suits each person they shop for: themselves, a partner, parents, children, a grandparent or a helper (up to 6 people).

Each person can have health conditions (diabetes, BP/hypertension, heart disease, kidney disease, high cholesterol, obesity and more) and food allergies. The app checks the pack's label (sugar, salt/sodium, additives, how processed it is, allergens) against Indian and international limits (FSSAI, ICMR, WHO, the UK front-of-pack model, NOVA) and shows a verdict per person: Avoid (red), Caution (yellow) or Safe (green). "Safe" means nothing in our checks was flagged, not a medical guarantee. Conditions can only add warnings, never remove them. When a fact is missing from the label, the app says it "couldn't check" it rather than guessing.

If the app doesn't know a product, the user photographs or films its label ("label check"); AI reads it and the result appears for everyone who scans it next. "Better options" suggests healthier products from the same shelf.

The app's voice is Bitey, a friendly mascot who speaks in the first person ("I read food labels so you don't have to"). It's warm, short and plain, never preachy, alarming or clinical. It must never sound like a doctor or a diagnosis ("I'm not a doctor"). Screens carry very little text: buttons, chips and titles must stay short.

Users are ordinary Indian shoppers of all ages, many more at ease in their own language than in English: parents, older people managing BP or diabetes, people buying for elderly parents. They read the app on a phone, often in a shop aisle.

Consent and privacy text (health data, 18+, agreeing, withdrawing, deleting the account) has legal weight: it must say exactly what the English says, no softer and no stronger.`;

const LANGUAGE_GUIDE: Record<Lang, string> = {
  hi: `Hindi as people actually speak and read it on phone apps across North and Central India: everyday Hindustani, not Sanskritised or textbook Hindi. Common English words that people say anyway are better in Devanagari than a rare pure-Hindi coinage (स्कैन, लेबल, बीपी, डायबिटीज़, प्रोसेस्ड, एडिटिव). Address the user as आप. Keep Bitey's grammatical gender consistent across all strings.`,
  kn: `Kannada as people actually speak and read it on phone apps in Karnataka (Bengaluru, Mysuru, Hubballi): everyday Kannada, not literary or Sanskrit-heavy Kannada. Common English words that people say anyway are better in Kannada script than a rare formal coinage (ಸ್ಕ್ಯಾನ್, ಲೇಬಲ್, ಬಿಪಿ). Address the user respectfully with ನೀವು. Keep Bitey's voice consistent across all strings.`,
};

const RULES_OF_THE_ROAD = `Fixed rules (a translation that breaks one is "wrong"):
- Placeholders in {{double braces}} keep the same name; their position may move to suit the grammar. A ", lowercase" inside the braces may be dropped, since Hindi and Kannada have no capital letters.
- Numbers and units stay in Latin digits and the same units as the English (22.5 g, 100 ml, 120 mg).
- Names stay in English letters: ScanBite, Bitey may be transliterated, but FSSAI, ICMR, WHO, NOVA, UK, Google, Open Food Facts, PCOS stay as they are.
- A pack's own product name and ingredient list are shown as printed and never appear in these strings; ordinary food words in our text (ice cream, puddings, shrikhand, palm oil) are translated or transliterated as usual.
- Keys ending _one and _other are i18next plural forms: _one is used for a count of 1, _other for every other count.
- Some strings are fragments joined at run time (for example "{{severity}} for {{who}}", or a condition dropped into "Couldn't check salt for {{conditions}}"). Check the fragment works grammatically where it lands; the catalogue shows the sentences it goes into.`;

const HOW_TO_JUDGE = `For each string, compare the translation with the English and decide:
- "ok": same meaning, natural for a native speaker in an app, right tone and length. Don't flag a string just because you'd word it differently.
- "minor": correct meaning but awkward, too formal, too long for its place, inconsistent with how the same English is translated elsewhere, or a slightly different tone.
- "wrong": changes, adds or drops meaning (watch numbers, negations, who is meant, health claims, consent terms), breaks a fixed rule, or would confuse the reader.

Health and consent text needs the most care. Go through it clause by clause: each claim about health, risk, limits or what a doctor should be asked must say the same thing, with the same strength and the same subject. "May raise" is not "raises"; "a lot of people" is not "people"; "check with your doctor" is not "your doctor will tell you". Any such shift is "wrong", however small, because readers act on it.

Each string comes with blind_back_translation: a literal English reading of the translation by someone who never saw our English. Treat it as evidence of what the translation really says to a reader; where its meaning differs from the English, look closely, but judge from your own reading of the translation, since the blind reading can be wrong too. For "minor" or "wrong", say what's off in "problem" (English, one or two sentences) and give a full replacement in "suggestion" (in the target language, ready to paste, placeholders intact). For "ok", leave problem and suggestion empty.`;

/** What each screen or group does, so the reviewer knows where a string lands. */
const NOTES: Record<string, string> = {
  "app:language":
    "First-run language picker, and the language row in settings.",
  "app:welcome":
    "First screen after install. Bitey introduces itself; the user either sets up their family or skips to scanning.",
  "app:common":
    "Shared words reused across many screens: buttons, small labels. 'them' and 'you' are dropped into other sentences.",
  "app:setup":
    "Onboarding chat with Bitey: who you shop for, their name and age, health conditions, allergies, and confirming you're allowed to add someone else's health info (guardian of a child, or the adult agreed).",
  "app:person":
    "Editing one family member: name, age, conditions and allergies. Placeholders are example names for the name field.",
  "app:conditions":
    "Health conditions. 'short' is a tiny chip on a person's card; 'long' is the full name in lists.",
  "app:allergens":
    "Allergy names, shown as tickable chips and inside warnings.",
  "app:severity":
    "The three verdict words on every result: red, yellow, green.",
  "app:scans":
    "The recent scans list on Home: each row says what the verdict was and for whom, with time ago; rows can be swiped away and undone.",
  "app:home":
    "Home screen: greeting, the big scan button, choosing whose scan it is (one person or everyone), and nudges to finish setting up.",
  "app:search":
    "Searching products by name or brand; if it's not found, the user is asked to scan it to add it.",
  "app:verdict":
    "The result screen after a scan: verdict per person, the main reason, what was checked, what couldn't be checked and why.",
  "app:better": "Header of the healthier swaps section on a result.",
  "app:scanner":
    "The barcode scanner camera screen, typing a barcode instead, the lookup state, and what happens when the product is new to us.",
  "app:label":
    "Photographing or filming an unknown product's label (front, ingredients, nutrition table), sending it, and waiting while it's read; tips when it fails.",
  "app:outbox":
    "Small status chip for label checks still being sent or read in the background.",
  "app:family":
    "The Family tab: list of people, adding/removing someone, finishing their profile, and a privacy line.",
  "app:decide":
    "'How we decide' sheet: where the data comes from, which rules are used, how family conditions make checks stricter, what the app never does.",
  "app:decided":
    "'How we decided' for one product: where its data came from, the per-100 g / per-serving nutrition and the ingredient list.",
  "app:nutrients": "Nutrient names in the nutrition table.",
  "app:tabs": "Bottom tab bar labels; must be very short.",
  "app:verdict2":
    "More of the result screen: links, veg/non-veg mark, the 'not a doctor' tip, affiliate buy link and its commission disclosure, the label-couldn't-be-read state.",
  "app:better2":
    "The healthier swaps list: each swap is better, not perfect; affiliate disclosure.",
  "app:auth":
    "Optional Google sign-in to back up the family so it survives a new phone. No passwords or SMS codes.",
  "app:consent":
    "Consent before saving anyone's health info: what's saved and why, 18+ and agree to the privacy policy, or decline and still scan. Legal weight: exact meaning.",
  "app:privacy":
    "Privacy & data screen: backup status, withdrawing consent (deletes conditions and allergies), deleting the account (permanent). Legal weight: exact meaning.",
  "api:general":
    "Server text inside results and push notifications. 'flagged' and 'couldntCheck…' appear as lines on a result; conditions are inserted into sentences.",
  "api:facts":
    "What was checked. 'topic' is a heading ('Sugar not checked'); 'inText' goes inside a sentence ('Couldn't check sugar').",
  "api:conditions":
    "Condition names used inside sentences, e.g. 'Couldn't check salt for heart disease'. Must fit after the word for 'for'.",
  "api:allergens":
    "Allergy names, also inserted lower-cased into the allergen warnings.",
  "api:allergen":
    "Allergen warnings on a result. 'May contain' means the pack declares possible traces; still not safe for someone with that allergy.",
  "api:better":
    "Short reasons a swap is better, shown as chips: '30% less sugar', 'No palm oil'.",
  "api:severity": "The three verdict words, same as the app's.",
  "api:push":
    "Push notifications after a label check: read failed, a person will review it, or the product is ready with a verdict per person. Very short.",
  "api:household":
    "Error shown if someone tries to add health info before agreeing to the consent.",
  "rules:labels":
    "Rule labels: short chips on a result saying what was flagged ('High salt', 'Too salty for BP').",
  "rules:reasons":
    "Rule reasons: one line under a chip explaining the limit that was crossed, with its number. Numbers must match exactly.",
  explainers:
    "'Why does this matter?' explainer for one rule, opened from a result. Educational, calm and factual, reviewed by a person in English. 'addenda.<condition>' is an extra paragraph shown only to someone with that condition. 'citations' names the regulation or guideline; it may stay in English.",
};

// ---------------------------------------------------------------- strings

function flatten(value: unknown, prefix = "", out: Strings = {}): Strings {
  if (typeof value === "string") {
    out[prefix] = value;
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  return out;
}

/** Top-level groups; loose top-level strings go in "general". */
function bySection(source: "app" | "api", en: object, tr: object): Unit[] {
  const english = flatten(en);
  const translated = flatten(tr);
  const groups = new Map<string, string[]>();
  for (const key of Object.keys(english)) {
    const section = key.includes(".") ? key.split(".")[0] : "general";
    groups.set(section, [...(groups.get(section) ?? []), key]);
  }
  return [...groups].map(([section, keys]) => ({
    source,
    section,
    note: NOTES[`${source}:${section}`] ?? "",
    english: pick(english, keys),
    translated: pick(translated, keys),
  }));
}

function pick(strings: Strings, keys: string[]): Strings {
  return Object.fromEntries(
    keys.filter((key) => key in strings).map((key) => [key, strings[key]])
  );
}

// Rule words are keyed by their English; a label is short, a reason has a colon.
function ruleUnits(lang: Lang): Unit[] {
  const words = RULE_WORDS[lang];
  const all = Object.keys(words);
  return (["labels", "reasons"] as const).map((section) => {
    const keys = all.filter((english) =>
      section === "reasons" ? english.includes(":") : !english.includes(":")
    );
    return {
      source: "rules" as const,
      section,
      note: NOTES[`rules:${section}`],
      english: Object.fromEntries(keys.map((english) => [english, english])),
      translated: Object.fromEntries(
        keys.map((english) => [english, words[english]])
      ),
    };
  });
}

function explainerUnits(lang: Lang): Unit[] {
  return RULE_EXPLAINER_ENTRIES.map((entry) => {
    const id = entry.rule_ids[0];
    const english: Strings = {
      title: entry.title,
      explainer: entry.explainer,
      citations: entry.citations,
    };
    for (const variant of entry.condition_variants) {
      english[`addenda.${variant.condition}`] = variant.addendum;
    }
    const words = EXPLAINER_TRANSLATIONS[id]?.[lang];
    return {
      source: "explainers" as const,
      section: id,
      note: NOTES.explainers,
      english,
      translated: words ? flatten(words) : {},
    };
  });
}

function unitsFor(lang: Lang): Unit[] {
  return [
    ...bySection("app", appEn, lang === "hi" ? appHi : appKn),
    ...bySection("api", apiEn, lang === "hi" ? apiHi : apiKn),
    ...ruleUnits(lang),
    ...explainerUnits(lang),
  ];
}

// ---------------------------------------------------------------- exact checks

const placeholders = (text: string) =>
  [...text.matchAll(/\{\{\s*([^,}]+?)\s*(?:,[^}]*)?\}\}/g)]
    .map((m) => m[1])
    .sort();
const numbers = (text: string) => (text.match(/\d+(?:\.\d+)?/g) ?? []).sort();

function localIssues(unit: Unit): LocalIssue[] {
  const issues: LocalIssue[] = [];
  const add = (key: string, problem: string) =>
    issues.push({
      source: unit.source,
      key: `${unit.section}: ${key}`,
      problem,
    });
  for (const [key, english] of Object.entries(unit.english)) {
    const translated = unit.translated[key];
    if (translated === undefined) {
      add(key, "missing translation");
      continue;
    }
    if (placeholders(english).join() !== placeholders(translated).join()) {
      add(
        key,
        `placeholders differ: ${placeholders(english)} vs ${placeholders(translated)}`
      );
    }
    if (numbers(english).join() !== numbers(translated).join()) {
      add(key, `numbers differ: ${numbers(english)} vs ${numbers(translated)}`);
    }
    if (/[०-९೦-೯]/.test(translated)) {
      add(key, "uses Devanagari or Kannada digits; keep Latin digits");
    }
  }
  return issues;
}

// ---------------------------------------------------------------- Sarvam

/**
 * Two passes per group. First a blind read: the translation alone, put back
 * into literal English by someone who never sees our English. Then the
 * review, with that reading as evidence. Shown the English, the model's
 * back-translations echoed it and hid drift (2026-12-03 trial).
 */
function blindSystemPrompt(lang: Lang): string {
  return [
    `You translate ${LANG_NAME[lang]} into English for a translation check. The text is from ScanBite, an Indian app that checks packaged food labels for a family's health conditions and allergies, voiced by a friendly mascot, Bitey.`,
    `Translate each string literally, so a reader who knows no ${LANG_NAME[lang]} can see exactly what it says: keep its words, tense, person, politeness and any oddities or mistakes. Don't smooth it into good English, don't guess what it was meant to say, and don't add anything. Keep {{placeholders}}, numbers and names as they are.`,
  ].join("\n\n");
}

function blindUserPrompt(unit: Unit): string {
  const items = Object.keys(unit.english).map((key) => ({
    key,
    text: unit.translated[key] ?? "",
  }));
  return [
    unit.note && `Where these appear in the app: ${unit.note}`,
    JSON.stringify(items, null, 1),
    `Reply with only a JSON object, no other text: {"items": [{"key": "...", "literal": "..."}]}, one item per string, in the same order, with "key" copied exactly.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function systemPrompt(
  lang: Lang,
  english: Strings,
  translated: Strings
): string {
  return [
    `You are a native ${LANG_NAME[lang]} speaker and an experienced app localiser, reviewing ${LANG_NAME[lang]} translations of ScanBite's English text. The translations were drafted by AI; your review helps a native speaker fix them before launch.`,
    `## The app\n${APP_BRIEF}`,
    `## The ${LANG_NAME[lang]} we want\n${LANGUAGE_GUIDE[lang]}`,
    `## ${RULES_OF_THE_ROAD}`,
    `## How to judge\n${HOW_TO_JUDGE}`,
    `## Every English string in this part of the app, for context (key: text)\n${JSON.stringify(english)}`,
    `## Every current ${LANG_NAME[lang]} string, so you can check the same words are translated the same way\n${JSON.stringify(translated)}`,
  ].join("\n\n");
}

function userPrompt(lang: Lang, unit: Unit, blind: Strings): string {
  const items = Object.keys(unit.english).map((key) => ({
    key,
    english: unit.english[key],
    [LANG_NAME[lang].toLowerCase()]: unit.translated[key] ?? "(missing)",
    blind_back_translation: blind[key] ?? "",
  }));
  return [
    `Review this group: ${unit.source} / ${unit.section}.`,
    unit.note && `Where it appears: ${unit.note}`,
    `The strings to review:`,
    JSON.stringify(items, null, 1),
    `Reply with only a JSON object, no other text: {"items": [{"key": "...", "verdict": "ok" | "minor" | "wrong", "problem": "...", "suggestion": "..."}]}, one item per string above, in the same order, with "key" copied exactly. Don't repeat the English or the translation.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** A reply's items, matched to the keys we sent (it may prefix or reorder them). */
function replyItems(
  content: string,
  keys: string[]
): Record<string, unknown>[] {
  const text = content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "");
  const parsed = JSON.parse(text) as
    { items?: Record<string, unknown>[] } | Record<string, unknown>[];
  const raw = Array.isArray(parsed) ? parsed : (parsed.items ?? []);
  return keys.map((key, index) => {
    const found =
      raw.find((item) => item.key === key) ??
      raw.find((item) => String(item.key).endsWith(`: ${key}`)) ??
      raw[index];
    if (!found) throw new Error(`no reply for "${key}"`);
    return found;
  });
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

async function blindRead(
  lang: Lang,
  unit: Unit
): Promise<{ blind: Strings; tokens: number }> {
  const keys = Object.keys(unit.english);
  const { content, tokens } = await chat(
    blindSystemPrompt(lang),
    blindUserPrompt(unit),
    "low"
  );
  const items = replyItems(content, keys);
  return {
    blind: Object.fromEntries(
      keys.map((key, i) => [key, text(items[i].literal)])
    ),
    tokens,
  };
}

async function reviewUnit(
  lang: Lang,
  unit: Unit,
  context: { english: Strings; translated: Strings },
  effort: string
): Promise<{ items: ItemReview[]; tokens: number }> {
  const keys = Object.keys(unit.english);
  const { blind, tokens: blindTokens } = await withRetries(() =>
    blindRead(lang, unit)
  );
  const { items, tokens } = await withRetries(async () => {
    const reply = await chat(
      systemPrompt(lang, context.english, context.translated),
      userPrompt(lang, unit, blind),
      effort
    );
    const found = replyItems(reply.content, keys);
    return {
      tokens: reply.tokens,
      items: keys.map((key, i): ItemReview => {
        const verdict = found[i].verdict;
        if (verdict !== "ok" && verdict !== "minor" && verdict !== "wrong") {
          throw new Error(`no verdict for "${key}"`);
        }
        return {
          key,
          verdict,
          back_translation: blind[key],
          problem: text(found[i].problem),
          suggestion: text(found[i].suggestion),
        };
      }),
    };
  });
  return { items, tokens: blindTokens + tokens };
}

/** A reply that runs out of tokens (it has looped once) or can't be read is retried. */
async function withRetries<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= 3) throw error;
      console.log(`  retrying: ${(error as Error).message.slice(0, 120)}`);
      await new Promise((resolve) => setTimeout(resolve, 5000 * attempt));
    }
  }
}

/**
 * Reasoning on, so no strict JSON schema: with one, sarvam-105b skipped
 * reasoning (0 tokens) and gave shallower reviews (2026-12-03 trial).
 */
async function chat(
  system: string,
  user: string,
  effort: string
): Promise<{ content: string; tokens: number }> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "api-subscription-key": process.env.SARVAM_API_KEY ?? "",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 32000,
      reasoning_effort: effort,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(300_000),
  });
  const json = (await response.json()) as {
    choices?: { finish_reason?: string; message?: { content?: string } }[];
    usage?: { total_tokens?: number };
    error?: unknown;
  };
  if (!response.ok) {
    throw new Error(
      `Sarvam ${response.status}: ${JSON.stringify(json.error ?? json).slice(0, 300)}`
    );
  }
  const choice = json.choices?.[0];
  if (choice?.finish_reason !== "stop") {
    throw new Error(`Sarvam stopped early: ${choice?.finish_reason}`);
  }
  return {
    content: choice.message?.content ?? "",
    tokens: json.usage?.total_tokens ?? 0,
  };
}

// ---------------------------------------------------------------- report

type UnitResult = { unit: Unit; items: ItemReview[]; error?: string };

function markdown(
  lang: Lang,
  results: UnitResult[],
  local: LocalIssue[],
  tokens: number
): string {
  const all = results.flatMap((r) => r.items);
  const count = (v: Verdict) => all.filter((i) => i.verdict === v).length;
  const lines = [
    `# ${LANG_NAME[lang]} translation review (${new Date().toISOString().slice(0, 10)})`,
    "",
    `Reviewed by ${MODEL} (Sarvam), with the app's purpose and each screen's role as context. A second opinion for the native review, not a replacement. ${tokens.toLocaleString()} tokens.`,
    "",
    `**${all.length} strings: ${count("wrong")} wrong, ${count("minor")} minor, ${count("ok")} ok.** ${local.length} exact-check problems.`,
    "",
  ];
  if (local.length > 0) {
    lines.push("## Exact checks", "");
    for (const issue of local)
      lines.push(`- \`${issue.source} / ${issue.key}\`: ${issue.problem}`);
    lines.push("");
  }
  for (const verdict of ["wrong", "minor"] as const) {
    const flagged = results.flatMap((r) =>
      r.items.filter((i) => i.verdict === verdict).map((i) => ({ r, i }))
    );
    if (flagged.length === 0) continue;
    lines.push(
      `## ${verdict === "wrong" ? "Wrong" : "Minor"} (${flagged.length})`,
      ""
    );
    for (const { r, i } of flagged) {
      lines.push(
        `### ${r.unit.source} / ${r.unit.section} / \`${i.key}\``,
        `- English: ${r.unit.english[i.key] ?? "?"}`,
        `- Now: ${r.unit.translated[i.key] ?? "(missing)"}`,
        `- Says: ${i.back_translation}`,
        `- Problem: ${i.problem}`,
        `- Suggest: ${i.suggestion}`,
        ""
      );
    }
  }
  const failed = results.filter((r) => r.error);
  if (failed.length > 0) {
    lines.push("## Not reviewed", "");
    for (const r of failed)
      lines.push(`- ${r.unit.source} / ${r.unit.section}: ${r.error}`);
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------- main

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const langs: Lang[] = arg("lang") ? [arg("lang") as Lang] : ["hi", "kn"];
  const only = arg("only") as Source | undefined;
  const section = arg("section");
  const dry = process.argv.includes("--dry");
  const effort = arg("effort") ?? "medium";
  if (!dry && !process.env.SARVAM_API_KEY) {
    throw new Error(
      "SARVAM_API_KEY is not set (run with --env-file=apps/api/.env)"
    );
  }
  const outDir = join(
    "docs/research/translation-review",
    new Date().toISOString().slice(0, 10)
  );
  mkdirSync(outDir, { recursive: true });

  for (const lang of langs) {
    const units = unitsFor(lang).filter(
      (u) => (!only || u.source === only) && (!section || u.section === section)
    );
    const local = units.flatMap(localIssues);
    // Context is the whole catalogue of the unit's own source.
    const context = (source: Source) => {
      const same = unitsFor(lang).filter((u) => u.source === source);
      return {
        english: Object.assign(
          {},
          ...same.map((u) => prefixed(u, u.english))
        ) as Strings,
        translated: Object.assign(
          {},
          ...same.map((u) => prefixed(u, u.translated))
        ) as Strings,
      };
    };
    if (dry) {
      for (const unit of units) {
        const catalogue = context(unit.source);
        const size = systemPrompt(
          lang,
          catalogue.english,
          catalogue.translated
        ).length;
        console.log(
          `--- ${lang} ${unit.source}/${unit.section}: ${Object.keys(unit.english).length} strings, review prompt ~${size} chars`
        );
      }
      continue;
    }
    // A few groups at a time, kept in catalogue order for the report.
    const results: UnitResult[] = new Array(units.length);
    let tokens = 0;
    let next = 0;
    const worker = async () => {
      while (next < units.length) {
        const index = next++;
        const unit = units[index];
        try {
          const { items, tokens: used } = await reviewUnit(
            lang,
            unit,
            context(unit.source),
            effort
          );
          tokens += used;
          results[index] = { unit, items };
          const flagged = items.filter((i) => i.verdict !== "ok").length;
          console.log(
            `${lang} ${unit.source}/${unit.section}: ${items.length} reviewed, ${flagged} flagged`
          );
        } catch (error) {
          results[index] = { unit, items: [], error: (error as Error).message };
          console.log(
            `${lang} ${unit.source}/${unit.section}: FAILED ${(error as Error).message}`
          );
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    const name = [lang, only, section].filter(Boolean).join("-");
    writeFileSync(
      join(outDir, `${name}.md`),
      markdown(lang, results, local, tokens)
    );
    writeFileSync(
      join(outDir, `${name}.json`),
      JSON.stringify({ results, local }, null, 1)
    );
    console.log(`\n${lang}: report in ${join(outDir, `${name}.md`)}`);
  }
}

/** Keys as "section.key" in the context catalogue (rules and explainers lack a shared prefix). */
function prefixed(unit: Unit, strings: Strings): Strings {
  if (
    unit.source === "app" ||
    (unit.source === "api" && unit.section !== "general")
  ) {
    return strings;
  }
  return Object.fromEntries(
    Object.entries(strings).map(([key, value]) => [
      `${unit.section}: ${key}`,
      value,
    ])
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
