import type { TFunction } from "i18next";
import type { HouseholdMember, Scan, Severity } from "@foodscanner/shared";
import { hasHealthProfile } from "@/features/household/members";
import type { VerdictRings } from "./scans.types";

const RANK: Record<Severity, number> = { green: 0, yellow: 1, red: 2 };

/** Someone a scan checked personally, and their verdict at the time. */
export type CheckedVerdict = { member: HouseholdMember; severity: Severity };

/** No ingredients were read: no verdict to colour or ring (design 2c). */
function unread(scan: Scan): boolean {
  return scan.product?.has_ingredients === false;
}

/**
 * The verdicts that were personal: people who have conditions or allergies
 * (anyone else got the general verdict). Someone added after the scan
 * wasn't checked, so isn't listed.
 */
export function checkedVerdicts(
  scan: Scan,
  members: readonly HouseholdMember[]
): CheckedVerdict[] {
  if (unread(scan)) {
    return [];
  }
  return members.filter(hasHealthProfile).flatMap((member) => {
    const verdict = scan.verdicts.find((v) => v.member_id === member.id);
    return verdict ? [{ member, severity: verdict.severity }] : [];
  });
}

/** The row's colour: the worst personal verdict, else the general one. */
export function scanSeverity(
  scan: Scan,
  checked: readonly CheckedVerdict[]
): Severity | null {
  if (unread(scan)) {
    return null;
  }
  if (checked.length === 0) {
    return scan.severity;
  }
  return checked.reduce<Severity>(
    (worst, { severity }) => (RANK[severity] > RANK[worst] ? severity : worst),
    "green"
  );
}

/** Rings shown on a row; the rest fold into "+N" (design 1c). */
const MAX_RINGS = 2;

/** The worst verdicts as rings, and how many more people there are. */
export function ringsFor(checked: readonly CheckedVerdict[]): VerdictRings {
  const worstFirst = [...checked].sort(
    (a, b) => RANK[b.severity] - RANK[a.severity]
  );
  return {
    shown: worstFirst.slice(0, MAX_RINGS),
    more: Math.max(0, worstFirst.length - MAX_RINGS),
  };
}

/** "Avoid for Papa · Caution for Amma", worst first. */
export function scanSummary(
  scan: Scan,
  checked: readonly CheckedVerdict[],
  t: TFunction
): string {
  if (!scan.found || scan.severity === null) {
    return t("scans.notFound");
  }
  if (unread(scan)) {
    return t("scans.unread");
  }
  if (checked.length === 0) {
    return t("scans.general", { severity: t(`severity.${scan.severity}`) });
  }
  return verdictSummary(checked, t);
}

/** "Avoid for Papa · Caution for Amma", or "Safe for everyone". */
export function verdictSummary(
  checked: readonly CheckedVerdict[],
  t: TFunction
): string {
  const parts = (["red", "yellow"] as const).flatMap((severity) => {
    const names = checked
      .filter((verdict) => verdict.severity === severity)
      .map(({ member }) => sentenceName(member, t));
    if (names.length === 0) {
      return [];
    }
    return [
      t("scans.verdictFor", {
        severity: t(`severity.${severity}`),
        who: who(names, checked.length, t),
      }),
    ];
  });
  if (parts.length > 0) {
    return parts.join(" · ");
  }
  return checked.length === 1
    ? t("scans.verdictFor", {
        severity: t("severity.green"),
        who: sentenceName(checked[0].member, t),
      })
    : t("scans.safeForAll");
}

/** "Papa", "both", "everyone" or "Amma & Papa". */
function who(names: string[], checkedCount: number, t: TFunction): string {
  if (names.length === checkedCount && checkedCount > 1) {
    return checkedCount === 2 ? t("scans.both") : t("scans.everyone");
  }
  return joinNames(names, t("scans.amp"));
}

/** Mid-sentence: "for you", "for Papa". */
export function sentenceName(
  member: Pick<HouseholdMember, "relationship" | "name">,
  t: TFunction
): string {
  return member.relationship === "self" ? t("scans.you") : member.name;
}

/** "Amma", "Amma and Papa", "Amma, Papa and you". */
export function joinNames(names: readonly string[], and: string): string {
  return names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

/**
 * "Just now", "5 min ago", "3 hr ago", "Yesterday", "12 Oct": older dates
 * in the app language's own month names.
 */
export function timeAgo(
  iso: string,
  t: TFunction,
  language: string,
  now: Date = new Date()
): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) {
    return t("scans.justNow");
  }
  if (minutes < 60) {
    return t("scans.minAgo", { count: minutes });
  }
  const days = calendarDaysBetween(then, now);
  if (days === 0) {
    return t("scans.hrAgo", { count: Math.floor(minutes / 60) });
  }
  if (days === 1) {
    return t("scans.yesterday");
  }
  return then.toLocaleDateString(`${language}-IN`, {
    day: "numeric",
    month: "short",
  });
}

function calendarDaysBetween(earlier: Date, later: Date): number {
  const day = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((day(later) - day(earlier)) / 86_400_000);
}
