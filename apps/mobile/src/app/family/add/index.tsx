import { router } from "expo-router";
import { View } from "react-native";
import { usePersonDraft } from "@/features/add-person/draft";
import { ADD_FLOW } from "@/features/add-person/flows";
import { addOptions, whoOptionText } from "@/features/add-person/model";
import { OptionAvatar } from "@/features/add-person/option-avatar";
import { PersonTile, tileGrid } from "@/features/add-person/person-tile";
import { StepScreen } from "@/features/add-person/step-screen";
import { useHousehold } from "@/features/household/api";
import { useTranslation } from "react-i18next";

/** Family → "Add family member": pick who, then the same steps as setup. */
export default function AddMember() {
  const { t } = useTranslation();
  const { start } = usePersonDraft();
  const household = useHousehold();
  const options = addOptions(household.data?.members ?? []);

  return (
    <StepScreen step={1} say={t("setup.addSay")} title={t("setup.addTitle")}>
      <View style={tileGrid.grid}>
        {options.map((option) => (
          <PersonTile
            key={option.relationship}
            title={whoOptionText(option, t).title}
            subtitle={whoOptionText(option, t).subtitle}
            leading={<OptionAvatar option={option} />}
            onPress={() => {
              start(option.relationship);
              router.push(ADD_FLOW.about);
            }}
            style={tileGrid.tile}
          />
        ))}
      </View>
    </StepScreen>
  );
}
