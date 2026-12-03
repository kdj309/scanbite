import type { ReactNode } from "react";

/**
 * Where a label is on its way (design P-A, P-B). People see three: checking
 * (sending or reading), needs you (not sent, or couldn't be read), done.
 */
export type OutboxStage =
  /** Photos going up. */
  | "sending"
  /** Sending failed: the photos wait on the phone for "Try again". */
  | "not_sent"
  /** Sent; the server is reading it. */
  | "reading"
  /** Couldn't be read: "Try again" takes new photos. */
  | "failed"
  /** Being looked at by a person: the push tells when it's done. */
  | "needs_review"
  /** Read and in Recent scans; shown once as "Product ready". */
  | "ready";

export interface OutboxEntry {
  /** Ours, made on the phone; the folder its photos are kept in. */
  id: string;
  /** null = a label check: a pack with no barcode. */
  barcode: string | null;
  /** Who it's scanned for; omitted = everyone. */
  memberId?: string;
  /** A label check taken again: the one it replaces once read. */
  replaces?: string;
  /** Kept photos (app storage) until sent; then only the first, for its row. */
  photos: string[];
  createdAt: number;
  stage: OutboxStage;
  /** Once sent. */
  submissionId?: string;
  /** When it became ready, for the scanner's "Product ready" banner. */
  readyAt?: number;
}

/** New labels to send: a new product's, or with no barcode, a label check's. */
export interface OutboxJob {
  barcode: string | null;
  memberId?: string;
  replaces?: string;
  photoUris: readonly string[];
}

export interface Outbox {
  entries: readonly OutboxEntry[];
  /** Keeps the photos and sends them; returns the entry's id. */
  add: (job: OutboxJob) => string;
  /** Sends the kept photos again. */
  retry: (id: string) => void;
  /** Drops it and its photos. */
  remove: (id: string) => void;
  /** Drops everything: the account is gone. */
  clear: () => void;
}

export interface OutboxProviderProps {
  children: ReactNode;
}

export interface WatchProps {
  entry: OutboxEntry;
  onStatus: (
    entry: OutboxEntry,
    status: "ready" | "failed" | "needs_review"
  ) => void;
}

export interface ScannerPillProps {
  /** Opens a label that's being checked, or couldn't be read, in front. */
  onOpen: (id: string) => void;
}

export interface ReadyBannerProps {
  /** Only labels that became ready after this (the scanner opening). */
  since: number;
  onOpen: (entry: OutboxEntry) => void;
}

export interface InProgressRowProps {
  entry: OutboxEntry;
  onTryAgain: () => void;
}

export interface OutboxThumbProps {
  uri: string | undefined;
  needsYou: boolean;
  /** Width and height in points. */
  size: number;
}
