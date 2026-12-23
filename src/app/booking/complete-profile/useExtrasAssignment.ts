import { useCallback, useMemo, useState } from 'react';

import {
  buildAssignmentPayloads,
  buildInitialQuantities,
  changeQuantity,
  findIncompleteExtras,
  splitExtras,
} from '@/lib/booking-extras/extras-assignment';

import type {
  BookedExtraAssignment,
  ExtraAssignmentPayload,
  ExtraQuantities,
} from '@/lib/booking-extras/extras-assignment';

export interface ExtrasAssignmentState {
  manualExtras: BookedExtraAssignment[];
  automaticExtras: BookedExtraAssignment[];
  quantities: ExtraQuantities;
  incompleteExtras: BookedExtraAssignment[];
  payloads: ExtraAssignmentPayload[];
  change: (extraCode: string, pilgrimId: string, delta: 1 | -1) => void;
}

export function useExtrasAssignment(
  extras: BookedExtraAssignment[],
  pilgrimCount: number,
  bedCount: number = pilgrimCount,
): ExtrasAssignmentState {
  const { manual, automatic } = useMemo(
    () => splitExtras(extras, pilgrimCount, bedCount),
    [extras, pilgrimCount, bedCount],
  );
  const [quantities, setQuantities] = useState(() => buildInitialQuantities(manual));

  const change = useCallback(
    (extraCode: string, pilgrimId: string, delta: 1 | -1) => {
      const extra = manual.find((candidate) => candidate.extra_code === extraCode);
      if (!extra) {
        return;
      }
      setQuantities((previous) =>
        changeQuantity(previous, {
          extraCode,
          pilgrimId,
          delta,
          bookedQuantity: extra.booked_quantity,
          maxPerPerson: extra.max_per_person,
        }),
      );
    },
    [manual],
  );

  const incompleteExtras = useMemo(() => {
    const codes = new Set(findIncompleteExtras(manual, quantities));
    return manual.filter((extra) => codes.has(extra.extra_code));
  }, [manual, quantities]);
  const payloads = useMemo(() => buildAssignmentPayloads(manual, quantities), [manual, quantities]);

  return {
    manualExtras: manual,
    automaticExtras: automatic,
    quantities,
    incompleteExtras,
    payloads,
    change,
  };
}
