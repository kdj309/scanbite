import { Animated, StyleSheet, View } from "react-native";
import { useLoop } from "@/hooks/use-loop";
import { colors } from "@/theme";
import type { ViewfinderProps } from "./scanner.types";

const FRAME_HEIGHT = 170;
const CORNER = 34;

/** The frame with mango corners and a sweeping line (design S10). */
export function Viewfinder({ scanning }: ViewfinderProps) {
  const progress = useLoop(1800);
  const translateY = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, FRAME_HEIGHT - 6, 0],
  });
  return (
    <View
      style={styles.frame}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
      {scanning && (
        <Animated.View style={[styles.line, { transform: [{ translateY }] }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: "center",
    width: 280,
    height: FRAME_HEIGHT,
  },
  corner: {
    position: "absolute",
    width: CORNER,
    height: CORNER,
    borderColor: colors.mango,
  },
  tl: {
    top: 0,
    left: 0,
    borderTopWidth: 5,
    borderLeftWidth: 5,
    borderTopLeftRadius: 14,
  },
  tr: {
    top: 0,
    right: 0,
    borderTopWidth: 5,
    borderRightWidth: 5,
    borderTopRightRadius: 14,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderBottomLeftRadius: 14,
  },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 5,
    borderRightWidth: 5,
    borderBottomRightRadius: 14,
  },
  line: {
    position: "absolute",
    left: 14,
    right: 14,
    top: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.mango,
  },
});
