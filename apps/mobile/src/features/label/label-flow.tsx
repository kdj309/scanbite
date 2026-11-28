import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useOutbox } from "@/features/outbox/outbox-provider";
import { LabelCapture } from "./label-capture";
import { LabelProgress } from "./label-progress";
import type { LabelFlowProps } from "./label.types";
import { useTranslation } from "react-i18next";

/**
 * Adding one new product from its label (design S10, 10a, 10b), or with
 * no barcode, checking one pack's label for this person only (2d):
 * capture, then its progress while it's in front. "Scan the next product"
 * leaves it to the outbox, which sends it and follows the read (P-A, P-B).
 */
export function LabelFlow({
  barcode,
  memberId,
  entryId: openedId,
  replaces,
  onClose,
  onReady,
}: LabelFlowProps) {
  const { t } = useTranslation();
  const outbox = useOutbox();
  const labelCheck = barcode === null;
  const [entryId, setEntryId] = useState(openedId);
  const entry = outbox.entries.find((e) => e.id === entryId);
  const stage = entry?.stage;
  // Leaves once: the scanner's callbacks are new on every render.
  const left = useRef(false);

  useEffect(() => {
    if (entryId === undefined || left.current) {
      return;
    }
    if (stage === "ready" && entry) {
      left.current = true;
      onReady(entry);
    } else if (stage === undefined || stage === "not_sent") {
      // Gone, or couldn't be sent: the scanner's pill offers "Try again".
      left.current = true;
      onClose();
    }
  }, [entryId, stage, entry, onReady, onClose]);

  if (entryId === undefined) {
    return (
      <LabelCapture
        // A label check was asked for, so no question and no "Not now".
        title={labelCheck ? t("label.showLabel") : t("label.newShowLabel")}
        cancelLabel={labelCheck ? t("scanner.cancel") : t("label.notNow")}
        onDone={(photoUris) =>
          setEntryId(outbox.add({ barcode, memberId, replaces, photoUris }))
        }
        onCancel={onClose}
      />
    );
  }
  if (!entry || entry.stage === "ready" || entry.stage === "not_sent") {
    return null;
  }
  // Done with this one: drop it and leave.
  const finish = (then: () => void) => () => {
    outbox.remove(entry.id);
    then();
  };
  return (
    <LabelProgress
      state={entry.stage === "reading" ? "processing" : entry.stage}
      labelCheck={labelCheck}
      onScanNext={entry.stage === "needs_review" ? finish(onClose) : onClose}
      onRetry={() => {
        // Couldn't be read: new photos, in a new entry.
        outbox.remove(entry.id);
        setEntryId(undefined);
      }}
      onHome={finish(() => {
        onClose();
        router.navigate("/");
      })}
    />
  );
}
