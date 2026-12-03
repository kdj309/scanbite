import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Bitey, Button, Text, TextField } from "@/components";
import {
  colors,
  radii,
  screenGutter,
  sheetBottomPadding,
  spacing,
} from "@/theme";
import { parseBarcode } from "./barcode";
import type {
  LookupQuery,
  LookupSheetProps,
  LookupState,
  TypeBarcodeProps,
} from "./scanner.types";

export function TypeBarcode({ onCancel, onLookUp }: TypeBarcodeProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
  const barcode = parseBarcode(text);
  return (
    <KeyboardAvoidingView style={styles.sheetHost} behavior="padding">
      <View
        style={[
          styles.sheet,
          { paddingBottom: sheetBottomPadding(insets.bottom) },
        ]}
      >
        <TextField
          label={t("scanner.barcode")}
          placeholder={t("scanner.barcodeHint")}
          value={text}
          onChangeText={setText}
          keyboardType="number-pad"
          maxLength={17}
          autoFocus
          returnKeyType="search"
          onSubmitEditing={() => barcode && onLookUp(barcode)}
        />
        <Button
          title={t("scanner.lookUp")}
          disabled={!barcode}
          onPress={() => barcode && onLookUp(barcode)}
        />
        <Button title={t("scanner.cancel")} variant="link" onPress={onCancel} />
      </View>
    </KeyboardAvoidingView>
  );
}

/** "found" isn't a state here: the verdict screen replaces this one. */
export function lookupState(lookup: LookupQuery): LookupState {
  if (lookup.isError && lookup.error) {
    return { kind: "error", message: lookup.error.message };
  }
  return lookup.data?.result.found === false
    ? { kind: "notFound" }
    : { kind: "looking" };
}

export function LookupSheet({
  barcode,
  state,
  onRetry,
  onScanAnother,
}: LookupSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.sheetHost}>
      <View
        style={[
          styles.sheet,
          { paddingBottom: sheetBottomPadding(insets.bottom) },
        ]}
        accessibilityLiveRegion="polite"
      >
        {state.kind === "looking" && (
          <View style={styles.row}>
            <ActivityIndicator color={colors.brand} />
            <Text color="secondary">{t("scanner.looking", { barcode })}</Text>
          </View>
        )}
        {state.kind === "notFound" && (
          <>
            <View style={styles.row}>
              <Bitey size={56} />
              <View style={styles.fill}>
                <Text variant="h2">{t("scanner.newProduct")}</Text>
                <Text variant="caption">{t("scanner.newProductBody")}</Text>
              </View>
            </View>
            <Button title={t("scanner.scanAnother")} onPress={onScanAnother} />
          </>
        )}
        {state.kind === "error" && (
          <>
            <Text accessibilityRole="alert">
              {t("scanner.lookupFailed", { message: state.message })}
            </Text>
            <Button title={t("common.tryAgain")} onPress={onRetry} />
            <Button
              title={t("scanner.scanAnother")}
              variant="link"
              onPress={onScanAnother}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheetHost: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
  },
  sheet: {
    gap: spacing.sm,
    padding: screenGutter,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.background,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
