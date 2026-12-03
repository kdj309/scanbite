import type { CameraView } from "expo-camera";
import { useEffect, useRef } from "react";

const CAMERA_RESTART_DELAY_MS = 400;

/**
 * A label camera switches the scanner's camera off when it closes; this
 * turns it back on when scanning again. A moment later: closing the label
 * camera (e.g. "Not now") finishes on the native side after this runs, and
 * would switch off a camera restarted sooner.
 */
export function useCameraRestart(labelInFront: boolean) {
  const camera = useRef<CameraView>(null);
  const hadLabelInFront = useRef(labelInFront);
  useEffect(() => {
    const returning = !labelInFront && hadLabelInFront.current;
    hadLabelInFront.current = labelInFront;
    if (!returning) {
      return;
    }
    const restart = setTimeout(
      () => void camera.current?.resumePreview(),
      CAMERA_RESTART_DELAY_MS
    );
    return () => clearTimeout(restart);
  }, [labelInFront]);
  return camera;
}
