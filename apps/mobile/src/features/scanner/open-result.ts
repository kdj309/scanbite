import { router } from "expo-router";
import type { OutboxEntry } from "@/features/outbox/outbox.types";

// The scanner's done once there's a result: it's replaced, not stacked.

export function openVerdict(barcode: string, forId: string | undefined) {
  router.replace({
    pathname: "/product/[barcode]",
    params: forId ? { barcode, for: forId } : { barcode },
  });
}

/** A label that's been read: its verdict, or its label check's. */
export function openLabelResult(entry: OutboxEntry) {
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
