import { router } from "expo-router";
import { View } from "react-native";
import { useHousehold } from "@/features/household/api";
import { editLabel, openEdit } from "@/features/household/edit-link";
import { displayName, ownName } from "@/features/household/members";
import { joinNames } from "@/features/scans/recent";
import { usePersonDraft } from "@/features/add-person/draft";
import { SETUP_FLOW } from "@/features/add-person/flows";
import {
  addedPeople,
  WHO_OPTIONS,
  whoOptionText,
} from "@/features/add-person/model";
import type { TFunction } from "i18next";
import { OptionAvatar } from "@/features/add-person/option-avatar";
import { PersonTile, tileGrid } from "@/features/add-person/person-tile";
import { RequireHealthConsent } from "@/features/consent/require-health-consent";
import { useFinishSetup } from "@/features/onboarding/setup-seen";
import { StepScreen } from "@/features/add-person/step-screen";
import { useTranslation } from "react-i18next";

/** Family setup asks for consent first (design 0b), before any health info. */
export default function WhoRoute() {
  return (
    <RequireHealthConsent setup>
      <Who />
    </RequireHealthConsent>
  );
}

/** Pick one person to set up; come back here to add the next, or finish. */
function Who() {
  const { t } = useTranslation();
  const { start } = usePersonDraft();
  const household = useHousehold();
  const finishSetup = useFinishSetup();
  const added = addedPeople(household.data?.members ?? []);

  return (
    <StepScreen
      step={1}
      say={whoSay(added, t)}
      title={t("setup.who.title")}
      nextLabel={t("common.done")}
      onNext={() => void finishSetup("/onboarding/done")}
      nextDisabled={added.size === 0}
    >
      <View style={tileGrid.grid}>
        {WHO_OPTIONS.map((option) => {
          const avatar = <OptionAvatar option={option} />;
          const text = whoOptionText(option, t);
          // One tile is one person; more come later from the Family screen.
          const [person] = added.get(option.relationship) ?? [];
          if (person) {
            return (
              <PersonTile
                key={option.relationship}
                title={text.title}
                subtitle={ownName(person) ?? text.subtitle}
                leading={avatar}
                edit={{
                  label: editLabel(person, t),
                  onPress: () => openEdit(person),
                }}
                style={tileGrid.tile}
              />
            );
          }
          return (
            <PersonTile
              key={option.relationship}
              title={text.title}
              subtitle={text.subtitle}
              leading={avatar}
              onPress={() => {
                start(option.relationship);
                router.push(SETUP_FLOW.about);
              }}
              style={tileGrid.tile}
            />
          );
        })}
      </View>
    </StepScreen>
  );
}

/** Bitey names who's in so far (design 0a), or explains the step. */
function whoSay(added: ReturnType<typeof addedPeople>, t: TFunction): string {
  const people = [...added.values()].flat();
  if (people.length === 0) {
    return t("setup.who.sayEmpty");
  }
  const names = people.map((person) => displayName(person, t));
  // "You are", like a group: plural unless it's one other person.
  const one = people.length === 1 && people[0].relationship !== "self";
  return t("setup.who.sayAdded", {
    names: joinNames(names, t("common.and")),
    count: one ? 1 : 2,
  });
}
