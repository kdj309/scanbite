import type { AllergenCode, HealthConditionCode } from "@foodscanner/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  ChoiceRow,
  SelectPill,
  SelectTile,
  TextField,
} from "@/components";
import { spacing } from "@/theme";
import {
  AGE_BANDS,
  MAIN_ALLERGIES,
  MAIN_CONDITIONS,
  MORE_ALLERGIES,
  MORE_CONDITIONS,
  toggled,
} from "./profile-options";
import type { AgePickerProps, NameFieldProps } from "./household.types";
import { useTranslation } from "react-i18next";

type PickerProps<T> = {
  value: readonly T[];
  onChange: (value: T[]) => void;
};

/** What to call them; optional only for you. */
export function NameField({ relationship, value, onChange }: NameFieldProps) {
  const { t } = useTranslation();
  const self = relationship === "self";
  return (
    <TextField
      label={self ? t("person.nameSelf") : t("person.nameOther")}
      placeholder={t(`person.placeholder.${relationship}`)}
      value={value}
      onChangeText={onChange}
      autoCapitalize="words"
      autoComplete={self ? "name" : "off"}
      returnKeyType="done"
      maxLength={40}
    />
  );
}

/** The age bands in one row; "a ballpark is fine". */
export function AgePicker({ value, onChange }: AgePickerProps) {
  const { t } = useTranslation();
  return (
    <ChoiceRow
      label={t("person.age")}
      options={AGE_BANDS}
      value={value}
      onChange={onChange}
    />
  );
}

/** Six condition tiles, the other four behind "More conditions". */
export function ConditionsPicker({
  value,
  onChange,
}: PickerProps<HealthConditionCode>) {
  const { t } = useTranslation();
  // Open from the start if something in it is already picked.
  const [showMore, setShowMore] = useState(() =>
    value.some((code) => MORE_CONDITIONS.includes(code))
  );
  const toggle = (code: HealthConditionCode) => onChange(toggled(value, code));

  return (
    <View style={styles.section}>
      <View style={styles.grid}>
        {MAIN_CONDITIONS.map((code) => (
          <SelectTile
            key={code}
            title={t(`conditions.${code}.short`)}
            subtitle={t(`conditions.${code}.long`)}
            selected={value.includes(code)}
            onToggle={() => toggle(code)}
            style={styles.tile}
          />
        ))}
      </View>
      <Button
        variant="link"
        title={
          showMore
            ? t("person.fewerConditions")
            : t("person.moreConditions", { count: MORE_CONDITIONS.length })
        }
        onPress={() => setShowMore((shown) => !shown)}
        accessibilityState={{ expanded: showMore }}
      />
      {showMore && (
        <View style={styles.pills}>
          {MORE_CONDITIONS.map((code) => (
            <SelectPill
              key={code}
              label={t(`conditions.${code}.short`)}
              accessibilityLabel={t(`conditions.${code}.long`)}
              selected={value.includes(code)}
              onToggle={() => toggle(code)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/** The eight common allergens, the other three behind "More allergies". */
export function AllergiesPicker({
  value,
  onChange,
}: PickerProps<AllergenCode>) {
  const { t } = useTranslation();
  const [showMore, setShowMore] = useState(() =>
    value.some((code) => MORE_ALLERGIES.includes(code))
  );

  return (
    <View style={styles.section}>
      <View style={styles.pills}>
        {[...MAIN_ALLERGIES, ...(showMore ? MORE_ALLERGIES : [])].map(
          (code) => (
            <SelectPill
              key={code}
              label={t(`allergens.${code}`)}
              selected={value.includes(code)}
              onToggle={() => onChange(toggled(value, code))}
            />
          )
        )}
      </View>
      <Button
        variant="link"
        title={
          showMore
            ? t("person.fewerAllergies")
            : t("person.moreAllergies", { count: MORE_ALLERGIES.length })
        }
        onPress={() => setShowMore((shown) => !shown)}
        accessibilityState={{ expanded: showMore }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xxs },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  // Three per row.
  tile: { width: "31.5%" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
});
