import type { OutboxEntry, OutboxStage } from "./outbox.types";

/** At most this many labels wait on the phone unsent; the oldest go first. */
export const MAX_UNSENT = 5;

/** Labels that never got through are dropped after this long. */
export const KEEP_UNSENT_MS = 3 * 24 * 60 * 60 * 1000;

/** Shown as "Checking". */
export function isChecking(entry: OutboxEntry): boolean {
  return entry.stage === "sending" || entry.stage === "reading";
}

/** Shown as "Couldn't check · Try again". */
export function needsYou(entry: OutboxEntry): boolean {
  return entry.stage === "not_sent" || entry.stage === "failed";
}

/** In the scanner pill and Home's In progress list. */
export function inProgress(entry: OutboxEntry): boolean {
  return isChecking(entry) || needsYou(entry);
}

/** Stages worth keeping across app restarts. */
const KEPT: readonly OutboxStage[] = [
  "sending",
  "not_sent",
  "reading",
  "failed",
];

/** What's saved to the phone: done labels needn't come back. */
export function toSave(entries: readonly OutboxEntry[]): OutboxEntry[] {
  return entries.filter((entry) => KEPT.includes(entry.stage));
}

/**
 * What survives a restart. A label still sending when the app stopped is
 * sent again (the server knows a photo set it already has); one past its
 * time is dropped, and only the newest MAX_UNSENT unsent ones stay.
 * Returns what's kept and what to throw away (with its photos).
 */
export function afterRestart(
  entries: readonly OutboxEntry[],
  now: number
): { kept: OutboxEntry[]; dropped: OutboxEntry[] } {
  const kept: OutboxEntry[] = [];
  const dropped: OutboxEntry[] = [];
  for (const entry of entries) {
    const fresh = now - entry.createdAt < KEEP_UNSENT_MS;
    (KEPT.includes(entry.stage) && fresh ? kept : dropped).push(entry);
  }
  const capped = capUnsent(kept);
  return { kept: capped.kept, dropped: [...dropped, ...capped.dropped] };
}

/** Keeps the newest MAX_UNSENT labels that are waiting to be sent. */
export function capUnsent(entries: readonly OutboxEntry[]): {
  kept: OutboxEntry[];
  dropped: OutboxEntry[];
} {
  const unsent = entries
    .filter((entry) => entry.stage === "not_sent")
    .sort((a, b) => b.createdAt - a.createdAt);
  const over = new Set(unsent.slice(MAX_UNSENT).map((entry) => entry.id));
  return {
    kept: entries.filter((entry) => !over.has(entry.id)),
    dropped: entries.filter((entry) => over.has(entry.id)),
  };
}

/** The scanner pill: what needs you first, else what's being checked. */
export function pillSummary(entries: readonly OutboxEntry[]): {
  kind: "needsYou" | "checking";
  count: number;
  latest: OutboxEntry;
} | null {
  for (const [kind, test] of [
    ["needsYou", needsYou],
    ["checking", isChecking],
  ] as const) {
    const matching = entries.filter(test);
    if (matching.length > 0) {
      const latest = matching.reduce((a, b) =>
        b.createdAt > a.createdAt ? b : a
      );
      return { kind, count: matching.length, latest };
    }
  }
  return null;
}
