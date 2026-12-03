import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ApiError } from "@/api/client";
import { GONE, uploadLabel, useSubmission } from "@/features/label/api";
import { askForPushAfterLabel, ignorePushError } from "@/features/push/push";
import { createScan, refreshRecentScans } from "@/features/scans/api";
import { productQueryKey } from "@/features/verdict/api";
import { afterRestart, capUnsent, toSave } from "./outbox";
import {
  deleteOutbox,
  deletePhotos,
  deleteStrayPhotos,
  keepFirstPhoto,
  keepPhotos,
  readOutbox,
  writeOutbox,
} from "./outbox-files";
import type {
  Outbox,
  OutboxEntry,
  OutboxJob,
  OutboxProviderProps,
  WatchProps,
} from "./outbox.types";

const OutboxContext = createContext<Outbox | null>(null);

/** Labels on their way: being sent, read, or waiting for "Try again". */
export function useOutbox(): Outbox {
  const outbox = useContext(OutboxContext);
  if (!outbox) {
    throw new Error("useOutbox needs an OutboxProvider");
  }
  return outbox;
}

/**
 * Sends label photos and follows each read, wherever the person goes: the
 * scanner can move on to the next product, and Home shows what's still in
 * progress (design P-A, P-B). Unsent photos stay on the phone, so a failed
 * send or a restart doesn't lose them.
 */
export function OutboxProvider({ children }: OutboxProviderProps) {
  const queryClient = useQueryClient();
  // Back from a restart: what was on its way carries on (read once, here,
  // so the first save can't write over it with an empty list).
  const [restored] = useState(() => afterRestart(readOutbox(), Date.now()));
  const [entries, setEntries] = useState<OutboxEntry[]>(restored.kept);
  // The list as last rendered, for event handlers that run later.
  const latest = useRef(entries);
  useEffect(() => {
    latest.current = entries;
  }, [entries]);
  const resumed = useRef(false);
  // Labels being sent right now: a double tap mustn't send one twice.
  const sending = useRef(new Set<string>());
  // Statuses already acted on: a poll may report "ready" more than once.
  const handled = useRef(new Set<string>());

  const update = useCallback(
    (id: string, change: Partial<OutboxEntry>) =>
      setEntries((all) =>
        all.map((entry) => (entry.id === id ? { ...entry, ...change } : entry))
      ),
    []
  );

  const send = useCallback(
    (entry: OutboxEntry) => {
      if (sending.current.has(entry.id)) {
        return;
      }
      sending.current.add(entry.id);
      update(entry.id, { stage: "sending" });
      uploadLabel(entry.barcode, entry.photos, entry.memberId, entry.replaces)
        .finally(() => sending.current.delete(entry.id))
        .then(
          ({ submission_id }) => {
            update(entry.id, {
              stage: "reading",
              submissionId: submission_id,
              photos: keepFirstPhoto(entry.photos),
            });
            // "We'll tell you when it's ready": the moment to ask (decided 11-21).
            void askForPushAfterLabel().catch(ignorePushError);
          },
          (error: unknown) => {
            console.warn("outbox: send failed", error);
            // Too many unsent: the oldest go, photos and all.
            const markUnsent = (all: readonly OutboxEntry[]) =>
              all.map((e) =>
                e.id === entry.id ? { ...e, stage: "not_sent" as const } : e
              );
            capUnsent(markUnsent(latest.current)).dropped.forEach((e) =>
              deletePhotos(e.id)
            );
            setEntries((all) => capUnsent(markUnsent(all)).kept);
          }
        );
    },
    [update]
  );

  useEffect(() => {
    // Once: a second run (development's double effects) would send twice.
    if (resumed.current) {
      return;
    }
    resumed.current = true;
    const { kept, dropped } = restored;
    for (const entry of dropped) {
      deletePhotos(entry.id);
    }
    deleteStrayPhotos(new Set(kept.map((entry) => entry.id)));
    // Stopped mid-send: try once more by itself.
    kept.filter((entry) => entry.stage === "sending").forEach(send);
  }, [restored, send]);

  // Saved on every change.
  useEffect(() => {
    writeOutbox(toSave(entries));
  }, [entries]);

  const remove = useCallback((id: string) => {
    deletePhotos(id);
    setEntries((all) => all.filter((entry) => entry.id !== id));
  }, []);

  const onStatus = useCallback<WatchProps["onStatus"]>(
    (entry, status) => {
      const key = `${entry.id}:${status}`;
      if (handled.current.has(key)) {
        return;
      }
      handled.current.add(key);
      if (status !== "ready") {
        update(entry.id, { stage: status });
        return;
      }
      const { barcode, memberId } = entry;
      // A new product reaches Recent scans by being scanned again, now
      // found; a label check's entry the server records itself.
      const recorded =
        barcode === null
          ? Promise.resolve()
          : createScan({ barcode, member_id: memberId }).then(({ result }) => {
              queryClient.setQueryData(productQueryKey(barcode), result);
            });
      void recorded
        .catch((error: unknown) =>
          console.warn("outbox: couldn't add it to Recent scans", error)
        )
        .finally(() => {
          refreshRecentScans(queryClient);
          deletePhotos(entry.id);
          update(entry.id, { stage: "ready", readyAt: Date.now(), photos: [] });
        });
    },
    [queryClient, update]
  );

  const add = useCallback(
    ({ barcode, memberId, replaces, photoUris }: OutboxJob) => {
      const id = randomUUID();
      let photos: string[];
      try {
        photos = keepPhotos(id, photoUris);
      } catch (error) {
        // Still send them; they just won't outlive the cache.
        console.warn("outbox: couldn't keep photos", error);
        deletePhotos(id);
        photos = [...photoUris];
      }
      const entry: OutboxEntry = {
        id,
        barcode,
        ...(memberId && { memberId }),
        ...(replaces && { replaces }),
        photos,
        createdAt: Date.now(),
        stage: "sending",
      };
      setEntries((all) => [...all, entry]);
      send(entry);
      return id;
    },
    [send]
  );

  const retry = useCallback(
    (id: string) => {
      const entry = entries.find((e) => e.id === id);
      if (entry?.stage === "not_sent") {
        send(entry);
      }
    },
    [entries, send]
  );

  const clear = useCallback(() => {
    deleteOutbox();
    setEntries([]);
  }, []);

  const outbox = useMemo<Outbox>(
    () => ({ entries, add, retry, remove, clear }),
    [entries, add, retry, remove, clear]
  );

  return (
    <OutboxContext.Provider value={outbox}>
      {entries
        .filter((entry) => entry.stage === "reading" && entry.submissionId)
        .map((entry) => (
          <Watch key={entry.id} entry={entry} onStatus={onStatus} />
        ))}
      {children}
    </OutboxContext.Provider>
  );
}

/** Asks how one read is going until it's done. */
function Watch({ entry, onStatus }: WatchProps) {
  const submission = useSubmission(entry.submissionId ?? "");
  const status = submission.data?.status;
  // Gone on the server (or not this account's): "Try again" takes new photos.
  const gone =
    submission.error instanceof ApiError &&
    GONE.includes(submission.error.status);
  useEffect(() => {
    if (gone) {
      onStatus(entry, "failed");
    } else if (status && status !== "processing") {
      onStatus(entry, status);
    }
  }, [gone, status, entry, onStatus]);
  return null;
}
