'use client';

import { useEffect, useState } from 'react';

import {
  buildAssignmentPayloads,
  buildInitialQuantities,
  changeQuantity,
  type ExtraQuantities,
  findIncompleteExtras,
} from '@/lib/booking-extras/extras-assignment';
import {
  findChangedExtras,
  organizerExtrasErrorMessage,
} from '@/lib/booking-extras/organizer-extras-edit';
import {
  useBookingExtrasAssignment,
  useSaveExtraAssignment,
} from '@/hooks/queries/useBookedExtras';

/** Editing state of one booking's extras: entered quantities, validation and save. */
export function useBookingExtrasEditing(bookingId: string, tripId: string | undefined) {
  const extrasQuery = useBookingExtrasAssignment(bookingId);
  const saveAssignment = useSaveExtraAssignment(bookingId, tripId);
  const extras = extrasQuery.data ?? [];
  const [quantities, setQuantities] = useState<ExtraQuantities>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    setQuantities(buildInitialQuantities(extrasQuery.data ?? []));
  }, [extrasQuery.data]);

  const changedCodes = findChangedExtras(extras, quantities);

  const change = (extraCode: string, pilgrimId: string, delta: 1 | -1) => {
    const extra = extras.find((candidate) => candidate.extra_code === extraCode);
    if (!extra) {
      return;
    }
    setSavedMessage(null);
    const bookedQuantity = extra.booked_quantity;
    setQuantities((current) =>
      changeQuantity(current, { extraCode, pilgrimId, delta, bookedQuantity }),
    );
  };

  const save = async () => {
    setErrorMessage(null);
    setSavedMessage(null);
    const payloads = buildAssignmentPayloads(extras, quantities).filter((payload) =>
      changedCodes.includes(payload.extra_code),
    );
    try {
      for (const payload of payloads) {
        await saveAssignment.mutateAsync({ payload });
      }
      setSavedMessage('De verdeling van de extra’s is opgeslagen.');
    } catch (error) {
      setErrorMessage(organizerExtrasErrorMessage(error instanceof Error ? error.message : ''));
    }
  };

  return {
    extras,
    quantities,
    errorMessage,
    savedMessage,
    isSaving: saveAssignment.isPending,
    hasIncompleteExtras: findIncompleteExtras(extras, quantities).length > 0,
    hasChanges: changedCodes.length > 0,
    change,
    save,
  };
}
