import {
  createSubmissionResponseSchema,
  labelCheckResponseSchema,
  submissionStatusResponseSchema,
} from "@foodscanner/shared";
import { useQuery } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { api, ApiError } from "@/api/client";

/** Statuses meaning a submission isn't there for this account any more. */
export const GONE: readonly number[] = [403, 404];

/**
 * Sends the label photos (or video frames) for a product we don't know,
 * or, with no barcode, for a label check: a pack read for this person only.
 */
export function uploadLabel(
  barcode: string | null,
  photoUris: readonly string[],
  /** A label check's "Scan for" person; omitted = everyone. */
  memberId?: string,
  /** A label check taken again: the one it replaces once read. */
  replaces?: string
) {
  const body = new FormData();
  for (const uri of photoUris) {
    // Expo's fetch reads a file's bytes from a File (not { uri, name, type });
    // name and type come from the saved .jpg.
    body.append("photos", new File(uri));
  }
  const query = new URLSearchParams({
    ...(memberId && { member_id: memberId }),
    ...(replaces && { replaces }),
  }).toString();
  return api(
    barcode !== null
      ? `/products/${barcode}/submissions`
      : `/label-checks${query ? `?${query}` : ""}`,
    createSubmissionResponseSchema,
    { method: "POST", body }
  );
}

/** Reading the label takes about a minute: ask every few seconds until done. */
export function useSubmission(submissionId: string) {
  return useQuery({
    queryKey: ["submission", submissionId],
    queryFn: () =>
      api(`/submissions/${submissionId}`, submissionStatusResponseSchema),
    refetchInterval: ({ state }) => {
      // Gone (or not this account's): stop. The outbox marks it failed.
      if (
        state.error instanceof ApiError &&
        GONE.includes(state.error.status)
      ) {
        return false;
      }
      if (state.data !== undefined && state.data.status !== "processing") {
        return false;
      }
      // A dropped connection or a server hiccup: keep asking, less often.
      return state.status === "error" ? 10_000 : 3000;
    },
  });
}

export function labelCheckQueryKey(id: string) {
  return ["label-check", id] as const;
}

/** A label check's verdicts for the family (design 2d). */
export function useLabelCheck(id: string) {
  return useQuery({
    queryKey: labelCheckQueryKey(id),
    // Just read: the scan's own result is current, no need to ask again.
    staleTime: 60_000,
    queryFn: () => api(`/label-checks/${id}`, labelCheckResponseSchema),
    enabled: Boolean(id),
  });
}
