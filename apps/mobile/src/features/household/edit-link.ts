import type { HouseholdMember } from "@foodscanner/shared";
import { router } from "expo-router";
import type { TFunction } from "i18next";

/** The ✎ button's screen-reader label. */
export function editLabel(member: HouseholdMember, t: TFunction): string {
  return member.relationship === "self"
    ? t("person.editSelf")
    : t("person.editOther", { name: member.name });
}

export function openEdit(member: HouseholdMember) {
  router.push({ pathname: "/family/[id]", params: { id: member.id } });
}
