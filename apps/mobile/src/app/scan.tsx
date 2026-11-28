import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { CAMERA_ZOOM, ZoomChip } from "@/features/scanner/zoom-chip";
import type { ZoomStep } from "@/features/scanner/scanner.types";
import { Bitey, Button, IconButton, Text, TextField } from "@/components";
import { useHousehold } from "@/features/household/api";
import {
  BARCODE_TYPES,
  createReadConfirmer,
  parseBarcode,
} from "@/features/scanner/barcode";
import { createScan, refreshRecentScans } from "@/features/scans/api";
import { LabelFlow } from "@/features/label/label-flow";
import { inProgress } from "@/features/outbox/outbox";
import { useOutbox } from "@/features/outbox/outbox-provider";
import { ReadyBanner, ScannerPill } from "@/features/outbox/scanner-pill";
import type { OutboxEntry } from "@/features/outbox/outbox.types";
import { productQueryKey } from "@/features/verdict/api";
import { useLoop } from "@/hooks/use-loop";
import {
  colors,
  radii,
  screenGutter,
  spacing,
  sheetBottomPadding,
} from "@/theme";
import { closeScreen } from "@/navigation/close-screen";
import type {
  CameraPermissionProps,
  LookupQuery,
  LookupSheetProps,
  LookupState,
  ScanParams,
  ScannerProps,
  TypeBarcodeProps,
  ViewfinderProps,
} from "@/features/scanner/scanner.types";
import { useTranslation } from "react-i18next";

/** The label in front: being taken, or one on its way opened from the
 *  pill (design P-A). A new product's, or with no barcode, a label
 *  check's (design 2d). */
type LabelJob = {
  key: string;
  barcode: string | null;
  memberId?: string;
  /** Already on its way (in the outbox). */
  entryId?: string;
  /** A label check taken again: the one it replaces. */
  replaces?: string;
};

/** Point at a barcode; it scans by itself (design S10, step 1). */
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

function Scanner({
  memberId,
  label,
  noBarcode,
  replaces,
  permission,
  onAllow,
}: ScannerProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const household = useHousehold();
  const [torch, setTorch] = useState(false);
  // Always 1× on opening: a normal pack shouldn't start zoomed in.
  const [zoom, setZoom] = useState<ZoomStep>(1);
  // On Android, a camera starting up switches off any other one already
  // running: a label camera opened before this one is up would go dark
  // or stop recording ("stopped before any data could be produced").
  const [cameraUp, setCameraUp] = useState(false);
  const [typing, setTyping] = useState(false);
  // The label in front, if any; the rest carry on in the outbox.
  const checks = useRef(0);
  const [front, setFront] = useState<LabelJob | undefined>(() =>
    noBarcode
      ? { key: "check-0", barcode: null, replaces }
      : label
        ? { key: label, barcode: label }
        : undefined
  );
  const outbox = useOutbox();
  // "Product ready" shows for labels read while this scanner is open.
  const [openedAt] = useState(Date.now);
  // A label camera switches this one off too when it closes; turn it back
  // on when scanning again. A moment later: closing the label camera
  // (e.g. "Not now") finishes on the native side after this runs, and
  // would switch off a camera restarted sooner.
  const camera = useRef<CameraView>(null);
  const hadLabelInFront = useRef(front !== undefined);
  useEffect(() => {
    const returning = front === undefined && hadLabelInFront.current;
    hadLabelInFront.current = front !== undefined;
    if (!returning) {
      return;
    }
    const restart = setTimeout(
      () => void camera.current?.resumePreview(),
      CAMERA_RESTART_DELAY_MS
    );
    return () => clearTimeout(restart);
  }, [front]);
  // The camera reports the same barcode many times a second; take one.
  const taken = useRef(false);
  const [confirmRead] = useState(createReadConfirmer);

  const lookup = useMutation({
    mutationFn: (barcode: string) =>
      createScan({ barcode, member_id: memberId }),
    onSuccess: ({ result }, barcode) => {
      refreshRecentScans(queryClient);
      if (!result.found) {
        // New to us: straight on to its label, if the camera's allowed.
        if (permission.granted) {
          // Already on its way: that one, not a second set of photos.
          const waiting = outbox.entries.find(
            (entry) => entry.barcode === barcode && inProgress(entry)
          );
          if (waiting?.stage === "not_sent") {
            outbox.retry(waiting.id);
          }
          setFront(
            waiting
              ? {
                  key: waiting.id,
                  barcode,
                  memberId: waiting.memberId,
                  entryId: waiting.id,
                  replaces: waiting.replaces,
                }
              : { key: barcode, barcode }
          );
          lookup.reset();
        }
        return;
      }
      // The verdict screen shows this straight away (fresh for a minute).
      queryClient.setQueryData(productQueryKey(barcode), result);
      openVerdict(barcode, memberId);
    },
  });

  // Labels on their way live in the outbox, not here: the scanner can go.
  function openVerdict(barcode: string, forId: string | undefined) {
    router.replace({
      pathname: "/product/[barcode]",
      params: forId ? { barcode, for: forId } : { barcode },
    });
  }

  /** A label that's been read: its verdict, now in Recent scans too. */
  function openReady(entry: OutboxEntry) {
    outbox.remove(entry.id);
    if (entry.barcode === null) {
      router.replace({
        pathname: "/label-check/[id]",
        params: entry.memberId
          ? { id: entry.submissionId ?? "", for: entry.memberId }
          : { id: entry.submissionId ?? "" },
      });
    } else {
      openVerdict(entry.barcode, entry.memberId);
    }
  }

  function checkLabel() {
    checks.current += 1;
    setFront({ key: `check-${checks.current}`, barcode: null });
  }

  /** From the pill: a label on its way, in front again. */
  function openEntry(id: string) {
    const entry = outbox.entries.find((e) => e.id === id);
    if (entry) {
      setFront({
        key: id,
        barcode: entry.barcode,
        memberId: entry.memberId,
        entryId: id,
        replaces: entry.replaces,
      });
    }
  }

  function look(barcode: string) {
    taken.current = true;
    setTyping(false);
    lookup.mutate(barcode);
  }
  function scanAnother() {
    // Each product starts at 1×: a normal pack shouldn't open zoomed in.
    setZoom(1);
    taken.current = false;
    lookup.reset();
  }

  function closeLabel() {
    setFront(undefined);
    scanAnother();
  }

  const member = household.data?.members.find((m) => m.id === memberId);
  const scanning = lookup.isIdle && !typing && front === undefined;

  // Typing a barcode works without the camera too.
  const sheets = (
    <>
      {typing && (
        <TypeBarcode onCancel={() => setTyping(false)} onLookUp={look} />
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
          if (!scanning) {
            return;
          }
          const barcode = parseBarcode(data);
          if (barcode && confirmRead(barcode) && !taken.current) {
            look(barcode);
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
                onPress={checkLabel}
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
          <ScannerPill onOpen={openEntry} />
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

/** The frame with mango corners and a sweeping line (design S10). */
function Viewfinder({ scanning }: ViewfinderProps) {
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

function TypeBarcode({ onCancel, onLookUp }: TypeBarcodeProps) {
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
function lookupState(lookup: LookupQuery): LookupState {
  if (lookup.isError && lookup.error) {
    return { kind: "error", message: lookup.error.message };
  }
  return lookup.data?.result.found === false
    ? { kind: "notFound" }
    : { kind: "looking" };
}

function LookupSheet({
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

/** Before the first scan: ask for the camera, or point to Settings. */
function CameraPermission({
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

const CAMERA_RESTART_DELAY_MS = 400;
const FRAME_HEIGHT = 170;
const CORNER = 34;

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
  permission: {
    flex: 1,
    padding: screenGutter,
    backgroundColor: colors.background,
  },
  actions: { gap: 10 },
  centerSelf: { alignSelf: "center" },
  permissionBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
});
