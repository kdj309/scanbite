import { CameraView } from "expo-camera";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { IconButton, Text } from "@/components";
import { useHousehold } from "@/features/household/api";
import { LabelFlow } from "@/features/label/label-flow";
import { useOutbox } from "@/features/outbox/outbox-provider";
import { ReadyBanner, ScannerPill } from "@/features/outbox/scanner-pill";
import type { OutboxEntry } from "@/features/outbox/outbox.types";
import { closeScreen } from "@/navigation/close-screen";
import { colors, radii, screenGutter, spacing } from "@/theme";
import { BARCODE_TYPES } from "./barcode";
import { CameraPermission } from "./camera-permission";
import { LookupSheet, lookupState, TypeBarcode } from "./lookup-sheets";
import { openLabelResult } from "./open-result";
import type { ScannerProps, ZoomStep } from "./scanner.types";
import { useBarcodeLookup } from "./use-barcode-lookup";
import { useCameraRestart } from "./use-camera-restart";
import { useLabelJob } from "./use-label-job";
import { Viewfinder } from "./viewfinder";
import { CAMERA_ZOOM, ZoomChip } from "./zoom-chip";

/** Point at a barcode; it scans by itself (design S10, step 1). */
export function Scanner({
  memberId,
  label,
  noBarcode,
  replaces,
  permission,
  onAllow,
}: ScannerProps) {
  const { t } = useTranslation();
  const household = useHousehold();
  const outbox = useOutbox();
  const [torch, setTorch] = useState(false);
  // Always 1× on opening: a normal pack shouldn't start zoomed in.
  const [zoom, setZoom] = useState<ZoomStep>(1);
  // On Android, a camera starting up switches off any other one already
  // running: a label camera opened before this one is up would go dark
  // or stop recording ("stopped before any data could be produced").
  const [cameraUp, setCameraUp] = useState(false);
  const [typing, setTyping] = useState(false);
  // "Product ready" shows for labels read while this scanner is open.
  const [openedAt] = useState(Date.now);
  const labels = useLabelJob({ label, noBarcode, replaces });
  const { front } = labels;
  const camera = useCameraRestart(front !== undefined);
  const { lookup, look, read, reset } = useBarcodeLookup({
    memberId,
    labelCameraAllowed: permission.granted,
    onNewProduct: labels.newProduct,
  });

  /** A label that's been read: its verdict, now in Recent scans too. */
  function openReady(entry: OutboxEntry) {
    outbox.remove(entry.id);
    openLabelResult(entry);
  }

  function lookUp(barcode: string) {
    setTyping(false);
    look(barcode);
  }

  function scanAnother() {
    // Each product starts at 1×: a normal pack shouldn't open zoomed in.
    setZoom(1);
    reset();
  }

  function closeLabel() {
    labels.close();
    scanAnother();
  }

  const member = household.data?.members.find((m) => m.id === memberId);
  const scanning = lookup.isIdle && !typing && front === undefined;

  // Typing a barcode works without the camera too.
  const sheets = (
    <>
      {typing && (
        <TypeBarcode onCancel={() => setTyping(false)} onLookUp={lookUp} />
      )}
      {!lookup.isIdle && (
        <LookupSheet
          barcode={lookup.variables ?? ""}
          state={lookupState(lookup)}
          onRetry={() => lookup.mutate(lookup.variables ?? "")}
          onScanAnother={scanAnother}
        />
      )}
    </>
  );
  if (!permission.granted) {
    return (
      <View style={styles.fill}>
        <CameraPermission
          permission={permission}
          onAllow={onAllow}
          onType={() => setTyping(true)}
        />
        {sheets}
      </View>
    );
  }

  return (
    <View style={styles.camera}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        zoom={CAMERA_ZOOM[zoom]}
        onCameraReady={() => setCameraUp(true)}
        // A camera that can't start never gets ready: don't leave a label
        // waiting on it forever.
        onMountError={() => setCameraUp(true)}
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        // Always set, never switched off: on Android, turning scanning off
        // restarts this camera, which switches off a label camera opened
        // meanwhile (its video then has no data). Reads are ignored instead.
        onBarcodeScanned={({ data }) => {
          if (scanning) {
            read(data);
          }
        }}
      />
      <SafeAreaView style={styles.overlay}>
        <View style={styles.topBar}>
          <IconButton
            icon="close"
            label={t("scanner.close")}
            color={colors.onBrand}
            onPress={closeScreen}
          />
          {member && (
            <View style={styles.forChip}>
              <Text variant="label" color="onBrand">
                {member.relationship === "self"
                  ? t("verdict.forYou")
                  : t("verdict.forName", { name: member.name })}
              </Text>
            </View>
          )}
          <IconButton
            icon="torch"
            label={torch ? t("scanner.lightOff") : t("scanner.lightOn")}
            accessibilityState={{ selected: torch }}
            color={torch ? colors.mango : colors.onBrand}
            onPress={() => setTorch((on) => !on)}
          />
        </View>
        <View style={styles.middle}>
          <Viewfinder scanning={scanning} />
          {/* Hidden, not removed, while looking up: the frame stays put. */}
          <View
            style={!scanning && styles.hidden}
            pointerEvents={scanning ? "auto" : "none"}
            accessibilityElementsHidden={!scanning}
            importantForAccessibility={
              scanning ? "auto" : "no-hide-descendants"
            }
          >
            <ZoomChip step={zoom} onChange={setZoom} />
          </View>
        </View>
        {scanning && (
          <View style={styles.hint}>
            <Text variant="h2" color="onBrand" style={styles.centered}>
              {t("scanner.point")}
            </Text>
            <Text variant="caption" color="onBrand" style={styles.centered}>
              {t("scanner.byItself")}
            </Text>
          </View>
        )}
        <View style={styles.bottom}>
          {scanning && (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => setTyping(true)}
                style={styles.typePill}
              >
                <Text variant="label" color="onBrand">
                  {t("scanner.type")}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={labels.checkLabel}
                style={styles.noBarcode}
              >
                <Text variant="label" color="onBrand" style={styles.underline}>
                  {t("scanner.noBarcode")}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
      {sheets}
      {front === undefined && (
        // Labels on their way, and any just read (design P-A).
        <SafeAreaView style={styles.statusHost} pointerEvents="box-none">
          <ReadyBanner since={openedAt} onOpen={openReady} />
          <ScannerPill onOpen={labels.openEntry} />
        </SafeAreaView>
      )}
      {cameraUp && front && (
        <LabelFlow
          key={front.key}
          barcode={front.barcode}
          memberId={front.memberId ?? memberId}
          entryId={front.entryId}
          replaces={front.replaces}
          onClose={closeLabel}
          onReady={openReady}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  camera: { flex: 1, backgroundColor: colors.ink },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "space-between",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xs,
  },
  forChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: "rgba(26,21,35,0.55)",
  },
  middle: { gap: spacing.sm },
  // Under the top bar, over the camera.
  statusHost: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    gap: spacing.xs,
    paddingTop: 64,
    paddingHorizontal: spacing.md,
  },
  hidden: { opacity: 0 },
  hint: { gap: spacing.xxs, paddingHorizontal: screenGutter },
  centered: { textAlign: "center" },
  bottom: {
    alignItems: "center",
    gap: spacing.xxs,
    minHeight: 60,
    paddingBottom: spacing.md,
  },
  noBarcode: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  underline: { textDecorationLine: "underline" },
  typePill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: "rgba(26,21,35,0.55)",
  },
});
