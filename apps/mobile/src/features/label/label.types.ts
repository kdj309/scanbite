import type { CameraView } from "expo-camera";
import type { ReactNode, RefObject } from "react";
import type { OutboxEntry } from "@/features/outbox/outbox.types";
import type { LabelState } from "./label-progress";

export interface LabelCaptureProps {
  title: string;
  /** "Not now" when the app offered this; "Cancel" when it was asked for. */
  cancelLabel: string;
  onDone: (photoUris: string[]) => void;
  onCancel: () => void;
}

export interface VideoCaptureProps {
  camera: RefObject<CameraView | null>;
  ready: boolean;
  recording: boolean;
  onRecordingChange: (recording: boolean) => void;
  onRecorded: (uri: string, seconds: number) => void;
  onFailed: () => void;
}

export interface ProgressRingProps {
  progress: number;
}

export interface PhotoCaptureProps {
  camera: RefObject<CameraView | null>;
  ready: boolean;
  onSend: (uris: string[]) => void;
}

export interface LabelFlowProps {
  /** null = a label check: a pack with no barcode. */
  barcode: string | null;
  /** Who it's scanned for; omitted = everyone. */
  memberId?: string;
  /** A label already on its way (opened from the scanner's pill). */
  entryId?: string;
  /** A label check taken again: the one it replaces once read. */
  replaces?: string;
  /** Back to scanning; a label on its way carries on in the outbox. */
  onClose: () => void;
  /** Read and ready: open its verdict. */
  onReady: (entry: OutboxEntry) => void;
}

export interface LabelProgressProps {
  state: LabelState;
  /** A pack with no barcode, checked for this person only (design 2d). */
  labelCheck: boolean;
  onScanNext: () => void;
  onRetry: () => void;
  onHome: () => void;
}

export interface ReadingProps {
  sending: boolean;
  labelCheck: boolean;
  onScanNext: () => void;
}

export interface ChecklistProps {
  sending: boolean;
}

export interface SheetProps {
  tint: string;
  title: string;
  line: string;
  jump?: boolean;
  children: ReactNode;
}
