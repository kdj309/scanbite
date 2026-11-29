import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { createScan, refreshRecentScans } from "@/features/scans/api";
import { productQueryKey } from "@/features/verdict/api";
import { createReadConfirmer, parseBarcode } from "./barcode";
import { openVerdict } from "./open-result";
import type { BarcodeLookup, BarcodeLookupOptions } from "./scanner.types";

/** Looks a barcode up: a known product opens its verdict; a new one goes
 *  to `onNewProduct` for its label. */
export function useBarcodeLookup({
  memberId,
  labelCameraAllowed,
  onNewProduct,
}: BarcodeLookupOptions): BarcodeLookup {
  const queryClient = useQueryClient();
  // The camera reports the same barcode many times a second; take one.
  const taken = useRef(false);
  const [confirmRead] = useState(createReadConfirmer);

  const lookup = useMutation({
    mutationFn: (barcode: string) =>
      createScan({ barcode, member_id: memberId }),
    onSuccess: ({ result }, barcode) => {
      refreshRecentScans(queryClient);
      if (!result.found) {
        // New to us: straight on to its label, if the camera's allowed.
        if (labelCameraAllowed) {
          onNewProduct(barcode);
          lookup.reset();
        }
        return;
      }
      // The verdict screen shows this straight away (fresh for a minute).
      queryClient.setQueryData(productQueryKey(barcode), result);
      openVerdict(barcode, memberId);
    },
  });

  function look(barcode: string) {
    taken.current = true;
    lookup.mutate(barcode);
  }

  function read(data: string) {
    const barcode = parseBarcode(data);
    if (barcode && confirmRead(barcode) && !taken.current) {
      look(barcode);
    }
  }

  function reset() {
    taken.current = false;
    lookup.reset();
  }

  return { lookup, look, read, reset };
}
