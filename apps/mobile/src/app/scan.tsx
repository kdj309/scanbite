import { useCameraPermissions } from "expo-camera";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Scanner } from "@/features/scanner/scanner";
import type { ScanParams } from "@/features/scanner/scanner.types";
import { colors } from "@/theme";

/** The scanner (design S10), once the camera permission is known. */
export default function Scan() {
  const {
    for: memberId,
    label,
    noBarcode,
    replaces,
  } = useLocalSearchParams<ScanParams>();
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return <View style={styles.camera} />;
  }
  return (
    <Scanner
      memberId={memberId}
      label={label}
      noBarcode={noBarcode !== undefined}
      replaces={replaces}
      permission={permission}
      onAllow={requestPermission}
    />
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: colors.ink },
});
