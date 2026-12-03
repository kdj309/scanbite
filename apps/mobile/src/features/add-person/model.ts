import { randomUUID } from "expo-crypto";
import { hasDetails } from "@/features/household/members";
import type { AgeBand } from "@/features/household/profile-options";
import type {
  AllergenCode,
  HouseholdMember,
  CreateHouseholdMemberRequest,
  HealthConditionCode,
  MemberConsentBasis,
  Relationship,
  UpdateHouseholdMemberRequest,
} from "@foodscanner/shared";
import type { WhoOption } from "./add-person.types";
import type { TFunction } from "i18next";

/**
 * "Who do you shop for?" tiles. One tile is one person; anyone else (a
 * second parent, a second child) is added later from the Family screen.
 */
export const WHO_OPTIONS: readonly WhoOption[] = [
  { relationship: "self", initials: "Me" },
  { relationship: "spouse", icon: "heart" },
  { relationship: "parent", initials: "P" },
  { relationship: "child", initials: "K" },
  { relationship: "other", initials: "+" },
];

/** A tile's words, in the app's language: "Parent", "Mom, Dad, in-law". */
export function whoOptionText(option: WhoOption, t: TFunction) {
  return {
    title: t(`setup.options.${option.relationship}.title`),
    subtitle: t(`setup.options.${option.relationship}.subtitle`),
  };
}

/** The person being set up, until their last step saves them. */
export type DraftPerson = {
  relationship: Relationship;
  /** Optional for "Me". */
  name: string;
  ageBand?: AgeBand;
  conditions: HealthConditionCode[];
  allergies: AllergenCode[];
  /** Made once when drafted and sent with the create, so a retried save
   *  (its response lost) updates this person instead of adding them twice. */
  clientId: string;
  /**
   * The statement ticked on their conditions step (design 8c), not just
   * yes/no: if the age later changes what's being confirmed (guardian vs
   * agreed), the old tick no longer counts. Not asked for "Me".
   */
  permissionFor: MemberConsentBasis | null;
};

export function newPerson(relationship: Relationship): DraftPerson {
  return {
    relationship,
    name: "",
    conditions: [],
    allergies: [],
    clientId: randomUUID(),
    permissionFor: null,
  };
}

/** Under 18: a parent's or guardian's consent (DPDP Act 2023). */
const CHILD_AGE_BANDS: ReadonlySet<AgeBand> = new Set(["0–12", "13–17"]);

/**
 * Why we may hold this person's details (design 8c): a child needs their
 * parent or guardian; an adult needs to have agreed. A "Child" with no age
 * given counts as a child: the stricter reading.
 */
export function consentBasis(person: DraftPerson): MemberConsentBasis {
  if (person.ageBand) {
    return CHILD_AGE_BANDS.has(person.ageBand) ? "guardian" : "member_agreed";
  }
  return person.relationship === "child" ? "guardian" : "member_agreed";
}

/** Ticked for what's being confirmed now (it changes with their age). */
export function hasPermission(person: DraftPerson): boolean {
  return person.permissionFor === consentBasis(person);
}

/** The tick's words: "I'm Aarav's parent or guardian". */
export function permissionText(person: DraftPerson, t: TFunction): string {
  const name = person.name.trim();
  if (consentBasis(person) === "guardian") {
    return name
      ? t("setup.permission.guardianNamed", { name })
      : t("setup.permission.guardian");
  }
  return name
    ? t("setup.permission.agreedNamed", { name })
    : t("setup.permission.agreed");
}

/** Relationships that are one person: never offered twice. */
const ONE_PERSON: ReadonlySet<Relationship> = new Set(["self", "spouse"]);

/**
 * What "Add family member" offers: never "Me" (you're always in), and no
 * other one-person choice that's already taken (a second partner).
 */
export function addOptions(
  members: readonly HouseholdMember[]
): typeof WHO_OPTIONS {
  return WHO_OPTIONS.filter(
    ({ relationship }) =>
      relationship !== "self" &&
      !(
        ONE_PERSON.has(relationship) &&
        members.some((member) => member.relationship === relationship)
      )
  );
}

/**
 * Who's in the family so far, by relationship: their tiles show "Added"
 * with an edit button. "You" counts once something about you was added.
 */
export function addedPeople(
  members: readonly HouseholdMember[]
): Map<Relationship, HouseholdMember[]> {
  const added = new Map<Relationship, HouseholdMember[]>();
  for (const member of members) {
    if (hasDetails(member)) {
      added.set(member.relationship, [
        ...(added.get(member.relationship) ?? []),
        member,
      ]);
    }
  }
  return added;
}

/** What Bitey says and the title, per step, for this person. */
export function stepCopy(person: DraftPerson, t: TFunction) {
  const self = person.relationship === "self";
  const name = person.name.trim() || t("common.them");
  return {
    aboutTitle: self ? t("setup.about.titleSelf") : t("setup.about.titleOther"),
    aboutSay: self ? t("setup.about.saySelf") : t("setup.about.sayOther"),
    conditionsTitle: self
      ? t("setup.conditions.titleSelf")
      : t("setup.conditions.titleOther", { name }),
    conditionsSay: t("setup.conditions.say"),
    allergiesTitle: t("setup.allergies.title"),
    allergiesSay: self
      ? t("setup.allergies.saySelf")
      : t("setup.allergies.sayOther", { name }),
  };
}

type SaveRequest =
  | { kind: "update"; id: string; body: UpdateHouseholdMemberRequest }
  | { kind: "create"; body: CreateHouseholdMemberRequest };

/**
 * "Me" updates the member every account starts with; anyone else is
 * created (a retry with the same client id updates instead of duplicating).
 */
export function saveRequest(person: DraftPerson, selfId: string): SaveRequest {
  const profile = {
    age_band: person.ageBand,
    conditions: person.conditions,
    allergies: person.allergies,
  };
  if (person.relationship === "self") {
    // Optional for you: left empty, your member keeps its default name.
    const name = person.name.trim();
    return {
      kind: "update",
      id: selfId,
      body: name ? { ...profile, name } : profile,
    };
  }
  return {
    kind: "create",
    body: {
      ...profile,
      name: person.name.trim(),
      relationship: person.relationship,
      client_id: person.clientId,
      // Only what they confirmed; without it the server refuses the save.
      consent_basis: hasPermission(person) ? consentBasis(person) : undefined,
    },
  };
}
