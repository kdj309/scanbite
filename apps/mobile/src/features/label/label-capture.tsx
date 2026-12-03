import { CameraView } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CAMERA_ZOOM, ZoomChip } from "@/features/scanner/zoom-chip";
import type { ZoomStep } from "@/features/scanner/scanner.types";
import Svg, { Circle } from "react-native-svg";
import { Bitey, Icon, Text } from "@/components";
import { colors, minTouchTarget, radii, spacing } from "@/theme";
import { SIDE_SECONDS, inTurn, shrinkPhoto, videoFrames } from "./frames";
import type {
  LabelCaptureProps,
  PhotoCaptureProps,
  ProgressRingProps,
  VideoCaptureProps,
} from "./label.types";
import { useTranslation } from "react-i18next";

type Mode = "video" | "photos";

/**
 * The sides to show, in order. The front comes first: without it the name
 * and brand can't be read, and the product shows as "unknown".
 */
const SIDES = [
  "label.sideFront",
  "label.sideIngredients",
  "label.sideNutrition",
] as const;

/** A label video: every side shown once, short enough to upload. */
const MIN_SECONDS = SIDES.length * SIDE_SECONDS;
const MAX_SECONDS = 18;
/** One photo per side. */
const MAX_PHOTOS = SIDES.length;

/**
 * "New product! Show me the label" (design S10): a short video (the phone
 * picks the frames) or up to 3 photos. Hands back JPEGs to upload.
 */
export function LabelCapture({
  title,
  cancelLabel,
  onDone,
  onCancel,
}: LabelCaptureProps) {
  const { t } = useTranslation();
  const camera = useRef<CameraView>(null);
  const [mode, setMode] = useState<Mode>("video");
  const [ready, setReady] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string>();
  // Small packs: zoom in from a distance the camera can focus at. Always 1× first.
  const [zoom, setZoom] = useState<ZoomStep>(1);

  async function finish(make: () => Promise<string[]>) {
    setPreparing(true);
    setError(undefined);
    try {
      onDone(await make());
    } catch (cause) {
      if (__DEV__) {
        console.warn("Preparing the label failed", cause);
      }
      setError(t("label.useFailed"));
      setPreparing(false);
    }
  }

  return (
    <View style={styles.screen}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        mode={mode === "video" ? "video" : "picture"}
        // The label is what matters; no microphone needed.
        mute
        zoom={CAMERA_ZOOM[zoom]}
        onCameraReady={() => setReady(true)}
        onMountError={() => setError(t("label.cameraFailed"))}
      />
      <SafeAreaView style={styles.overlay}>
        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Bitey size={30} />
          </View>
          <Text variant="title" style={styles.fill}>
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            hitSlop={spacing.xs}
            style={styles.notNow}
          >
            <Text variant="label" color="secondary">
              {cancelLabel}
            </Text>
          </Pressable>
        </View>
        {/* No switching mid-video: the camera can't change mode while recording. */}
        {!preparing && !recording && (
          <View
            style={styles.modes}
            accessibilityRole="radiogroup"
            accessibilityLabel={t("label.captureMode")}
          >
            {(["video", "photos"] as const).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: mode === option }}
                onPress={() => {
                  setMode(option);
                  setError(undefined);
                }}
                style={[styles.mode, mode === option && styles.modeOn]}
              >
                <Text
                  variant="label"
                  color={mode === option ? "brand" : "onBrand"}
                >
                  {option === "video" ? t("label.video") : t("label.photos")}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={styles.frame} pointerEvents="none" />
        {/* Also while recording: front at 1×, then 2× for the small nutrition
            table, in one video. Hidden only while the label is prepared. */}
        {!preparing && (
          <View style={styles.zoom}>
            <ZoomChip step={zoom} onChange={setZoom} />
          </View>
        )}
        <View style={styles.hud}>
          {error && (
            <Text
              variant="label"
              color="onBrand"
              style={styles.centered}
              accessibilityRole="alert"
            >
              {error}
            </Text>
          )}
          {preparing ? (
            <View style={styles.preparing}>
              <ActivityIndicator color={colors.onBrand} />
              <Text variant="title" color="onBrand">
                {mode === "video"
                  ? t("label.pickingFrames")
                  : t("label.preparingPhotos")}
              </Text>
            </View>
          ) : mode === "video" ? (
            <VideoCapture
              camera={camera}
              ready={ready}
              recording={recording}
              onRecordingChange={(on) => {
                setRecording(on);
                setError(undefined);
              }}
              onRecorded={(uri, seconds) =>
                void finish(() => videoFrames(uri, seconds))
              }
              onFailed={() => setError(t("label.recordFailed"))}
            />
          ) : (
            <PhotoCapture
              camera={camera}
              ready={ready}
              onSend={(uris) => void finish(() => inTurn(uris, shrinkPhoto))}
            />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function VideoCapture({
  camera,
  ready,
  recording,
  onRecordingChange,
  onRecorded,
  onFailed,
}: VideoCaptureProps) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!recording) {
      return;
    }
    const started = Date.now();
    const tick = setInterval(
      () => setSeconds((Date.now() - started) / 1000),
      100
    );
    return () => clearInterval(tick);
  }, [recording]);

  async function start() {
    setSeconds(0);
    onRecordingChange(true);
    const started = Date.now();
    try {
      // Resolves when stopped, or by itself at the longest length.
      const video = await camera.current?.recordAsync({
        maxDuration: MAX_SECONDS,
      });
      onRecordingChange(false);
      if (video) {
        onRecorded(video.uri, (Date.now() - started) / 1000);
      }
    } catch (cause) {
      if (__DEV__) {
        console.warn("Recording the label failed", cause);
      }
      onRecordingChange(false);
      onFailed();
    }
  }

  const canStop = seconds >= MIN_SECONDS;
  // Blur comes from distance and movement: ask for each side close and still.
  let title: string = t("label.holdTitle");
  let hint: string = t("label.holdHint");
  if (recording) {
    const side = Math.min(SIDES.length - 1, Math.floor(seconds / SIDE_SECONDS));
    title = t(side === 0 ? "label.sideFirst" : "label.sideNext", {
      side: t(SIDES[side]),
    });
    hint = canStop
      ? t("label.tapToStop", { seconds: Math.ceil(MAX_SECONDS - seconds) })
      : t("label.keepGoing", { seconds: Math.ceil(MIN_SECONDS - seconds) });
  }

  return (
    <>
      <View style={styles.text}>
        <Text variant="title" color="onBrand" style={styles.centered}>
          {title}
        </Text>
        <Text variant="caption" color="onBrand" style={styles.centered}>
          {hint}
        </Text>
      </View>
      <View style={styles.shutterRow}>
        <View style={styles.ringWrap}>
          <ProgressRing progress={recording ? seconds / MAX_SECONDS : 0} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              recording ? t("label.stopRecording") : t("label.startRecording")
            }
            disabled={!ready || (recording && !canStop)}
            onPress={() =>
              recording ? camera.current?.stopRecording() : void start()
            }
            style={styles.shutter}
          >
            <View style={recording ? styles.stopMark : styles.recMark} />
          </Pressable>
        </View>
      </View>
    </>
  );
}

const RING = 84;
const RING_RADIUS = 38;

/** How much of the longest video is used up. */
function ProgressRing({ progress }: ProgressRingProps) {
  const length = 2 * Math.PI * RING_RADIUS;
  return (
    <Svg
      width={RING}
      height={RING}
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Circle
        cx={RING / 2}
        cy={RING / 2}
        r={RING_RADIUS}
        stroke="rgba(255,255,255,0.3)"
        strokeWidth={4}
        fill="none"
      />
      {progress > 0 && (
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={RING_RADIUS}
          stroke={colors.mango}
          strokeWidth={4}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${Math.min(progress, 1) * length} ${length}`}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      )}
    </Svg>
  );
}

function PhotoCapture({ camera, ready, onSend }: PhotoCaptureProps) {
  const { t } = useTranslation();
  // A slot per side, so retaking one doesn't shift the others.
  const [photos, setPhotos] = useState<(string | undefined)[]>([]);
  const taken = photos.filter((uri): uri is string => uri !== undefined);
  const nextSlot = Array.from({ length: MAX_PHOTOS }, (_, i) => i).find(
    (i) => photos[i] === undefined
  );
  const [taking, setTaking] = useState(false);

  async function shoot() {
    setTaking(true);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
      if (!photo) {
        return;
      }
      const next = [...photos];
      next[nextSlot ?? photos.length] = photo.uri;
      setPhotos(next);
      // The last slot filled: send without another tap.
      const all = next.filter((uri): uri is string => uri !== undefined);
      if (all.length === MAX_PHOTOS) {
        onSend(all);
      }
    } finally {
      setTaking(false);
    }
  }

  return (
    <>
      <Text variant="title" color="onBrand" style={styles.centered}>
        {nextSlot === undefined
          ? t("label.allDone", { count: MAX_PHOTOS })
          : t("label.photoOf", {
              side: t(SIDES[nextSlot]),
              n: nextSlot + 1,
              count: MAX_PHOTOS,
            })}
      </Text>
      <View style={styles.slots}>
        {Array.from({ length: MAX_PHOTOS }, (_, i) => (
          <View key={i} style={styles.slot}>
            {photos[i] ? (
              <>
                <Image
                  source={{ uri: photos[i] }}
                  style={styles.slotImage}
                  accessibilityIgnoresInvertColors
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("label.retake", { n: i + 1 })}
                  onPress={() =>
                    setPhotos((all) =>
                      all.map((uri, j) => (j === i ? undefined : uri))
                    )
                  }
                  hitSlop={spacing.xs}
                  style={styles.retake}
                >
                  <Icon name="close" size={12} color={colors.onBrand} />
                </Pressable>
              </>
            ) : (
              <Text variant="label" color="onBrand">
                {i + 1}
              </Text>
            )}
          </View>
        ))}
      </View>
      <View style={styles.shutterRow}>
        <View style={styles.side} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("label.takePhoto")}
          disabled={!ready || taking || nextSlot === undefined}
          onPress={() => void shoot()}
          style={styles.shutter}
        >
          <View style={styles.photoMark} />
        </Pressable>
        <View style={[styles.side, styles.sideEnd]}>
          {taken.length > 0 && taken.length < MAX_PHOTOS && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onSend(taken)}
              style={styles.send}
            >
              <Text variant="label">{t("label.send")}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { textAlign: "center" },
  screen: { flex: 1, backgroundColor: colors.ink },
  overlay: { flex: 1, paddingHorizontal: spacing.md },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: spacing.xs,
    padding: 10,
    borderRadius: 18,
    backgroundColor: colors.surface,
    boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.mango,
  },
  notNow: { minHeight: minTouchTarget, justifyContent: "center" },
  modes: {
    alignSelf: "center",
    flexDirection: "row",
    marginTop: spacing.sm,
    padding: spacing.xxs,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  mode: {
    minWidth: 100,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
  },
  modeOn: { backgroundColor: colors.surface },
  frame: {
    flex: 1,
    marginVertical: spacing.md,
    borderRadius: radii.xl,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
    borderStyle: "dashed",
  },
  // Just under the frame, above the capture controls.
  zoom: { marginTop: -spacing.sm, marginBottom: spacing.sm },
  hud: { gap: spacing.sm, paddingBottom: spacing.lg },
  text: { gap: 2 },
  preparing: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    minHeight: RING,
  },
  shutterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  ringWrap: {
    width: RING,
    height: RING,
    alignItems: "center",
    justifyContent: "center",
  },
  shutter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.onBrand,
  },
  recMark: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.record,
  },
  stopMark: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: colors.record,
  },
  photoMark: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.onBrand,
  },
  slots: { flexDirection: "row", justifyContent: "center", gap: 14 },
  slot: {
    width: 56,
    height: 56,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
    borderStyle: "dashed",
  },
  slotImage: { width: "100%", height: "100%", borderRadius: 10 },
  retake: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  side: { width: 80 },
  sideEnd: { alignItems: "flex-end" },
  send: {
    minHeight: minTouchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.mango,
  },
});
