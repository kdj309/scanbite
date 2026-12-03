import type { HouseholdMember } from "@foodscanner/shared";
import type { TFunction } from "i18next";
import { healthChecks } from "@/features/household/members";
import { joinNames, sentenceName } from "@/features/scans/recent";
import type { ScanCardCopy } from "./home.types";

/**
 * The scan card's words for who scans are checked for (people with
 * conditions or allergies): nobody yet, one person, or the family.
 */
export function scanCardCopy(
  checked: readonly HouseholdMember[],
  t: TFunction
): ScanCardCopy {
  if (checked.length === 0) {
    return { title: t("home.scanProduct"), subtitle: t("home.pointAtBarcode") };
  }
  const and = t("common.and");
  if (checked.length === 1) {
    const [member] = checked;
    return {
      title: t("home.scanFor", { name: sentenceName(member, t) }),
      subtitle: t("home.checks", {
        whose: possessive(member, t),
        what: joinNames(healthChecks(member, t), and),
      }),
    };
  }
  return {
    title: t("home.scanForEveryone"),
    subtitle:
      checked.length > 2
        ? t("home.checksAll", { count: checked.length })
        : t("home.checksTogether", {
            names: joinNames(
              checked.map((member) => sentenceName(member, t)),
              and
            ),
          }),
  };
}

function possessive(member: HouseholdMember, t: TFunction): string {
  return member.relationship === "self"
    ? t("home.yours")
    : t("home.theirs", { name: member.name });
}
