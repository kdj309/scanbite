import { useRef, useState } from "react";
import { inProgress } from "@/features/outbox/outbox";
import { useOutbox } from "@/features/outbox/outbox-provider";
import type { OutboxEntry } from "@/features/outbox/outbox.types";
import type { LabelJob, LabelJobOptions, LabelJobs } from "./scanner.types";

/** The label in front of the scanner, if any; the rest carry on in the
 *  outbox. */
export function useLabelJob({
  label,
  noBarcode,
  replaces,
}: LabelJobOptions): LabelJobs {
  const outbox = useOutbox();
  const checks = useRef(0);
  const [front, setFront] = useState<LabelJob | undefined>(() =>
    noBarcode
      ? { key: "check-0", barcode: null, replaces }
      : label
        ? { key: label, barcode: label }
        : undefined
  );

  function newProduct(barcode: string) {
    // Already on its way: that one, not a second set of photos.
    const waiting = outbox.entries.find(
      (entry) => entry.barcode === barcode && inProgress(entry)
    );
    if (waiting?.stage === "not_sent") {
      outbox.retry(waiting.id);
    }
    setFront(waiting ? fromOutbox(waiting) : { key: barcode, barcode });
  }

  function checkLabel() {
    checks.current += 1;
    setFront({ key: `check-${checks.current}`, barcode: null });
  }

  function openEntry(id: string) {
    const entry = outbox.entries.find((e) => e.id === id);
    if (entry) {
      setFront(fromOutbox(entry));
    }
  }

  return {
    front,
    newProduct,
    checkLabel,
    openEntry,
    close: () => setFront(undefined),
  };
}

function fromOutbox(entry: OutboxEntry): LabelJob {
  return {
    key: entry.id,
    barcode: entry.barcode,
    memberId: entry.memberId,
    entryId: entry.id,
    replaces: entry.replaces,
  };
}
