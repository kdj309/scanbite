import type {
  HouseholdMember,
  MemberVerdict,
  ProductFoundResponse,
  Severity,
  VerdictReason,
} from "@foodscanner/shared";
import type { TFunction } from "i18next";
import type { VerdictTone } from "@/components";
import { healthChecks, memberInitial } from "@/features/household/members";
import { joinNames, sentenceName } from "@/features/scans/recent";
import type { FlagGroup } from "./verdict.types";

/** Everyone together, or one person's id. */
export const ALL = "all";

/** Each row's mark: passed, or the flag's own severity. */
export type MoreItem = { title: string; detail: string; tone: "ok" | Severity };

/** What the verdict screen shows for whoever is selected (design S2/S5). */
export type VerdictView = {
  severity: VerdictTone;
  badge: string;
  checkedFor: string;
  reasonLabel: string;
  title: string;
  line: string;
  /** The main reason's rule, for "Why does this matter?". */
  whyRuleId?: string;
  more: { title: string; items: MoreItem[] };
  /** Set when nothing personal was checked: who to add conditions for. */
  addConditionsFor?: HouseholdMember;
  /** Avoid or Caution: offer better options, not buy links. */
  flagged: boolean;
};

export type PersonOption = {
  id: string;
  name: string;
  /** On their ring: a first letter, or the language's own for "you". */
  initial: string;
  severity: VerdictTone;
};

/** One person's verdict, with their household member. */
type Person = { member: HouseholdMember; verdict: MemberVerdict };

function people(
  result: ProductFoundResponse,
  members: readonly HouseholdMember[]
): Person[] {
  return result.members.flatMap((verdict) => {
    const member = members.find((m) => m.id === verdict.member_id);
    return member ? [{ member, verdict }] : [];
  });
}

/**
 * Who the screen opens on: whoever it was scanned for, else the person it's
 * worst for (no tap needed), else everyone when it's fine for all.
 */
export function defaultSelection(
  result: ProductFoundResponse,
  scannedFor: string | undefined
): string {
  if (scannedFor && result.members.some((m) => m.member_id === scannedFor)) {
    return scannedFor;
  }
  return result.overall.severity !== "green" && result.overall.member_id
    ? result.overall.member_id
    : ALL;
}

/** "See it for": All, then everyone in household order. */
export function personOptions(
  result: ProductFoundResponse,
  members: readonly HouseholdMember[],
  t: TFunction
): PersonOption[] {
  return [
    {
      id: ALL,
      name: t("verdict.all"),
      initial: "",
      severity: result.overall.severity,
    },
    ...people(result, members).map(({ member, verdict }): PersonOption => ({
      id: member.id,
      name: member.relationship === "self" ? t("common.you") : member.name,
      initial: memberInitial(member, t),
      severity: verdict.has_health_profile ? verdict.verdict.severity : "none",
    })),
  ];
}

export function verdictView(
  result: ProductFoundResponse,
  members: readonly HouseholdMember[],
  selected: string,
  t: TFunction
): VerdictView {
  const everyone = people(result, members);
  const person = everyone.find(({ member }) => member.id === selected);
  if (person) {
    return person.verdict.has_health_profile
      ? personView(person, t)
      : notCheckedView(person, t);
  }
  const checked = everyone.filter(({ verdict }) => verdict.has_health_profile);
  if (checked.length === 0) {
    return generalView(result, everyone, t);
  }
  return allView(result, checked, everyone.length, t);
}

const isFlag = (reason: VerdictReason) => reason.kind === "flag";

/**
 * The heading for the reasons after the main one: "Also flagged" only when
 * one of them is a flag. Things we couldn't check aren't flags, so on their
 * own they read "Couldn't check" (never "Also flagged" under a Safe).
 */
function moreTitle(rest: readonly VerdictReason[], t: TFunction): string {
  return rest.some(isFlag)
    ? t("verdict.alsoFlagged")
    : t("verdict.couldntCheck");
}

/** A flag keeps its severity; a gap we couldn't check reads as caution. */
function asItem(reason: VerdictReason): MoreItem {
  return {
    title: reason.label,
    detail: reason.text,
    tone: reason.kind === "flag" ? reason.severity : "yellow",
  };
}

function personView({ member, verdict }: Person, t: TFunction): VerdictView {
  const { severity, reasons } = verdict.verdict;
  const name = sentenceName(member, t);
  const checks = healthChecks(member, t);
  const base = {
    severity,
    badge: t("scans.verdictFor", {
      severity: t(`severity.${severity}`),
      who: name,
    }),
    checkedFor:
      member.relationship === "self"
        ? t("verdict2.checkedForYou", { checks: shortList(checks) })
        : t("verdict.checkedForNamed", { name, checks: shortList(checks) }),
  };
  const [main, ...rest] = reasons;
  if (main && isFlag(main)) {
    return {
      ...base,
      reasonLabel: t("verdict.mainReason"),
      title: main.label,
      line: main.text,
      whyRuleId: main.rule_id,
      more: { title: moreTitle(rest, t), items: rest.map(asItem).filter(once) },
      flagged: true,
    };
  }
  if (severity !== "green") {
    // A Caution with no flag: only things we couldn't check (design 2b).
    return {
      ...base,
      ...gapsCard(reasons, t),
      more: whatWeChecked(verdict, t),
      flagged: true,
    };
  }
  return {
    ...base,
    reasonLabel: t("verdict.result"),
    title: t("verdict.nothingFlagged"),
    line: t("verdict.noConflict", {
      whose: possessive(member, t),
      checks: joinNames(checks, t("common.and")),
    }),
    more: whatWeChecked(verdict, t),
    flagged: false,
  };
}

/**
 * The All badge: only the worst verdict and who it's for (design 2/2a).
 * "See it for" below shows everyone's own verdict.
 */
function familyBadge(
  severity: Severity,
  checked: readonly Person[],
  familySize: number,
  t: TFunction
): string {
  const who = checked.filter(
    ({ verdict }) => verdict.verdict.severity === severity
  );
  const word = t(`severity.${severity}`);
  if (who.length === 1) {
    return t("scans.verdictFor", {
      severity: word,
      who: sentenceName(who[0].member, t),
    });
  }
  return who.length === familySize
    ? t("verdict.forEveryone", { severity: word })
    : t("verdict.forCount", { severity: word, count: who.length });
}

/**
 * "Couldn't check everything": names what wasn't on the label, never
 * "Nothing flagged" next to a Caution (design 2b).
 */
function gapsCard(
  reasons: readonly VerdictReason[],
  t: TFunction,
  nothingElse = false
) {
  const topics = reasons
    .flatMap((reason) =>
      reason.kind === "unchecked" ? [reason.topic.toLowerCase()] : []
    )
    .filter((topic, i, all) => all.indexOf(topic) === i);
  const line =
    topics.length === 0
      ? t("verdict.someUnchecked")
      : capitalize(
          t("verdict.notOnLabel", {
            topics: joinNames(topics, t("common.and")),
            count: topics.length,
          })
        );
  return {
    reasonLabel: t("verdict.result"),
    title: t("verdict.couldntCheckAll"),
    line: nothingElse ? `${line} ${t("verdict.nothingElse")}` : line,
  };
}

function notCheckedView(
  { member, verdict }: Person,
  t: TFunction
): VerdictView {
  const self = member.relationship === "self";
  return {
    severity: "none",
    badge: self
      ? t("verdict.analyzeYou")
      : t("verdict.analyzeNamed", { name: member.name }),
    checkedFor: t("verdict.notCheckedFor", { name: sentenceName(member, t) }),
    reasonLabel: t("verdict.personalCheck"),
    title: t("verdict.noConditions"),
    line: self
      ? t("verdict.tellMeYou")
      : t("verdict.addTheirs", { name: member.name }),
    more: {
      title: t("verdict.generalCheck"),
      items: verdict.verdict.reasons.map(asItem).filter(once),
    },
    addConditionsFor: member,
    flagged: verdict.verdict.severity !== "green",
  };
}

/** Nobody has conditions yet: the general verdict, and a nudge to set up. */
function generalView(
  result: ProductFoundResponse,
  everyone: readonly Person[],
  t: TFunction
): VerdictView {
  const severity = result.overall.severity;
  // Without conditions everyone gets the same, general verdict.
  const reasons = everyone[0]?.verdict.verdict.reasons ?? [];
  const [main, ...rest] = reasons;
  const self = everyone.find(({ member }) => member.relationship === "self");
  if (severity !== "green" && !(main && isFlag(main))) {
    return {
      severity,
      badge: t("scans.general", { severity: t(`severity.${severity}`) }),
      checkedFor: t("verdict.notCheckedFamily"),
      ...gapsCard(reasons, t),
      more: {
        title: t("verdict.whatWeChecked"),
        items: reasons.map(asItem).filter(once),
      },
      addConditionsFor: self?.member,
      flagged: true,
    };
  }
  // The main reason only when it's a flag; with nothing flagged, every
  // reason (things we couldn't check) belongs in the list below.
  const lead = main && isFlag(main) ? main : undefined;
  const others = lead ? rest : reasons;
  return {
    severity,
    badge: t("scans.general", { severity: t(`severity.${severity}`) }),
    checkedFor: t("verdict.notCheckedFamily"),
    reasonLabel: t("verdict.generalCheck"),
    title: lead?.label ?? t("verdict.nothingFlagged"),
    line: lead?.text ?? t("verdict.nothingGeneral"),
    whyRuleId: lead?.rule_id,
    more: {
      title: moreTitle(others, t),
      items: others.map(asItem).filter(once),
    },
    addConditionsFor: self?.member,
    flagged: severity !== "green",
  };
}

function allView(
  result: ProductFoundResponse,
  checked: readonly Person[],
  familySize: number,
  t: TFunction
): VerdictView {
  const severity = result.overall.severity;
  const names = checked.map(({ member }) => sentenceName(member, t));
  const base = {
    severity,
    badge: familyBadge(severity, checked, familySize, t),
    checkedFor:
      checked.length > 2
        ? t("scans.checkedForCount", { count: checked.length })
        : t("scans.checkedFor", { names: joinNames(names, t("scans.amp")) }),
  };
  // Others can tie the overall member's severity with a real flag while
  // the overall member has only gaps: look at everyone at that level.
  const atWorst = checked
    .filter(({ verdict }) => verdict.verdict.severity === severity)
    .sort(
      (a, b) =>
        Number(b.member.id === result.overall.member_id) -
        Number(a.member.id === result.overall.member_id)
    );
  const main = (atWorst.length > 0 ? atWorst : checked)
    .flatMap(({ verdict }) => verdict.verdict.reasons)
    .find(isFlag);
  const everyonesChecks = {
    title: t("verdict.whatWeChecked"),
    items: checked
      .flatMap(({ verdict }) => whatWeChecked(verdict, t).items)
      .filter(once),
  };
  if (severity !== "green" && !main) {
    return {
      ...base,
      ...gapsCard(
        checked.flatMap(({ verdict }) => verdict.verdict.reasons),
        t,
        true
      ),
      more: everyonesChecks,
      flagged: true,
    };
  }
  if (severity === "green" || !main) {
    return {
      ...base,
      reasonLabel: t("verdict.result"),
      title: t("verdict.nothingFlagged"),
      line: t("verdict.goodForFamily"),
      more: everyonesChecks,
      flagged: false,
    };
  }
  return {
    ...base,
    reasonLabel: t("verdict.biggestConcern"),
    title: main.label,
    line: main.text,
    whyRuleId: main.rule_id,
    more: {
      title: t("verdict.alsoFlagged"),
      items: alsoFlagged(checked, main.rule_id, t),
    },
    flagged: true,
  };
}

/** Every other flag across the family, once each: "Caution for Amma". */
function alsoFlagged(
  checked: readonly Person[],
  mainRuleId: string,
  t: TFunction
): MoreItem[] {
  const byRule = new Map<string, FlagGroup>();
  for (const { member, verdict } of checked) {
    for (const reason of verdict.verdict.reasons) {
      if (reason.kind !== "flag" || reason.rule_id === mainRuleId) {
        continue;
      }
      const entry = byRule.get(reason.rule_id) ?? {
        label: reason.label,
        worst: reason.severity,
        names: [],
      };
      if (reason.severity === "red") {
        entry.worst = "red";
      }
      entry.names.push(sentenceName(member, t));
      byRule.set(reason.rule_id, entry);
    }
  }
  return [...byRule.values()].map(({ label, worst, names }) => ({
    title: label,
    detail: t("scans.verdictFor", {
      severity: t(`severity.${worst}`),
      who: joinNames(names, t("scans.amp")),
    }),
    tone: worst,
  }));
}

/** Safe: what passed, then anything we couldn't check. */
function whatWeChecked(
  verdict: MemberVerdict,
  t: TFunction
): VerdictView["more"] {
  return {
    title: t("verdict.whatWeChecked"),
    items: [
      ...verdict.verdict.checked.map((check) => ({
        title: check.label,
        detail:
          check.for.length > 0
            ? t("verdict.fineFor", { names: check.for.join(", ") })
            : t("verdict.withinLimits"),
        tone: "ok" as const,
      })),
      ...verdict.verdict.reasons.map(asItem),
    ].filter(once),
  };
}

/** Different rules can share a label ("Sugar not checked"): list it once. */
function once(item: MoreItem, i: number, items: readonly MoreItem[]): boolean {
  return items.findIndex((other) => other.title === item.title) === i;
}

/** "Sugar, BP +4": two, then a count, so the chip stays one line. */
function shortList(items: readonly string[]): string {
  const shown = items.slice(0, 2).join(", ");
  return items.length > 2 ? `${shown} +${items.length - 2}` : shown;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function possessive(member: HouseholdMember, t: TFunction): string {
  return member.relationship === "self"
    ? t("home.yours")
    : t("home.theirs", { name: member.name });
}
