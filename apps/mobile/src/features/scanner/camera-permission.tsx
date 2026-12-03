import { Linking, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Bitey, Button, IconButton, Text } from "@/components";
import { closeScreen } from "@/navigation/close-screen";
import { colors, screenGutter, spacing } from "@/theme";
import type { CameraPermissionProps } from "./scanner.types";

/** Before the first scan: ask for the camera, or point to Settings. */
export function CameraPermission({
  permission,
  onAllow,
  onType,
}: CameraPermissionProps) {
  const { t } = useTranslation();
  return (
    <SafeAreaView style={styles.permission}>
      <IconButton
        icon="close"
        label={t("scanner.close")}
        onPress={closeScreen}
      />
      <View style={styles.permissionBody}>
        <Bitey size={110} />
        <Text variant="h1" style={styles.centered}>
          {t("scanner.cameraTitle")}
        </Text>
        <Text color="secondary" style={styles.centered}>
          {t("scanner.cameraBody")}
        </Text>
      </View>
      <View style={styles.actions}>
        {permission.canAskAgain ? (
          <Button
            title={t("scanner.allowCamera")}
            onPress={() => void onAllow()}
          />
        ) : (
          <Button
            title={t("scanner.openSettings")}
            onPress={() => void Linking.openSettings()}
          />
        )}
        <Button
          title={t("scanner.type")}
          variant="link"
          onPress={onType}
          style={styles.centerSelf}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  permission: {
    flex: 1,
    padding: screenGutter,
    backgroundColor: colors.background,
  },
  permissionBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  centered: { textAlign: "center" },
  actions: { gap: 10 },
  centerSelf: { alignSelf: "center" },
});
