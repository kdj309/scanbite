import type { CreateScanResponse } from "@foodscanner/shared";
import type { UseMutationResult } from "@tanstack/react-query";
import type { PermissionResponse } from "expo-camera";

export type LookupState =
  | { kind: "looking" }
  | { kind: "notFound" }
  | { kind: "error"; message: string };

export interface ScannerProps {
  memberId: string | undefined;
  label: string | undefined;
  noBarcode: boolean;
  /** With noBarcode: the label check this one is taken again for. */
  replaces: string | undefined;
  permission: PermissionResponse;
  onAllow: () => Promise<PermissionResponse>;
}

export interface ViewfinderProps {
  scanning: boolean;
}

export interface TypeBarcodeProps {
  onCancel: () => void;
  onLookUp: (barcode: string) => void;
}

export interface LookupQuery {
  isError: boolean;
  error: Error | null;
  data: CreateScanResponse | undefined;
}

export interface LookupSheetProps {
  barcode: string;
  state: LookupState;
  onRetry: () => void;
  onScanAnother: () => void;
}

export interface CameraPermissionProps {
  permission: PermissionResponse;
  onAllow: () => Promise<PermissionResponse>;
  onType: () => void;
}

/** Route params for /scan; `for` is who to scan for. */
export type ScanParams = {
  for?: string;
  /** A known product whose label couldn't be read (design 2c). */
  label?: string;
  /** Check a pack with no barcode by its label (design 2d). */
  noBarcode?: string;
  /** With noBarcode: the label check this one is taken again for. */
  replaces?: string;
};

/** The two zoom steps on the scanner and the label camera. */
export type ZoomStep = 1 | 2;

export interface ZoomChipProps {
  step: ZoomStep;
  onChange: (step: ZoomStep) => void;
}

/** The label in front: being taken, or one on its way opened from the
 *  pill (design P-A). A new product's, or with no barcode, a label
 *  check's (design 2d). */
export type LabelJob = {
  key: string;
  barcode: string | null;
  memberId?: string;
  /** Already on its way (in the outbox). */
  entryId?: string;
  /** A label check taken again: the one it replaces. */
  replaces?: string;
};

/** What the scanner opened with: a label to take straight away, if any. */
export interface LabelJobOptions {
  label: string | undefined;
  noBarcode: boolean;
  replaces: string | undefined;
}

export interface LabelJobs {
  front: LabelJob | undefined;
  /** A product new to us: its label, or the one already on its way. */
  newProduct: (barcode: string) => void;
  /** A pack with no barcode (design 2d). */
  checkLabel: () => void;
  /** From the pill: a label on its way, in front again. */
  openEntry: (id: string) => void;
  close: () => void;
}

export interface BarcodeLookupOptions {
  memberId: string | undefined;
  /** Without the camera, a new product stays on "new to us". */
  labelCameraAllowed: boolean;
  onNewProduct: (barcode: string) => void;
}

export interface BarcodeLookup {
  lookup: UseMutationResult<CreateScanResponse, Error, string>;
  /** Looks a barcode up (scanned or typed). */
  look: (barcode: string) => void;
  /** A read from the camera: looked up once it's sure, and only once. */
  read: (data: string) => void;
  /** Ready for the next barcode. */
  reset: () => void;
}
